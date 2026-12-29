import type { EventoPublico } from '@pela-ordem/contracts';
import { type Estado, estadoInicial, evolve } from '@pela-ordem/engine';

/**
 * A abertura da sessão, dita uma fala por vez. O servidor manda as falas do juiz todas juntas, e já com a
 * inquirição aberta. A tela mostra a ata só até a fala da vez: a cena, a trilha e a faixa saem dela sozinhas.
 */
type Abertura = {
  falas: { indice: number; texto: string }[];
  /** Onde a fase seguinte começa. `null` = ela ainda não chegou. */
  fim: number | null;
};

function lerAbertura(eventos: readonly EventoPublico[]): Abertura {
  const seguinte = eventos.findIndex((ev) => ev.tipo === 'FASE_INICIADA' && ev.fase !== 'ABERTURA');
  const fim = seguinte === -1 ? null : seguinte;
  const falas = eventos
    .slice(0, fim ?? eventos.length)
    .flatMap((ev, indice) => (ev.tipo === 'SEGMENTO_FALADO' ? [{ indice, texto: ev.texto }] : []));
  return { falas, fim };
}

/** Quantas falas ficam ditas depois desta. `null` = a abertura terminou. */
export function proximaFala(eventos: readonly EventoPublico[], ditas: number): number | null {
  const { falas, fim } = lerAbertura(eventos);
  if (ditas < falas.length) return ditas + 1;
  // Falta chegar o resto da abertura: espera.
  return fim === null ? ditas : null;
}

/** A última fala dita. `null` antes da primeira. */
export const falaDaVez = (eventos: readonly EventoPublico[], ditas: number): string | null =>
  lerAbertura(eventos).falas[ditas - 1]?.texto ?? null;

/** A partida como a tela deve mostrá-la, com `ditas` falas da abertura. */
export function naAbertura(
  eventos: readonly EventoPublico[],
  ditas: number,
): { eventos: EventoPublico[]; estado: Estado } {
  const { falas, fim } = lerAbertura(eventos);
  const vistos = eventos.slice(0, falas[ditas]?.indice ?? fim ?? eventos.length);
  return { eventos: vistos, estado: vistos.reduce<Estado>(evolve, estadoInicial()) };
}

const MINIMO_MS = 2_600;

/** O tempo de ler a fala. */
export const duracaoDaFala = (texto: string) => Math.max(MINIMO_MS, 1_100 + texto.length * 38);
