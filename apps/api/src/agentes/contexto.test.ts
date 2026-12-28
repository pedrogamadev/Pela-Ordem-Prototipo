import type { CasePack, EventoInterno } from '@pela-ordem/contracts';
import { describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { carregarCaso } from '../casos/carregar.ts';
import type { LlmPorta, PedidoLlm } from '../llm/porta.ts';
import { avaliarPartida } from './avaliador.ts';
import { decidirComoJuiz } from './juiz.ts';
import { votarComoJurados } from './jurados.ts';
import { falarComoPromotor } from './promotor.ts';
import { responderComoTestemunha } from './testemunha.ts';

const { caso } = carregarCaso('01-bar-da-esquina');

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

const verdade = (c: CasePack, ids: string[]) =>
  c.verdade.fatos.filter((f) => ids.includes(f.id)).map((f) => f.descricao);
const conteudo = (c: CasePack, ids: string[]) =>
  c.autos.filter((d) => ids.includes(d.id)).map((d) => d.conteudo);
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
const proibidosParaTodos = (c: CasePack) => [
  ...verdade(c, ['F13']),
  ...c.roteiro.map((r) => r.reacaoEsperada),
  ...c.conversaComCliente.cena.map((f) => f.texto),
  ...c.conversaComCliente.perguntas.flatMap((p) => [p.pergunta, p.resposta]),
  ...idsDasIlustracoes(c),
];

describe('contexto isolado (README, "Quem sabe o quê")', () => {
  for (const nivel of ['FACIL', 'MEDIO'] as const) {
    it(`testemunha (${nivel}): só o próprio depoimento, o que viu e o segredo dela`, async () => {
      const texto = await pedidoDe(nivel, (llm) =>
        responderComoTestemunha(llm, {
          caso,
          nivel,
          testemunhaId: 'marlene',
          ata: ataVazia,
          pergunta: 'Quem matou?',
        }),
      );
      const t = caso.personagens.testemunhas[0];
      expect(texto).toContain(t?.segredos[0]?.descricao);
      for (const d of conteudo(caso, ['D2', 'D9'])) expect(texto).toContain(d);
      const proibidos = [
        ...proibidosParaTodos(caso),
        ...conteudo(caso, ['D1', 'D3', 'D4', 'D5', 'D6', 'D7', 'D8', 'D10', 'D11', 'D12']),
        ...verdade(caso, ['F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F11', 'F12', 'F13']),
        ...caso.roteiro.map((r) => r.falaRoteirizada),
        ...caso.personagens.promotor.estrategia,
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
      for (const e of caso.personagens.promotor.estrategia) expect(texto).toContain(e);
      const proibidos = [
        ...proibidosParaTodos(caso),
        ...verdade(caso, ['F9', 'F13']),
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
      const texto = await pedidoDe(nivel, (llm) =>
        decidirComoJuiz(llm, {
          caso,
          nivel,
          linhaContestada: 'A testemunha viu o réu às 22h.',
          fatoIds: ['F7', 'F8'],
          explicacao: 'Ela viu um homem de camisa escura.',
        }),
      );
      expect(texto).toContain('camisa escura');
      const proibidos = [
        ...proibidosParaTodos(caso),
        ...verdade(caso, ['F7', 'F8', 'F9']),
        ...caso.roteiro.map((r) => r.falaRoteirizada),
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
        ...caso.personagens.testemunhas.flatMap((t) => t.segredos.map((s) => s.descricao)),
      ];
      for (const s of proibidos) expect(texto, `os jurados receberam: ${s}`).not.toContain(s);
    });
  }

  it('avaliador: depois do veredito pode ver o roteiro e a rubrica', async () => {
    const texto = await pedidoDe('MEDIO', (llm) =>
      avaliarPartida(llm, { caso, nivel: 'MEDIO', ata: ataVazia }),
    );
    expect(texto).toContain(caso.roteiro.find((r) => r.id === 'R1-MEDIO')?.falaRoteirizada);
    expect(texto).not.toContain(caso.roteiro.find((r) => r.id === 'R1-FACIL')?.falaRoteirizada);
    for (const id of idsDasIlustracoes(caso)) expect(texto).not.toContain(id);
  });
});
