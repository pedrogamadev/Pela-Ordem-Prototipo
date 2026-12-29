/** Quantos cartões fechados cabem lado a lado. A largura deles, em estilos.css, conta com isto. */
export const POR_FILEIRA = 5;
/** O espaço entre os cartões, em px. O mesmo do `gap-4`. */
export const VAO = 16;

/** Mesma altura fechado (9:16) e aberto (16:9): só a largura muda. */
export const larguraFechado = (altura: number) => (altura * 9) / 16;
export const larguraAberto = (altura: number) => (altura * 16) / 9;

export function emFileiras<T>(itens: readonly T[]): T[][] {
  const fileiras: T[][] = [];
  for (let i = 0; i < itens.length; i += POR_FILEIRA) fileiras.push(itens.slice(i, i + POR_FILEIRA));
  return fileiras;
}

/**
 * Quanto a fileira desliza para a esquerda quando um cartão abre. Ele precisa caber inteiro e continuar
 * cobrindo o lugar onde estava: se saísse de baixo do mouse, o vizinho abriria no lugar dele.
 */
export function desvioAoAbrir(o: {
  indice: number;
  /** Onde o cartão está agora, a partir do começo da fileira. */
  esquerda: number;
  altura: number;
  larguraDaFileira: number;
}): number {
  /** Onde ele ficaria sem desvio, com os outros fechados. */
  const lugar = o.indice * (larguraFechado(o.altura) + VAO);
  const destino = Math.min(lugar, o.esquerda, o.larguraDaFileira - larguraAberto(o.altura));
  return lugar - Math.max(0, destino);
}
