import type { EventoPublico } from '@pela-ordem/contracts';
import { estadoInicial, evolve } from '@pela-ordem/engine';
import { describe, expect, it } from 'vitest';
import { relogios } from './cronometro.ts';
import { campoAberto, envioProximo } from './rascunho.ts';

const T = 1_000_000;
const naFase = (fase: 'INQUIRICAO' | 'ACUSACAO' | 'DEFESA', participante: 'DEFESA' | 'ACUSACAO') =>
  (
    [
      { seq: 1, em: T, tipo: 'SESSAO_INICIADA', casoId: '01', nivel: 'MEDIO' },
      { seq: 2, em: T, tipo: 'FASE_INICIADA', fase, prazoEm: fase === 'INQUIRICAO' ? null : T + 300_000 },
      { seq: 3, em: T, tipo: 'PALAVRA_CONCEDIDA', participante },
    ] satisfies EventoPublico[]
  ).reduce(evolve, estadoInicial());

describe('aviso de envio automático', () => {
  it('aparece nos últimos 30 s da defesa, e só nela', () => {
    const defesa = naFase('DEFESA', 'DEFESA');
    expect(envioProximo(defesa, relogios(defesa, T + 269_999))).toBe(false);
    expect(envioProximo(defesa, relogios(defesa, T + 270_000))).toBe(true);
    const acusacao = naFase('ACUSACAO', 'ACUSACAO');
    expect(envioProximo(acusacao, relogios(acusacao, T + 299_000))).toBe(false);
  });
});

describe('campo aberto', () => {
  it('a pergunta não tem prazo, a defesa tem o da fase, e na fala do promotor não há campo', () => {
    expect(campoAberto(naFase('INQUIRICAO', 'DEFESA'))).toMatchObject({ tipo: 'PERGUNTA', prazoEm: null });
    expect(campoAberto(naFase('DEFESA', 'DEFESA'))).toMatchObject({ tipo: 'DEFESA', prazoEm: T + 300_000 });
    expect(campoAberto(naFase('ACUSACAO', 'ACUSACAO'))).toBeNull();
  });
});
