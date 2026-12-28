import { estadoInicial } from '@pela-ordem/engine';
import { describe, expect, it } from 'vitest';
import { formatarEvento } from './formatar.ts';

describe('eventos no terminal', () => {
  it('avisa que o promotor terminou e quanto tempo resta para a última contestação', () => {
    const ev = {
      tipo: 'FALA_CONCLUIDA',
      seq: 30,
      em: 1_000,
      participante: 'ACUSACAO',
      encerraEm: 11_000,
    } as const;
    expect(formatarEvento(ev, estadoInicial())).toMatch(/promotor terminou.*0:10.*contestação/);
  });
});
