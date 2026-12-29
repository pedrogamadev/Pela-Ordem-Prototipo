import { describe, expect, it } from 'vitest';
import { desvioAoAbrir, emFileiras, larguraAberto, larguraFechado, POR_FILEIRA, VAO } from './fileira.ts';

type Aberto = { indice: number; desvio: number } | null;

/** Onde cada cartão fica, com um deles aberto ou nenhum. */
function lugares(quantos: number, altura: number, aberto: Aberto) {
  let x = -(aberto?.desvio ?? 0);
  return Array.from({ length: quantos }, (_, i) => {
    const largura = i === aberto?.indice ? larguraAberto(altura) : larguraFechado(altura);
    const lugar = { inicio: x, fim: x + largura };
    x += largura + VAO;
    return lugar;
  });
}

/** A altura do cartão quando cinco ocupam a fileira toda. */
const alturaCheia = (fileira: number) => (((fileira - (POR_FILEIRA - 1) * VAO) / POR_FILEIRA) * 16) / 9;

const situacoes = [976, 1136, 1318, 1392].flatMap((fileira) =>
  // A janela baixa encolhe os cartões, e sobra espaço à direita.
  [1, 0.7].flatMap((encolhe) =>
    [1, 2, 3, 4, 5].map((quantos) => ({ fileira, quantos, altura: alturaCheia(fileira) * encolhe })),
  ),
);

const FOLGA = 1e-6;

describe('fileira do catálogo', () => {
  it.each(situacoes)(
    'fileira de $fileira px com $quantos cartões de $altura px: o cartão aberto cabe e não sai de baixo do mouse',
    ({ fileira, quantos, altura }) => {
      const abrir = (antes: Aberto, indice: number) => {
        const de = lugares(quantos, altura, antes)[indice];
        if (!de) throw new Error('cartão fora da fileira');
        // Fora da área visível não há como passar o mouse.
        if (de.fim <= 0 || de.inicio >= fileira) return null;
        const depois = {
          indice,
          desvio: desvioAoAbrir({ indice, esquerda: de.inicio, altura, larguraDaFileira: fileira }),
        };
        const para = lugares(quantos, altura, depois)[indice];
        if (!para) throw new Error('cartão fora da fileira');
        expect(depois.desvio).toBeGreaterThanOrEqual(0);
        expect(para.inicio).toBeGreaterThanOrEqual(-FOLGA);
        expect(para.fim).toBeLessThanOrEqual(fileira + FOLGA);
        expect(para.inicio).toBeLessThanOrEqual(Math.max(0, de.inicio) + FOLGA);
        expect(para.fim).toBeGreaterThanOrEqual(Math.min(fileira, de.fim) - FOLGA);
        return depois;
      };
      // De fechado, e depois de qualquer cartão para qualquer outro, três trocas seguidas.
      const todos = Array.from({ length: quantos }, (_, i) => i);
      let estados: Aberto[] = [null];
      for (let troca = 0; troca < 3; troca++)
        estados = estados.flatMap((antes) =>
          todos.filter((i) => i !== antes?.indice).flatMap((i) => abrir(antes, i) ?? []),
        );
    },
  );

  it('com espaço de sobra à direita, a fileira não se mexe', () => {
    expect(desvioAoAbrir({ indice: 0, esquerda: 0, altura: 400, larguraDaFileira: 1300 })).toBe(0);
    const segundo = larguraFechado(400) + VAO;
    expect(desvioAoAbrir({ indice: 1, esquerda: segundo, altura: 400, larguraDaFileira: 1300 })).toBe(0);
  });

  it('quebra em fileiras de cinco', () => {
    expect(emFileiras([1, 2, 3, 4, 5, 6, 7])).toEqual([
      [1, 2, 3, 4, 5],
      [6, 7],
    ]);
    expect(emFileiras([])).toEqual([]);
  });
});
