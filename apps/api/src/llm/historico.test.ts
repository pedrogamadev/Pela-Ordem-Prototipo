import { appendFileSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, onTestFinished } from 'vitest';
import { contasDoDia, HistoricoDeCusto } from './historico.ts';
import { OrcamentoDiario } from './orcamento.ts';
import type { LlmCall } from './registro.ts';

const MEIO_DIA = new Date(2026, 11, 29, 12).getTime();
const DIA = 24 * 60 * 60_000;

function arquivo(): string {
  const pasta = mkdtempSync(join(tmpdir(), 'pela-ordem-'));
  onTestFinished(() => rmSync(pasta, { recursive: true, force: true }));
  return join(pasta, 'dados', 'custos.jsonl');
}

const chamada = (extra: Partial<LlmCall> = {}): LlmCall => ({
  id: 'llm-1',
  perfil: 'juiz',
  provedor: 'anthropic',
  modelo: 'claude-haiku-5-5',
  promptVersao: 'juiz.v2',
  tokensEntrada: 100,
  tokensSaida: 20,
  tokensCacheLeitura: 0,
  tokensCacheEscrita: 0,
  latenciaMs: 900,
  custoUsd: 0.25,
  sucesso: true,
  tentativa: 1,
  desvios: ['um desvio qualquer'],
  criadoEm: MEIO_DIA,
  ...extra,
});

describe('histórico de custo em arquivo', () => {
  it('soma por dia, separa jogo de evals e sobrevive a um reinício', () => {
    const caminho = arquivo();
    const h = new HistoricoDeCusto(caminho, undefined, () => MEIO_DIA);
    expect(h.gastoDeHoje()).toBe(0);
    h.registrar(chamada({ custoUsd: 0.5, criadoEm: MEIO_DIA - DIA }), 'jogo');
    h.registrar(chamada(), 'jogo');
    h.registrar(chamada({ custoUsd: 1 }), 'evals');

    const reaberto = new HistoricoDeCusto(caminho, undefined, () => MEIO_DIA);
    expect(reaberto.gastoDeHoje()).toBeCloseTo(1.25, 12);
    expect(reaberto.porDia(3)).toEqual([
      { dia: '2026-12-27', jogoUsd: 0, evalsUsd: 0, chamadas: 0 },
      { dia: '2026-12-28', jogoUsd: 0.5, evalsUsd: 0, chamadas: 1 },
      { dia: '2026-12-29', jogoUsd: 0.25, evalsUsd: 1, chamadas: 2 },
    ]);
  });

  it('vê o que outro processo gravou depois de ele abrir (evals rodando ao lado do jogo)', () => {
    const caminho = arquivo();
    const jogo = new HistoricoDeCusto(caminho, undefined, () => MEIO_DIA);
    const evals = new HistoricoDeCusto(caminho, undefined, () => MEIO_DIA);
    expect(jogo.gastoDeHoje()).toBe(0);
    evals.registrar(chamada({ custoUsd: 2 }), 'evals');
    expect(jogo.gastoDeHoje()).toBe(2);
  });

  it('IA gravada não entra, e nenhum texto vai para o arquivo', () => {
    const caminho = arquivo();
    const h = new HistoricoDeCusto(caminho, undefined, () => MEIO_DIA);
    h.registrar(chamada({ provedor: 'fake', custoUsd: 0 }), 'jogo');
    expect(existsSync(caminho)).toBe(false);
    h.registrar(chamada({ erro: 'mensagem do provedor' }), 'jogo');
    expect(readFileSync(caminho, 'utf8')).not.toMatch(/desvio|mensagem/);
  });

  it('linha quebrada é ignorada e não derruba o resto', () => {
    const caminho = arquivo();
    const h = new HistoricoDeCusto(caminho, undefined, () => MEIO_DIA);
    h.registrar(chamada(), 'jogo');
    appendFileSync(caminho, '{"em": 17, "orig\n{"outra": "coisa"}\n');
    h.registrar(chamada(), 'jogo');
    expect(h.gastoDeHoje()).toBeCloseTo(0.5, 12);
  });

  it('sem conseguir gravar: avisa uma vez, e o gasto continua contando', () => {
    const avisos: string[] = [];
    // A pasta do arquivo é um arquivo: não dá para criar nada dentro.
    const h = new HistoricoDeCusto(
      join(import.meta.filename, 'x', 'custos.jsonl'),
      (m) => avisos.push(m),
      () => MEIO_DIA,
    );
    h.registrar(chamada(), 'jogo');
    h.registrar(chamada(), 'jogo');
    expect(avisos).toHaveLength(1);
    expect(h.gastoDeHoje()).toBeCloseTo(0.5, 12);
  });
});

describe('orçamento do dia', () => {
  it('começa com o que já foi gasto hoje e zera na virada do dia', () => {
    const caminho = arquivo();
    let agora = MEIO_DIA;
    const historico = new HistoricoDeCusto(caminho, undefined, () => agora);
    historico.registrar(chamada({ custoUsd: 4.9 }), 'jogo');
    const { orcamento, registro } = contasDoDia({ origem: 'jogo', limiteUsd: 5, historico });
    expect(orcamento.gastoUsd).toBeCloseTo(4.9, 12);
    expect(orcamento.cabe(0.2)).toBe(false);
    expect(orcamento.cabe(0.05)).toBe(true);
    registro.registrar(chamada({ custoUsd: 0.1 }));
    expect(orcamento.cabe(0.01)).toBe(false);
    agora += DIA;
    expect(orcamento.cabe(0.2)).toBe(true);
    expect(orcamento.gastoUsd).toBe(0);
  });

  it('com o dia estourado, a IA gravada continua jogando', () => {
    const o = new OrcamentoDiario(5, () => 7);
    expect(o.cabe(0.0001)).toBe(false);
    expect(o.cabe(0)).toBe(true);
  });
});
