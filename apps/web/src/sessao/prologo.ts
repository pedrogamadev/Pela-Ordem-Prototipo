import type { CenaDoPrologo } from '@pela-ordem/contracts';

/** O texto da cena em pedaços. O que está censurado vira uma tarja na tela. */
export function partesDoTexto(texto: string): { texto: string; censurado: boolean; inicio: number }[] {
  return [...texto.matchAll(/█+|[^█]+/g)].map((m) => ({
    texto: m[0],
    censurado: m[0].startsWith('█'),
    inicio: m.index,
  }));
}

/** Para o leitor de tela: a tarja não tem som. Duas seguidas, como nome e sobrenome, são ditas uma vez. */
export const textoLido = (texto: string) => texto.replace(/█+(\s+█+)*/g, 'censurado');

/** "por volta das 23h" vira "por volta das" e "23h": só o relógio aparece grande. */
export function horaEmDestaque(hora: string): { antes: string; relogio: string } {
  const relogio = hora.match(/\d{1,2}h\d{0,2}/)?.[0] ?? hora;
  return { antes: hora.slice(0, hora.indexOf(relogio)).trim(), relogio };
}

const MINIMO_MS = 3_800;
const MAXIMO_MS = 6_500;

/** Quanto a cena fica na tela: o tempo de olhar o desenho e o de ler o texto. */
export const duracaoDaCena = ({ texto }: Pick<CenaDoPrologo, 'texto'>) =>
  Math.min(MAXIMO_MS, Math.max(MINIMO_MS, 2_600 + texto.length * 45));
