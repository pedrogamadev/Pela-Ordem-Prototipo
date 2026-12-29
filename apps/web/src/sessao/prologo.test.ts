import { describe, expect, it } from 'vitest';
import { duracaoDaCena, horaEmDestaque, partesDoTexto, textoLido } from './prologo.ts';

describe('texto censurado', () => {
  it('separa as tarjas do texto, na ordem e sem perder nada', () => {
    const texto = '██████ ██████ é encontrado na calçada.';
    const partes = partesDoTexto(texto);
    expect(partes.map((p) => [p.texto, p.censurado])).toEqual([
      ['██████', true],
      [' ', false],
      ['██████', true],
      [' é encontrado na calçada.', false],
    ]);
    expect(partes.map((p) => p.texto).join('')).toBe(texto);
    expect(new Set(partes.map((p) => p.inicio)).size).toBe(partes.length);
  });

  it('o leitor de tela ouve "censurado", uma vez por nome', () => {
    expect(textoLido('██████ ██████ é encontrado.')).toBe('censurado é encontrado.');
    expect(textoLido('“Um homem de camisa ██████, saindo apressado.”')).toBe(
      '“Um homem de camisa censurado, saindo apressado.”',
    );
    expect(textoLido('Um tiro.')).toBe('Um tiro.');
  });
});

describe('relógio da cena', () => {
  it.each([
    ['23h25', '', '23h25'],
    ['por volta das 23h', 'por volta das', '23h'],
    ['antes das 22h', 'antes das', '22h'],
    ['02h13', '', '02h13'],
  ])('%s: só a hora aparece grande', (hora, antes, relogio) => {
    expect(horaEmDestaque(hora)).toEqual({ antes, relogio });
  });
});

describe('tempo da cena', () => {
  it('texto maior fica mais tempo, sem passar depressa nem devagar demais', () => {
    const de = (letras: number) => duracaoDaCena({ texto: 'a'.repeat(letras) });
    expect(de(8)).toBe(3_800);
    expect(de(60)).toBeGreaterThan(de(35));
    expect(de(110)).toBe(6_500);
  });
});
