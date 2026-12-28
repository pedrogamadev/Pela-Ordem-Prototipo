import type { EventoPublico } from '@pela-ordem/contracts';
import { estadoInicial, evolve } from '@pela-ordem/engine';
import { describe, expect, it } from 'vitest';
import { mmss } from '../lib/formato.ts';
import { acertarHora, horaDoJogo, relogios } from './cronometro.ts';

const T = 1_000_000;
const MIN = 60_000;
const acusacao: EventoPublico[] = [
  { seq: 1, em: T, tipo: 'SESSAO_INICIADA', casoId: '01', nivel: 'MEDIO' },
  { seq: 2, em: T, tipo: 'FASE_INICIADA', fase: 'ACUSACAO', prazoEm: T + 5 * MIN },
  { seq: 3, em: T, tipo: 'PALAVRA_CONCEDIDA', participante: 'ACUSACAO' },
];
const pedido: EventoPublico[] = [
  {
    seq: 5,
    em: T + MIN,
    tipo: 'INTERVENCAO_PEDIDA',
    intervencao: 'PELA_ORDEM',
    linhaContestadaSeq: 4,
    prazoFundamentacaoEm: T + MIN + 45_000,
  },
  { seq: 6, em: T + MIN, tipo: 'FALA_PAUSADA', participante: 'ACUSACAO' },
];
const estado = (...eventos: EventoPublico[]) => eventos.reduce(evolve, estadoInicial());

describe('hora do jogo', () => {
  it('anda na velocidade do servidor, a partir de quando a mensagem chegou', () => {
    const hora = { agora: T, velocidade: 20, recebidaEm: 500 };
    expect(horaDoJogo(hora, 500)).toBe(T);
    expect(horaDoJogo(hora, 3_500)).toBe(T + MIN);
    expect(horaDoJogo({ ...hora, velocidade: 1 }, 3_500)).toBe(T + 3_000);
  });
});

describe('acerto da hora pelos eventos', () => {
  const hora = { agora: T, velocidade: 2, recebidaEm: 500 };
  it('estimativa atrás do evento avança até ele; assim a contagem não abre com um segundo a mais', () => {
    const certa = acertarHora(hora, T + 2_004, 1_500);
    expect(horaDoJogo(certa, 1_500)).toBe(T + 2_004);
    expect(horaDoJogo(certa, 2_500)).toBe(T + 4_004);
  });
  it('evento antigo, reenviado depois de um F5, não atrasa o relógio', () => {
    expect(acertarHora(hora, T - MIN, 1_500)).toBe(hora);
  });
});

describe('cronômetros', () => {
  it('fase sem prazo não tem relógio', () => {
    const e = estado({ seq: 1, em: T, tipo: 'FASE_INICIADA', fase: 'INQUIRICAO', prazoEm: null });
    expect(relogios(e, T + MIN)).toEqual({ fase: null, explicacao: null, ultimaContestacao: null });
  });

  it('o relógio da fase corre até zero e não fica negativo', () => {
    const e = estado(...acusacao);
    expect(relogios(e, T + MIN).fase).toEqual({ restanteMs: 4 * MIN, parado: false });
    expect(relogios(e, T + 9 * MIN).fase).toEqual({ restanteMs: 0, parado: false });
  });

  it('na pausa, o da fase para e aparece o da explicação', () => {
    const r = relogios(estado(...acusacao, ...pedido), T + MIN + 15_000);
    expect(r).toEqual({
      fase: { restanteMs: 4 * MIN, parado: true },
      explicacao: { restanteMs: 30_000 },
      ultimaContestacao: null,
    });
  });

  it('explicação enviada: só o relógio parado da fase, até o juiz decidir', () => {
    const e = estado(...acusacao, ...pedido, {
      seq: 7,
      em: T + MIN + 20_000,
      tipo: 'INTERVENCAO_FUNDAMENTADA',
      intervencaoSeq: 5,
      transcricao: 'x',
    });
    expect(relogios(e, T + 2 * MIN)).toEqual({
      fase: { restanteMs: 4 * MIN, parado: true },
      explicacao: null,
      ultimaContestacao: null,
    });
  });

  it('promotor terminou: conta até a fase encerrar, some na pausa e volta inteira', () => {
    const concluida = (seq: number, em: number): EventoPublico => ({
      seq,
      em,
      tipo: 'FALA_CONCLUIDA',
      participante: 'ACUSACAO',
      encerraEm: em + 10_000,
    });
    const terminou = [...acusacao, concluida(4, T + MIN - 4_000)];
    expect(relogios(estado(...terminou), T + MIN).ultimaContestacao).toEqual({ restanteMs: 6_000 });
    expect(relogios(estado(...terminou), T + 2 * MIN).ultimaContestacao).toEqual({ restanteMs: 0 });
    expect(relogios(estado(...terminou, ...pedido), T + MIN).ultimaContestacao).toBeNull();
    const retomada: EventoPublico = {
      seq: 9,
      em: T + 2 * MIN,
      tipo: 'FALA_RETOMADA',
      participante: 'ACUSACAO',
      prazoEm: T + 6 * MIN,
    };
    const reaberta = estado(...terminou, ...pedido, retomada, concluida(10, T + 2 * MIN));
    expect(relogios(reaberta, T + 2 * MIN).ultimaContestacao).toEqual({ restanteMs: 10_000 });
  });

  it('retomada a fala, vale o prazo novo, sem o tempo da pausa', () => {
    const e = estado(
      ...acusacao,
      ...pedido,
      {
        seq: 8,
        em: T + MIN + 30_000,
        tipo: 'INTERVENCAO_DECIDIDA',
        intervencaoSeq: 5,
        decisao: 'DEFERIDA',
        fala: 'Defiro.',
      },
      {
        seq: 10,
        em: T + MIN + 30_000,
        tipo: 'FALA_RETOMADA',
        participante: 'ACUSACAO',
        prazoEm: T + 5 * MIN + 30_000,
      },
    );
    expect(relogios(e, T + MIN + 30_000).fase).toEqual({ restanteMs: 4 * MIN, parado: false });
  });

  it('mostra minutos e segundos, e 00:00 só no fim', () => {
    expect([252_000, 59_001, 1, 0, -5].map(mmss)).toEqual(['04:12', '01:00', '00:01', '00:00', '00:00']);
  });
});
