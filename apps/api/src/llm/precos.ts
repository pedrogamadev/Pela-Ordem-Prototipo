import type { UsoTokens } from './porta.ts';

/** US$ por 1 milhão de tokens (dez/2026), para prompts de até 100 mil tokens de entrada. */
export type Preco = { entrada: number; saida: number; cacheLeitura: number; cacheEscrita: number };

export const PRECOS: Record<string, Preco> = {
  'anthropic:claude-haiku-5-5': { entrada: 0.1, saida: 0.5, cacheLeitura: 0.01, cacheEscrita: 0.125 },
  'anthropic:claude-sonnet-5-5': { entrada: 2.0, saida: 10.0, cacheLeitura: 0.1, cacheEscrita: 2.5 },
  'anthropic:claude-sonnet-5-6': { entrada: 2.0, saida: 10.0, cacheLeitura: 0.1, cacheEscrita: 2.5 },
  // O provedor fake não custa nada. Vale para qualquer modelo fake.
  'fake:*': { entrada: 0, saida: 0, cacheLeitura: 0, cacheEscrita: 0 },
};

/**
 * Acima disto o Haiku 5.5 cobra outra faixa. Nenhuma chamada do jogo chega perto: a segunda faixa não é
 * modelada, e uma chamada que passar daqui é registrada como erro, com o uso real.
 */
export const LIMITE_DA_FAIXA_DE_PRECO = 100_000;

export function precoDe(modelo: string): Preco | undefined {
  const exato = PRECOS[modelo];
  if (exato) return exato;
  const provedor = modelo.split(':')[0];
  return PRECOS[`${provedor}:*`];
}

export function entradaTotal(uso: UsoTokens): number {
  return uso.entrada + uso.cacheLeitura + uso.cacheEscrita;
}

export function custoUsd(preco: Preco, uso: UsoTokens): number {
  return (
    (uso.entrada * preco.entrada +
      uso.saida * preco.saida +
      uso.cacheLeitura * preco.cacheLeitura +
      uso.cacheEscrita * preco.cacheEscrita) /
    1_000_000
  );
}
