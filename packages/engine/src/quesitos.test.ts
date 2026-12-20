import { describe, expect, it } from 'vitest';
import { apurarQuesitos } from './quesitos.ts';
import { votos } from './testes-apoio.ts';

describe('apuração dos quesitos', () => {
  it('art. 483: encerra o quesito no 4º voto', () => {
    const a = apurarQuesitos(votos({}), 7);
    for (const q of a.quesitos) {
      expect(q.abertos).toHaveLength(4);
      expect(q.ordem).toHaveLength(7);
    }
  });

  it('art. 483, § 1º: 4 votos "não" na materialidade absolvem e encerram a votação', () => {
    const a = apurarQuesitos(votos({ materialidade: 'NAO' }), 1);
    expect(a.veredito).toBe('ABSOLVIDO');
    expect(a.quesitos.map((q) => q.quesito)).toEqual(['materialidade']);
  });

  it('art. 483, § 1º: 4 votos "não" na autoria absolvem e encerram a votação', () => {
    const a = apurarQuesitos(
      votos(
        { autoria: 'SIM' },
        { J1: { autoria: 'NAO' }, J2: { autoria: 'NAO' }, J3: { autoria: 'NAO' }, J4: { autoria: 'NAO' } },
      ),
      3,
    );
    expect(a.veredito).toBe('ABSOLVIDO');
    expect(a.quesitos.map((q) => q.quesito)).toEqual(['materialidade', 'autoria']);
    expect(a.quesitos[1]?.resultado).toBe('NAO');
  });

  it('art. 483, § 2º: 4 votos "sim" no quesito "o jurado absolve o acusado?" absolvem', () => {
    const a = apurarQuesitos(votos({ absolve: 'SIM' }), 9);
    expect(a.veredito).toBe('ABSOLVIDO');
    expect(a.quesitos).toHaveLength(3);
  });

  it('art. 483, § 3º: 4 votos "não" no 3º quesito condenam', () => {
    const a = apurarQuesitos(votos({ absolve: 'NAO' }), 9);
    expect(a.veredito).toBe('CONDENADO');
  });

  it('art. 483 e art. 487 (sigilo): votos depois do 4º não são abertos, mesmo numa votação 4 a 3', () => {
    const v = votos(
      { autoria: 'SIM' },
      { J5: { autoria: 'NAO' }, J6: { autoria: 'NAO' }, J7: { autoria: 'NAO' } },
    );
    for (let semente = 0; semente < 50; semente++) {
      const autoria = apurarQuesitos(v, semente).quesitos[1];
      expect(autoria?.abertos.filter((x) => x.voto === 'SIM')).toHaveLength(4);
      expect(autoria?.abertos.length).toBeLessThanOrEqual(7);
    }
  });

  it('a ordem de abertura vem da semente: mesma semente, mesma ordem', () => {
    const v = votos({}, { J2: { autoria: 'NAO' }, J4: { autoria: 'NAO' } });
    expect(apurarQuesitos(v, 123)).toEqual(apurarQuesitos(v, 123));
    const ordens = new Set(
      Array.from({ length: 20 }, (_, s) => apurarQuesitos(v, s).quesitos[0]?.ordem.join()),
    );
    expect(ordens.size).toBeGreaterThan(1);
  });
});
