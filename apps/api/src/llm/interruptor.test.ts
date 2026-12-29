import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { criarLlmAlternavel, ErroDeConfiguracao } from './fabrica.ts';
import { InterruptorDeIa } from './interruptor.ts';
import type { PedidoLlm } from './porta.ts';
import type { ProvedorLlm, RequisicaoNormalizada } from './provedores/tipos.ts';

const Saida = z.object({ fala: z.string() });
const pedido = (perfil: 'testemunha' | 'juiz'): PedidoLlm<typeof Saida> => ({
  perfil,
  nivel: 'MEDIO',
  promptVersao: 'teste.v1',
  sistemaEstavel: 'regras',
  mensagens: [{ papel: 'usuario', texto: 'oi' }],
  saida: Saida,
});

/** Faz o papel da Anthropic, sem rede. */
function provedorReal(responder: (req: RequisicaoNormalizada) => Promise<string> | string) {
  const modelos: string[] = [];
  const provedor: ProvedorLlm = {
    id: 'anthropic',
    capacidades: { saidaEstruturada: true, cacheExplicito: true, streaming: true },
    async gerar(req) {
      modelos.push(req.modelo);
      const texto = await responder(req);
      return { texto, uso: { entrada: 1000, saida: 100, cacheLeitura: 0, cacheEscrita: 0 }, parada: 'fim' };
    },
    async *stream() {},
  };
  return { provedor, modelos };
}

const COM_CHAVE = { ANTHROPIC_API_KEY: 'presente' };
const real = () => provedorReal(() => JSON.stringify({ fala: 'da IA real' }));

describe('interruptor entre IA real e gravada', () => {
  it('troca um papel só, no meio do jogo, e os outros continuam na gravada', async () => {
    const { provedor, modelos } = real();
    const m = criarLlmAlternavel({ modo: 'fake', ambiente: COM_CHAVE, provedores: [provedor] });
    expect((await m.llm.gerarObjeto(pedido('testemunha'))).modelo).toBe('fake:testemunha');

    m.interruptor.trocar('real', 'testemunha');
    expect(m.interruptor.resumo).toBe('mista');
    const r = await m.llm.gerarObjeto(pedido('testemunha'));
    expect(r).toMatchObject({ modelo: 'anthropic:claude-haiku-5-5', dado: { fala: 'da IA real' } });
    expect((await m.llm.gerarObjeto(pedido('juiz'))).modelo).toBe('fake:juiz');
    expect(modelos).toEqual(['claude-haiku-5-5']);
    // O registro e o orçamento são os mesmos para as duas.
    expect(m.registro.chamadas.map((c) => c.provedor)).toEqual(['fake', 'anthropic', 'fake']);
    expect(m.orcamento.gastoUsd).toBeCloseTo(r.custoUsd, 12);
  });

  it('a troca vale da próxima chamada: a que está em curso termina onde começou', async () => {
    let soltar = () => {};
    const { provedor } = provedorReal(
      () =>
        new Promise<string>((r) => {
          soltar = () => r(JSON.stringify({ fala: 'demorou' }));
        }),
    );
    const m = criarLlmAlternavel({ modo: 'real', ambiente: COM_CHAVE, provedores: [provedor] });
    const emCurso = m.llm.gerarObjeto(pedido('testemunha'));
    await Promise.resolve();
    m.interruptor.trocar('fake');
    soltar();
    expect((await emCurso).modelo).toBe('anthropic:claude-haiku-5-5');
    expect((await m.llm.gerarObjeto(pedido('testemunha'))).modelo).toBe('fake:testemunha');
  });

  it('sem chave: o jogo abre com a gravada, e ligar a real é recusado dizendo o que falta, uma vez só', () => {
    const m = criarLlmAlternavel({ modo: 'fake', ambiente: { LLM_PROVEDOR: 'google' } });
    expect(m.interruptor.impedimentos).toEqual([
      'o modelo google:gemini-3.5-flash-lite precisa de GEMINI_API_KEY em apps/api/.env',
      'o modelo google:gemini-3.8-flash precisa de GEMINI_API_KEY em apps/api/.env',
    ]);
    expect(() => m.interruptor.trocar('real')).toThrow(/GEMINI_API_KEY/);
    expect(m.interruptor.resumo).toBe('fake');
  });

  it('começar na real sem chave é erro, como sempre foi', () => {
    expect(() => criarLlmAlternavel({ modo: 'real', ambiente: {} })).toThrow(ErroDeConfiguracao);
  });

  it('o resumo diz se está tudo numa IA só ou misturado', () => {
    const i = new InterruptorDeIa(['juiz', 'jurados'], 'fake');
    expect(i.resumo).toBe('fake');
    i.trocar('real', 'juiz');
    expect([i.resumo, i.modoDe('juiz'), i.modoDe('jurados')]).toEqual(['mista', 'real', 'fake']);
    i.trocar('real');
    expect(i.resumo).toBe('real');
  });
});
