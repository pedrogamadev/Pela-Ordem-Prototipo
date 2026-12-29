import type { EventoInterno } from '@pela-ordem/contracts';
import type { ChamadaDoPainel } from '@pela-ordem/contracts/painel';
import { describe, expect, it } from 'vitest';
import { contaDoPapel, custoTotal, linhaTecnica, situacaoDaArmadilha } from './derivar.ts';

const chamada = (extra: Partial<ChamadaDoPainel> = {}): ChamadaDoPainel => ({
  id: 'llm-1',
  papel: 'juiz',
  modelo: 'anthropic:claude-haiku-5-5',
  promptVersao: 'juiz.v2',
  situacao: 'OK',
  tentativa: 1,
  reserva: false,
  criadoEm: 0,
  latenciaMs: 1_000,
  tokens: { entrada: 100, saida: 20, cacheLeitura: 900, cacheEscrita: 0 },
  usoParcial: false,
  custoUsd: 0.01,
  desvios: [],
  ...extra,
});

describe('conta por papel', () => {
  it('soma só o papel, conta as falhas e tira a média só do que deu certo', () => {
    const chamadas = [
      chamada(),
      chamada({ latenciaMs: 3_000 }),
      chamada({ situacao: 'FALHOU', latenciaMs: 60_000, custoUsd: 0 }),
      chamada({ papel: 'promotor', custoUsd: 1 }),
    ];
    expect(contaDoPapel(chamadas, 'juiz')).toEqual({
      chamadas: 3,
      falhas: 1,
      custoUsd: 0.02,
      mediaMs: 2_000,
      entrada: 3_000,
      saida: 60,
      cacheLeitura: 2_700,
    });
    expect(contaDoPapel(chamadas, 'jurados')).toMatchObject({ chamadas: 0, mediaMs: null });
    expect(custoTotal(chamadas)).toBeCloseTo(1.02, 12);
  });
});

const fala = (seq: number, armadilhaId?: string): EventoInterno => ({
  seq,
  em: 0,
  tipo: 'SEGMENTO_FALADO',
  autor: 'PROMOTOR',
  texto: 'A testemunha viu o réu.',
  emocao: 'confiante',
  destacar: false,
  alegacoes: armadilhaId ? [{ fatoId: 'F7', distorcida: true, armadilhaId }] : [],
});
const fase = (seq: number, qual: 'ACUSACAO' | 'DEFESA'): EventoInterno => ({
  seq,
  em: 0,
  tipo: 'FASE_INICIADA',
  fase: qual,
  prazoEm: null,
});

describe('situação de cada armadilha', () => {
  const acusacao = [fase(1, 'ACUSACAO'), fala(2)];
  it('não dita, no ar, perdida quando a fase acaba', () => {
    expect(situacaoDaArmadilha({ id: 'A1' }, acusacao)).toEqual({ situacao: 'NAO_DITA', linha: null });
    const dita = [...acusacao, fala(3, 'A1')];
    expect(situacaoDaArmadilha({ id: 'A1' }, dita)).toEqual({ situacao: 'NO_AR', linha: 3 });
    expect(situacaoDaArmadilha({ id: 'A1' }, [...dita, fase(4, 'DEFESA')])).toEqual({
      situacao: 'PERDIDA',
      linha: 3,
    });
  });

  it('acertada quando pontua, e continua acertada depois da fase', () => {
    const pontos: EventoInterno = {
      seq: 4,
      em: 0,
      tipo: 'PONTOS_CONCEDIDOS',
      intervencaoSeq: 3,
      regra: 'PELA_ORDEM_EM_DISTORCAO_PLANTADA',
      pontos: 10,
      armadilhaId: 'A1',
    };
    const ata = [...acusacao, fala(3, 'A1'), pontos, fase(5, 'DEFESA')];
    expect(situacaoDaArmadilha({ id: 'A1' }, ata).situacao).toBe('ACERTADA');
    expect(situacaoDaArmadilha({ id: 'A2' }, ata).situacao).toBe('NAO_DITA');
  });
});

describe('linha da ata técnica', () => {
  it('marca a linha plantada e diz o fato distorcido', () => {
    expect(linhaTecnica(fala(3, 'A1'))).toMatchObject({ plantada: 'A1', detalhe: 'fatos: F7 distorcido' });
    expect(linhaTecnica(fala(4))).not.toHaveProperty('plantada');
  });

  it('diz se quem decidiu foi o código ou a IA, com o motivo', () => {
    const decisao = {
      seq: 9,
      em: 0,
      tipo: 'INTERVENCAO_DECIDIDA',
      intervencaoSeq: 7,
      decisao: 'INDEFERIDA',
      fala: 'Indefiro.',
      motivo: 'A linha não tem distorção.',
    } as const;
    expect(linhaTecnica({ ...decisao, correcaoCerta: null, avaliadoPor: 'CODIGO' })).toMatchObject({
      titulo: 'Juiz indeferiu · decidido pelo código',
      detalhe: 'A linha não tem distorção.',
    });
    expect(linhaTecnica({ ...decisao, correcaoCerta: false, avaliadoPor: 'JUIZ_IA' })).toMatchObject({
      titulo: 'Juiz indeferiu · decidido pela IA',
      detalhe: 'correção errada · A linha não tem distorção.',
    });
  });
});
