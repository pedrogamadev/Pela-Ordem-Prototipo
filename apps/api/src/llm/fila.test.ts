import { describe, expect, it } from 'vitest';
import { FilaPorModelo } from './fila.ts';

describe('fila por modelo', () => {
  it('libera até o limite na hora e põe o excedente para depois de um minuto, em ordem', () => {
    const fila = new FilaPorModelo({ m: 2 });
    expect([fila.reservar('m', 0), fila.reservar('m', 10_000)]).toEqual([0, 0]);
    // O 3º espera o 1º sair da janela; o 4º, o 2º; o 5º, a vaga do 3º.
    expect(fila.reservar('m', 20_000)).toBe(41_000);
    expect(fila.reservar('m', 20_000)).toBe(51_000);
    expect(fila.reservar('m', 20_000)).toBe(102_000);
  });

  it('depois da janela, ninguém espera; um modelo não ocupa a vaga do outro', () => {
    const fila = new FilaPorModelo({ a: 1, b: 1 });
    expect([fila.reservar('a', 0), fila.reservar('b', 0), fila.reservar('a', 61_000)]).toEqual([0, 0, 0]);
  });

  it('modelo sem limite conhecido não espera', () => {
    const fila = new FilaPorModelo({});
    expect(Array.from({ length: 50 }, () => fila.reservar('x', 0)).every((ms) => ms === 0)).toBe(true);
  });
});
