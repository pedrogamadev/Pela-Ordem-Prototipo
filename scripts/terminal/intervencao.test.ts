import { describe, expect, it } from 'vitest';
import { lerIntervencao } from './intervencao.ts';

describe('intervenção digitada no terminal', () => {
  it('só com a linha: pede a palavra e deixa a explicação para depois', () => {
    expect(lerIntervencao('po 12')).toEqual({ tipo: 'PELA_ORDEM', linhaSeq: 12, explicacao: null });
    expect(lerIntervencao('  PR 7 ')).toEqual({ tipo: 'PROTESTO_EM_ATA', linhaSeq: 7, explicacao: null });
  });

  it('formato antigo, com a explicação na mesma linha, continua valendo', () => {
    expect(lerIntervencao('po 12 Ela não viu o rosto.')).toEqual({
      tipo: 'PELA_ORDEM',
      linhaSeq: 12,
      explicacao: 'Ela não viu o rosto.',
    });
  });

  it('o resto não é intervenção', () => {
    for (const l of ['', 'dica', 'po', 'po doze', 'pela ordem 12', 'po 12x']) {
      expect(lerIntervencao(l)).toBeNull();
    }
  });
});
