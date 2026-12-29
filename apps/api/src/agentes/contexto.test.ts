import type { CasePack, EventoInterno, Testemunha } from '@pela-ordem/contracts';
import { describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { carregarCaso, idsDosCasos } from '../casos/carregar.ts';
import type { LlmPorta, PedidoLlm } from '../llm/porta.ts';
import { avaliarPartida } from './avaliador.ts';
import { decidirComoJuiz } from './juiz.ts';
import { votarComoJurados } from './jurados.ts';
import { falarComoPromotor } from './promotor.ts';
import { responderComoTestemunha } from './testemunha.ts';

/** Porta espiã: guarda o pedido e devolve um objeto qualquer (o teste só olha o que foi enviado). */
function espia(): { llm: LlmPorta; pedidos: PedidoLlm<z.ZodType>[] } {
  const pedidos: PedidoLlm<z.ZodType>[] = [];
  const llm: LlmPorta = {
    async gerarObjeto(p) {
      pedidos.push(p as PedidoLlm<z.ZodType>);
      throw new Error('espiã');
    },
    gerarSegmentos(p) {
      pedidos.push(p as PedidoLlm<z.ZodType>);
      return (async function* () {})();
    },
    anotar() {},
  };
  return { llm, pedidos };
}

const textoEnviado = (p: PedidoLlm<z.ZodType>) =>
  [p.sistemaEstavel, p.sistemaVariavel ?? '', ...p.mensagens.map((m) => m.texto)].join('\n');

const ataVazia: EventoInterno[] = [];

async function pedidoDe(
  nivel: 'FACIL' | 'MEDIO',
  agente: (llm: LlmPorta) => Promise<unknown> | AsyncIterable<unknown>,
) {
  const { llm, pedidos } = espia();
  const r = agente(llm);
  if (Symbol.asyncIterator in (r as object)) for await (const _ of r as AsyncIterable<unknown>) break;
  else await (r as Promise<unknown>).catch(() => undefined);
  const p = pedidos[0];
  if (!p) throw new Error(`nenhum pedido no nível ${nivel}`);
  return textoEnviado(p);
}

/** Servem só para achar a imagem. Nenhum agente precisa deles. */
const idsDasIlustracoes = (c: CasePack) => [c.personagens.juiz.id, c.personagens.promotor.id];
/** O gabarito do caso. O que um agente sabe chega a ele por outro texto: o documento ou a versão da testemunha. */
const verdade = (c: CasePack) => [...c.verdade.fatos, ...c.verdade.linhaDoTempo].map((x) => x.descricao);
const proibidosParaTodos = (c: CasePack) => [
  ...verdade(c),
  ...c.roteiro.map((r) => r.reacaoEsperada),
  ...c.conversaComCliente.cena.map((f) => f.texto),
  ...c.conversaComCliente.perguntas.flatMap((p) => [p.pergunta, p.resposta]),
  ...idsDasIlustracoes(c),
];
const soDoPromotor = ({ personagens: { promotor } }: CasePack) => {
  const { motivo, pedido, temasReservados } = promotor.roteiroDaFala;
  return [...promotor.estrategia, motivo, pedido, ...temasReservados];
};

/** Fatos que a testemunha não conhece: nem nos depoimentos, nem na versão, nem nos segredos dela. */
function fatosDesconhecidos(c: CasePack, t: Testemunha): string[] {
  const conhecidos = new Set([
    ...c.autos
      .filter((d) => t.depoimentoIds.includes(d.id))
      .flatMap((d) => d.fatosCitados.map((f) => f.fatoId)),
    ...t.sabe.map((s) => s.fatoId),
    ...t.segredos.flatMap((s) => s.fatoIds),
  ]);
  return c.verdade.fatos.filter((f) => !conhecidos.has(f.id)).map((f) => f.id);
}

describe.each(idsDosCasos())('contexto isolado (README, "Quem sabe o quê"): %s', (id) => {
  const { caso } = carregarCaso(id);
  const testemunha = caso.personagens.testemunhas[0] as Testemunha;

  for (const nivel of ['FACIL', 'MEDIO'] as const) {
    it(`testemunha (${nivel}): só o próprio depoimento, o que viu e o segredo dela`, async () => {
      const texto = await pedidoDe(nivel, (llm) =>
        responderComoTestemunha(llm, {
          caso,
          nivel,
          testemunhaId: testemunha.id,
          ata: ataVazia,
          pergunta: 'Quem matou?',
        }),
      );
      expect(texto).toContain(testemunha.segredos[0]?.descricao);
      const dela = caso.autos.filter((d) => testemunha.depoimentoIds.includes(d.id));
      expect(dela.length).toBeGreaterThan(0);
      for (const d of dela) expect(texto).toContain(d.conteudo);

      const alheios = caso.autos.filter((d) => !dela.includes(d));
      const desconhecidos = fatosDesconhecidos(caso, testemunha);
      expect(desconhecidos.length).toBeGreaterThan(0);
      const proibidos = [
        ...proibidosParaTodos(caso),
        ...alheios.map((d) => d.conteudo),
        // O que os outros documentos dizem dos fatos que ela não conhece.
        ...alheios.flatMap((d) =>
          d.fatosCitados.filter((f) => desconhecidos.includes(f.fatoId)).map((f) => f.trecho),
        ),
        ...caso.roteiro.map((r) => r.falaRoteirizada),
        ...soDoPromotor(caso),
        ...caso.teses.jurisprudencia,
        ...caso.jurados.map((j) => j.vies),
      ];
      for (const s of proibidos) expect(texto, `a testemunha recebeu: ${s}`).not.toContain(s);
      expect(texto).not.toMatch(/\{\{T\d+\}\}/);
    });

    it(`promotor (${nivel}): autos, estratégia e marcadores; nunca a frase plantada, a verdade ou os segredos`, async () => {
      const texto = await pedidoDe(nivel, (llm) => falarComoPromotor(llm, { caso, nivel, ata: ataVazia }));
      for (const r of caso.roteiro.filter((x) => x.niveis.includes(nivel)))
        expect(texto).toContain(`{{${r.marcador}}}`);
      for (const e of soDoPromotor(caso)) expect(texto).toContain(e);
      const proibidos = [
        ...proibidosParaTodos(caso),
        ...caso.roteiro.map((r) => r.falaRoteirizada),
        ...caso.personagens.testemunhas.flatMap((t) => t.segredos.map((s) => s.descricao)),
        ...caso.personagens.testemunhas.map((t) => t.comportamento[nivel]),
        ...caso.jurados.map((j) => j.vies),
      ];
      for (const s of proibidos) expect(texto, `o promotor recebeu: ${s}`).not.toContain(s);
      const foraDoNivel = caso.autos.filter((d) => !d.niveis.includes(nivel)).map((d) => d.conteudo);
      for (const s of foraDoNivel) expect(texto).not.toContain(s);
    });

    it(`juiz (${nivel}): rito, a linha, o que os autos dizem dos fatos dela e a explicação; sem verdade nem roteiro`, async () => {
      const distorcao = caso.roteiro.find((r) => r.tipo === 'DISTORCAO' && r.niveis.includes(nivel));
      const fatoIds = distorcao?.fatoIds ?? [];
      const texto = await pedidoDe(nivel, (llm) =>
        decidirComoJuiz(llm, {
          caso,
          nivel,
          linhaContestada: 'Uma linha da acusação.',
          fatoIds,
          explicacao: 'O que a defesa explicou.',
        }),
      );
      expect(texto).toContain('Uma linha da acusação.');
      expect(texto).toContain('O que a defesa explicou.');
      const citados = caso.autos
        .filter((d) => d.niveis.includes(nivel))
        .flatMap((d) => d.fatosCitados.filter((f) => fatoIds.includes(f.fatoId)));
      const fieis = citados.filter((f) => f.fiel);
      expect(fieis.length).toBeGreaterThan(0);
      for (const { trecho } of fieis) expect(texto).toContain(trecho);
      const proibidos = [
        ...proibidosParaTodos(caso),
        // Depoimento que contraria os autos não serve de prova contra a correção certa.
        ...citados.filter((f) => !f.fiel).map((f) => f.trecho),
        ...caso.roteiro.map((r) => r.falaRoteirizada),
        ...soDoPromotor(caso),
        ...caso.personagens.testemunhas.flatMap((t) => t.segredos.map((s) => s.descricao)),
      ];
      for (const s of proibidos) expect(texto, `o juiz recebeu: ${s}`).not.toContain(s);
    });

    it(`jurados (${nivel}): perfis e ata pública; sem autos`, async () => {
      const texto = await pedidoDe(nivel, (llm) => votarComoJurados(llm, { caso, nivel, ata: ataVazia }));
      for (const j of caso.jurados) expect(texto).toContain(j.vies);
      const proibidos = [
        ...proibidosParaTodos(caso),
        ...caso.autos.map((d) => d.conteudo),
        ...caso.roteiro.map((r) => r.falaRoteirizada),
        ...soDoPromotor(caso),
        ...caso.personagens.testemunhas.flatMap((t) => t.segredos.map((s) => s.descricao)),
      ];
      for (const s of proibidos) expect(texto, `os jurados receberam: ${s}`).not.toContain(s);
    });
  }

  it('avaliador: depois do veredito pode ver o roteiro do nível e a rubrica', async () => {
    const texto = await pedidoDe('MEDIO', (llm) =>
      avaliarPartida(llm, { caso, nivel: 'MEDIO', ata: ataVazia }),
    );
    const [doNivel, deOutro] = [true, false].map((sim) =>
      caso.roteiro.filter((r) => r.niveis.includes('MEDIO') === sim).map((r) => r.falaRoteirizada),
    );
    expect([doNivel?.length, deOutro?.length].every((n) => n && n > 0)).toBe(true);
    for (const fala of doNivel ?? []) expect(texto).toContain(fala);
    for (const fala of deOutro ?? []) expect(texto).not.toContain(fala);
    for (const id of idsDasIlustracoes(caso)) expect(texto).not.toContain(id);
  });
});

describe('listas tiradas do caso (autoteste)', () => {
  it('no caso 01, dão os ids que a Marlene não conhece e os documentos que não são dela', () => {
    const { caso } = carregarCaso('01-bar-da-esquina');
    const marlene = caso.personagens.testemunhas[0] as Testemunha;
    expect(fatosDesconhecidos(caso, marlene)).toEqual([
      'F1',
      'F2',
      'F3',
      'F4',
      'F5',
      'F6',
      'F11',
      'F12',
      'F13',
    ]);
    expect(marlene.depoimentoIds).toEqual(['D2', 'D9']);
  });
});
