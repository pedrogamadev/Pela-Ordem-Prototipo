import type { Saude } from '@pela-ordem/contracts';
import { foiCortada, type RegistroLlm } from '../../apps/api/src/llm/registro.ts';

function usd(v: number): string {
  return `US$ ${v.toFixed(4)}`;
}

const NOME_DO_MODO: Record<Saude['ia'], string> = {
  real: 'real',
  fake: 'fake (sem custo)',
  mista: 'mista (real e gravada)',
};

const segundos = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

/** Custo total, chamadas, custo e tempo por papel, e cada falha com o motivo. Com --ia fake, tudo custa zero. */
export function resumoDaIa(registro: RegistroLlm, modo: Saude['ia']): string {
  const chamadas = registro.chamadas;
  const falhas = chamadas.filter((c) => !c.sucesso).length;
  const cortes = chamadas.filter(foiCortada).length;
  const linhas = [
    `\nIA ${NOME_DO_MODO[modo]}: ${chamadas.length} chamada(s)${falhas ? `, ${falhas} com erro` : ''}${cortes ? `, ${cortes} cortada(s) por max_tokens` : ''}, custo total ${usd(registro.custoTotal())}`,
  ];
  const porPapel = new Map<
    string,
    { n: number; custo: number; ms: number; modelos: Set<string>; cacheLeitura: number; cacheEscrita: number }
  >();
  for (const c of chamadas) {
    const p = porPapel.get(c.perfil) ?? {
      n: 0,
      custo: 0,
      ms: 0,
      modelos: new Set<string>(),
      cacheLeitura: 0,
      cacheEscrita: 0,
    };
    p.n++;
    p.custo += c.custoUsd;
    p.ms += c.latenciaMs;
    p.modelos.add(`${c.provedor}:${c.modelo}`);
    p.cacheLeitura += c.tokensCacheLeitura;
    p.cacheEscrita += c.tokensCacheEscrita;
    porPapel.set(c.perfil, p);
  }
  for (const [perfil, p] of porPapel) {
    linhas.push(
      `   ${perfil.padEnd(11)} ${String(p.n).padStart(2)} chamada(s)  ${usd(p.custo)}  ${[...p.modelos].join(', ')}  tempo médio ${segundos(p.ms / p.n)}  cache: ${p.cacheLeitura} lidos, ${p.cacheEscrita} escritos`,
    );
  }
  for (const c of chamadas) {
    if (c.latenciaPrimeiroTokenMs !== undefined && c.provedor !== 'fake')
      linhas.push(`   ${c.perfil}: primeiro texto em ${segundos(c.latenciaPrimeiroTokenMs)}`);
    if (c.erro) linhas.push(`   falha em ${c.perfil} (${c.modelo}, tentativa ${c.tentativa}): ${c.erro}`);
  }
  return linhas.join('\n');
}
