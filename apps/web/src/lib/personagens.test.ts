import { describe, expect, it } from 'vitest';
import { enderecoDaImagem, expressoesDe, type Papel } from './personagens.ts';

describe('endereço da ilustração', () => {
  it.each<[Papel, string]>([
    [{ promotor: 'henrique-sales' }, '/personagens/comum/promotores/henrique-sales/irritado.webp'],
    [{ testemunha: 'marlene' }, '/personagens/01-x/testemunhas/marlene/irritado.webp'],
  ])('%j muda com a emoção', (papel, endereco) => {
    expect(enderecoDaImagem('01-x', papel, 'irritado')).toBe(endereco);
    expect(enderecoDaImagem('01-x', papel)).toBe(endereco.replace('irritado', 'neutro'));
  });

  it.each<[Papel, string]>([
    [{ juiz: 'helena-prado' }, '/personagens/comum/juizes/helena-prado/neutro.webp'],
    ['defesa', '/personagens/comum/defesa/neutro.webp'],
    ['reu', '/personagens/01-x/reu/neutro.webp'],
    ['vitima', '/personagens/01-x/vitima/neutro.webp'],
    [{ jurado: 'J3' }, '/personagens/01-x/jurados/J3.webp'],
  ])('%j tem uma imagem só, com qualquer emoção', (papel, endereco) => {
    expect(enderecoDaImagem('01-x', papel)).toBe(endereco);
    expect(enderecoDaImagem('01-x', papel, 'irritado')).toBe(endereco);
  });

  it('promotor, juiz e defesa são os mesmos em qualquer caso', () => {
    for (const papel of [{ promotor: 'p' }, { juiz: 'j' }, 'defesa'] as const)
      expect(enderecoDaImagem('01-x', papel)).toBe(enderecoDaImagem('02-y', papel));
  });

  it('só o promotor e a testemunha têm as 4 expressões', () => {
    const quatro = ['neutro', 'nervoso', 'irritado', 'confiante'];
    expect(expressoesDe({ promotor: 'henrique-sales' })).toEqual(quatro);
    expect(expressoesDe({ testemunha: 'marlene' })).toEqual(quatro);
    for (const papel of [{ juiz: 'helena-prado' }, 'reu', 'vitima', 'defesa', { jurado: 'J1' }] as const)
      expect(expressoesDe(papel)).toEqual(['neutro']);
  });
});
