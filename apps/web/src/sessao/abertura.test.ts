import type { EventoPublico } from '@pela-ordem/contracts';
import { describe, expect, it } from 'vitest';
import { duracaoDaFala, falaDaVez, naAbertura, proximaFala } from './abertura.ts';
import { avisoDaVez, cenaAtual } from './cena.ts';

const em = 1_000;
const fala = (seq: number, texto: string): EventoPublico => ({
  seq,
  em,
  tipo: 'SEGMENTO_FALADO',
  autor: 'JUIZ',
  texto,
  emocao: 'neutro',
  destacar: false,
});
/** Como o servidor manda: tudo de uma vez, já com a inquirição aberta. */
const ata: EventoPublico[] = [
  { seq: 1, em, tipo: 'SESSAO_INICIADA', casoId: '01', nivel: 'FACIL' },
  { seq: 2, em, tipo: 'FASE_INICIADA', fase: 'ABERTURA', prazoEm: null },
  { seq: 3, em, tipo: 'PALAVRA_CONCEDIDA', participante: 'JUIZ' },
  fala(4, 'Declaro aberta a sessão.'),
  fala(5, 'Com a palavra, a defesa.'),
  { seq: 6, em, tipo: 'FASE_INICIADA', fase: 'INQUIRICAO', prazoEm: null },
  { seq: 7, em, tipo: 'PALAVRA_CONCEDIDA', participante: 'DEFESA' },
];
const ver = (ditas: number) => {
  const { eventos, estado } = naAbertura(ata, ditas);
  return { cena: cenaAtual(eventos, estado), aviso: avisoDaVez(estado), estado };
};

describe('abertura da sessão', () => {
  it('antes da primeira fala, o juiz tem a palavra e ainda não disse nada', () => {
    const { cena, estado } = ver(0);
    expect(estado.fase).toBe('ABERTURA');
    expect(cena).toMatchObject({ falando: 'JUIZ', juiz: null, convidado: 'REU' });
  });

  it('uma fala por vez, e a vez só vira da defesa depois da última', () => {
    for (const [ditas, texto] of [
      [1, 'Declaro aberta a sessão.'],
      [2, 'Com a palavra, a defesa.'],
    ] as const) {
      expect(ver(ditas)).toMatchObject({
        cena: { falando: 'JUIZ', juiz: { texto } },
        aviso: { minhaVez: false },
        estado: { fase: 'ABERTURA' },
      });
      expect(falaDaVez(ata, ditas)).toBe(texto);
    }
    expect(falaDaVez(ata, 0)).toBeNull();
  });

  it('depois da última fala, termina', () => {
    expect(proximaFala(ata, 0)).toBe(1);
    expect(proximaFala(ata, 1)).toBe(2);
    expect(proximaFala(ata, 2)).toBeNull();
  });

  it('se a ata ainda está chegando, espera em vez de terminar antes da hora', () => {
    expect(proximaFala([], 0)).toBe(0);
    expect(proximaFala(ata.slice(0, 4), 1)).toBe(1);
    expect(naAbertura([], 0).estado.fase).toBeNull();
  });

  it('fala comprida fica mais tempo, e a curta tem um mínimo', () => {
    expect(duracaoDaFala('a'.repeat(150))).toBeGreaterThan(duracaoDaFala('a'.repeat(70)));
    expect(duracaoDaFala('Oi.')).toBe(duracaoDaFala(''));
  });
});
