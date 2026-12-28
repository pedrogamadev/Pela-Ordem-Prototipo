import { describe, expect, it } from 'vitest';
import { enderecoDaImagem, expressoesDe, type Papel } from './personagens.ts';

describe('endereço da ilustração', () => {
  it.each<[Papel, string]>([
    ['promotor', '/personagens/01-x/promotor/irritado.webp'],
    [{ testemunha: 'marlene' }, '/personagens/01-x/testemunhas/marlene/irritado.webp'],
    ['juiz', '/personagens/01-x/juiz/irritado.webp'],
    ['reu', '/personagens/01-x/reu/irritado.webp'],
    ['defesa', '/personagens/comum/defesa/irritado.webp'],
    [{ jurado: 'J3' }, '/personagens/01-x/jurados/J3.webp'],
  ])('%j', (papel, endereco) => {
    expect(enderecoDaImagem('01-x', papel, 'irritado')).toBe(endereco);
  });

  it('sem emoção, é o neutro', () => {
    expect(enderecoDaImagem('01-x', 'reu')).toBe('/personagens/01-x/reu/neutro.webp');
  });

  it('só o promotor e a testemunha têm as 4 expressões', () => {
    const quatro = ['neutro', 'nervoso', 'irritado', 'confiante'];
    expect(expressoesDe('promotor')).toEqual(quatro);
    expect(expressoesDe({ testemunha: 'marlene' })).toEqual(quatro);
    for (const papel of ['juiz', 'reu', 'defesa', { jurado: 'J1' }] as const)
      expect(expressoesDe(papel)).toEqual(['neutro']);
  });
});
