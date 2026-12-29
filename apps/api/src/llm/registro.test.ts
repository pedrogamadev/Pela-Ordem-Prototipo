import { SegmentoSchema } from '@pela-ordem/contracts';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { criarLlm } from './fabrica.ts';
import { FilaPorModelo } from './fila.ts';
import { Orcamento } from './orcamento.ts';
import type { PedidoLlm, PerfilId } from './porta.ts';
import { type FalhaProgramada, ProvedorFake } from './provedores/fake/fake.ts';
import { RegistroLlm } from './registro.ts';

const pedido = <S extends z.ZodType>(perfil: PerfilId, saida: S): PedidoLlm<S> => ({
  perfil,
  nivel: 'MEDIO',
  promptVersao: 'teste.v1',
  sistemaEstavel: 'as regras do papel',
  mensagens: [{ papel: 'usuario', texto: 'Pergunta da defesa: e a hora?' }],
  saida,
  sessaoId: 's1',
});
const Fala = z.object({ fala: z.string() });

/** Anota o que estava em andamento a cada mudança, sem os repetidos. */
function montar(o: { falhas?: FalhaProgramada[]; fila?: FilaPorModelo; orcamento?: Orcamento } = {}) {
  const registro = new RegistroLlm({ guardarConteudo: true });
  const fake = new ProvedorFake({ falhas: o.falhas ?? [] });
  const vistos: string[] = [];
  registro.aoMudar = () => {
    const agora = [...registro.emAndamento.values()].map((a) => a.situacao).join('+') || '-';
    if (vistos.at(-1) !== agora) vistos.push(agora);
  };
  const { llm } = criarLlm({
    modo: 'fake',
    ambiente: {},
    provedores: [fake],
    registro,
    esperar: async () => {},
    ...(o.fila ? { fila: o.fila } : {}),
    ...(o.orcamento ? { orcamento: o.orcamento } : {}),
  });
  return { llm, registro, vistos, fake };
}

describe('o que a IA está fazendo agora', () => {
  it('falha e nova tentativa: a chamada e a espera entram e saem', async () => {
    const m = montar({ falhas: [{ tipo: 'servidor' }] });
    await m.llm.gerarObjeto(pedido('testemunha', Fala));
    expect(m.vistos).toEqual(['RODANDO', '-', 'NOVA_TENTATIVA', '-', 'RODANDO', '-']);
    expect(m.registro.chamadas.map((c) => c.sucesso)).toEqual([false, true]);
  });

  it('a fila do modelo aparece, com a hora em que a vez chega', async () => {
    const m = montar({ fila: new FilaPorModelo({ 'fake:testemunha': 1 }) });
    await m.llm.gerarObjeto(pedido('testemunha', Fala));
    let espera: number | undefined;
    const antes = m.registro.aoMudar;
    m.registro.aoMudar = () => {
      antes();
      const a = [...m.registro.emAndamento.values()][0];
      if (a?.situacao === 'NA_FILA') espera = (a.ate ?? 0) - a.desde;
    };
    await m.llm.gerarObjeto(pedido('testemunha', Fala));
    expect(m.vistos).toEqual(['RODANDO', '-', 'NA_FILA', '-', 'RODANDO', '-']);
    expect(espera).toBeGreaterThan(50_000);
  });

  it('orçamento esgotado depois da fila: nada fica preso em andamento', async () => {
    const orcamento = new Orcamento(1);
    orcamento.somar(1);
    const m = montar({ orcamento, fila: new FilaPorModelo({ 'fake:testemunha': 1 }) });
    for (let i = 0; i < 2; i++)
      await expect(m.llm.gerarObjeto(pedido('testemunha', Fala))).rejects.toThrow(/esgotado/);
    expect(m.vistos).toEqual(['NA_FILA', '-']);
    expect(m.registro.emAndamento.size).toBe(0);
  });

  it('quem para de ouvir o stream no meio também encerra a chamada', async () => {
    const m = montar();
    for await (const _ of m.llm.gerarSegmentos(pedido('promotor', SegmentoSchema))) {
      expect(m.registro.emAndamento.size).toBe(1);
      break;
    }
    expect(m.registro.emAndamento.size).toBe(0);
  });
});

describe('texto das chamadas', () => {
  it('guarda o pedido e a resposta crua, no objeto e no stream', async () => {
    const m = montar({ falhas: [{ modelo: 'testemunha', tipo: 'json_invalido' }] });
    await m.llm.gerarObjeto(pedido('testemunha', Fala));
    for await (const _ of m.llm.gerarSegmentos(pedido('promotor', SegmentoSchema)));
    const [invalida, certa, stream] = m.registro.chamadas.map((c) => m.registro.conteudoDe(c.id));
    expect(invalida?.resposta).toContain('Claro! Aqui está a resposta');
    expect(certa?.resposta).toContain('"fala"');
    expect(certa?.pedido).toMatchObject({ sistemaEstavel: 'as regras do papel', modelo: 'testemunha' });
    expect(stream?.resposta?.split('\n').length).toBeGreaterThan(5);
  });

  it('só guarda se pedirem, e só as últimas 200', async () => {
    const semTexto = new RegistroLlm();
    const { llm } = criarLlm({ modo: 'fake', ambiente: {}, registro: semTexto });
    await llm.gerarObjeto(pedido('juiz', z.object({})));
    expect(semTexto.conteudoDe('llm-1')).toBeUndefined();

    const m = montar();
    const { sessaoId: _, ...semSessao } = pedido('juiz', z.object({}));
    for (let i = 0; i < 201; i++) await m.llm.gerarObjeto(semSessao);
    expect(m.registro.conteudoDe('llm-1')).toBeUndefined();
    expect(m.registro.conteudoDe('llm-2')).toBeDefined();
    expect(m.registro.conteudoDe('llm-201')).toBeDefined();
  });
});

describe('falhas simuladas', () => {
  it('uma vez: o jogo se recupera sozinho. Fixa: falha até ser desligada, e só naquele papel', async () => {
    const m = montar();
    m.fake.programarFalha({ modelo: 'testemunha', tipo: 'limite' });
    await expect(m.llm.gerarObjeto(pedido('testemunha', Fala))).resolves.toBeDefined();
    expect(m.fake.falhasProgramadas).toEqual([]);

    m.fake.programarFalha({ modelo: 'testemunha', tipo: 'limite', fixa: true });
    await expect(m.llm.gerarObjeto(pedido('testemunha', Fala))).rejects.toThrow(/429/);
    await expect(m.llm.gerarObjeto(pedido('testemunha', Fala))).rejects.toThrow(/429/);
    await expect(m.llm.gerarObjeto(pedido('juiz', z.object({})))).resolves.toBeDefined();
    m.fake.limparFalhas('testemunha');
    await expect(m.llm.gerarObjeto(pedido('testemunha', Fala))).resolves.toBeDefined();
  });
});
