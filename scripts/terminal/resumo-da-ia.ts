import type { ModoIa } from '../../apps/api/src/llm/fabrica.ts';
import { foiCortada, type RegistroLlm } from '../../apps/api/src/llm/registro.ts';

function usd(v: number): string {
  return `US$ ${v.toFixed(4)}`;
}

/** Custo total, chamadas e custo por papel. Com --ia fake, tudo custa zero. */
export function resumoDaIa(registro: RegistroLlm, modo: ModoIa): string {
  const chamadas = registro.chamadas;
  const falhas = chamadas.filter((c) => !c.sucesso).length;
  const cortes = chamadas.filter(foiCortada).length;
  const linhas = [
    `\nIA ${modo === 'real' ? 'real' : 'fake (sem custo)'}: ${chamadas.length} chamada(s)${falhas ? `, ${falhas} com erro` : ''}${cortes ? `, ${cortes} cortada(s) por max_tokens` : ''}, custo total ${usd(registro.custoTotal())}`,
  ];
  const porPapel = new Map<
    string,
    { n: number; custo: number; modelos: Set<string>; cacheLeitura: number; cacheEscrita: number }
  >();
  for (const c of chamadas) {
    const p = porPapel.get(c.perfil) ?? {
      n: 0,
      custo: 0,
      modelos: new Set<string>(),
      cacheLeitura: 0,
      cacheEscrita: 0,
    };
    p.n++;
    p.custo += c.custoUsd;
    p.modelos.add(`${c.provedor}:${c.modelo}`);
    p.cacheLeitura += c.tokensCacheLeitura;
    p.cacheEscrita += c.tokensCacheEscrita;
    porPapel.set(c.perfil, p);
  }
  for (const [perfil, p] of porPapel) {
    linhas.push(
      `   ${perfil.padEnd(11)} ${String(p.n).padStart(2)} chamada(s)  ${usd(p.custo)}  ${[...p.modelos].join(', ')}  cache: ${p.cacheLeitura} lidos, ${p.cacheEscrita} escritos`,
    );
  }
  return linhas.join('\n');
}
