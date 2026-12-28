import type { Decisao, Emocao, EventoPublico } from '@pela-ordem/contracts';
import { estadoInicial, evolve } from '@pela-ordem/engine';
import { describe, expect, it } from 'vitest';
import { cenaAtual } from './cena.ts';
import { expressoes } from './expressoes.ts';

type SemSeq<E> = E extends unknown ? Omit<E, 'seq' | 'em'> : never;
type Evento = SemSeq<EventoPublico>;

/** As expressões depois destes eventos, numerados de 1 em diante. */
const ver = (...eventos: Evento[]) => {
  const ata = eventos.map((ev, i) => ({ ...ev, seq: i + 1, em: 1_000 }) as EventoPublico);
  const estado = ata.reduce(evolve, estadoInicial());
  return expressoes(cenaAtual(ata, estado), estado.pausa !== null);
};
const fala = (autor: 'JUIZ' | 'PROMOTOR' | 'TESTEMUNHA', emocao: Emocao): Evento => ({
  tipo: 'SEGMENTO_FALADO',
  autor,
  texto: `Fala com ${emocao}.`,
  emocao,
  destacar: false,
});

const inquiricao: Evento[] = [
  { tipo: 'SESSAO_INICIADA', casoId: '01', nivel: 'FACIL' },
  { tipo: 'FASE_INICIADA', fase: 'INQUIRICAO', prazoEm: null },
  { tipo: 'PALAVRA_CONCEDIDA', participante: 'DEFESA' },
];
const pergunta = (numero: number): Evento[] => [
  { tipo: 'PERGUNTA_FEITA', numero, texto: `Pergunta ${numero}?` },
  { tipo: 'PALAVRA_CONCEDIDA', participante: 'TESTEMUNHA' },
];
const acusacao: Evento[] = [
  { tipo: 'SESSAO_INICIADA', casoId: '01', nivel: 'FACIL' },
  { tipo: 'FASE_INICIADA', fase: 'ACUSACAO', prazoEm: 300_000 },
  { tipo: 'PALAVRA_CONCEDIDA', participante: 'ACUSACAO' },
];
/** O pedido contra a linha 4, a primeira do promotor. */
const pedido = (intervencao: 'PELA_ORDEM' | 'PROTESTO_EM_ATA'): Evento[] => [
  { tipo: 'INTERVENCAO_PEDIDA', intervencao, linhaContestadaSeq: 4, prazoFundamentacaoEm: 46_000 },
  { tipo: 'FALA_PAUSADA', participante: 'ACUSACAO' },
];
const decidir = (intervencaoSeq: number, decisao: Decisao): Evento[] => [
  { tipo: 'INTERVENCAO_FUNDAMENTADA', intervencaoSeq, transcricao: 'Não foi isso.' },
  { tipo: 'INTERVENCAO_DECIDIDA', intervencaoSeq, decisao, fala: 'Decido.' },
  { tipo: 'FALA_RETOMADA', participante: 'ACUSACAO', prazoEm: 300_000 },
];
/** Uma linha neutra contestada: o que aparecer no rosto dele não vem da fala. */
const contestada = [...acusacao, fala('PROMOTOR', 'neutro'), ...pedido('PELA_ORDEM')];

describe('expressão do promotor', () => {
  it('fala pausada por uma intervenção: irritado', () => {
    expect(ver(...contestada).PROMOTOR).toEqual({ emocao: 'irritado', aVista: true });
  });

  it('decisão deferida à vista: nervoso', () => {
    expect(ver(...contestada, ...decidir(5, 'DEFERIDA')).PROMOTOR).toEqual({
      emocao: 'nervoso',
      aVista: true,
    });
  });

  it('decisão indeferida à vista: confiante', () => {
    expect(ver(...contestada, ...decidir(5, 'INDEFERIDA')).PROMOTOR).toEqual({
      emocao: 'confiante',
      aVista: true,
    });
  });

  it('fora disso: a da fala no balão', () => {
    for (const emocao of ['neutro', 'nervoso', 'irritado', 'confiante'] as const)
      expect(ver(...acusacao, fala('PROMOTOR', emocao)).PROMOTOR).toEqual({ emocao, aVista: true });
  });

  it('a reação dura o mesmo que a decisão na cena, e depois volta a da fala', () => {
    const decidida = [...contestada, ...decidir(5, 'DEFERIDA')];
    const irritada = fala('PROMOTOR', 'irritado');
    expect(ver(...decidida, irritada, irritada).PROMOTOR.emocao).toBe('nervoso');
    expect(ver(...decidida, irritada, irritada, irritada).PROMOTOR.emocao).toBe('irritado');
  });

  it('segunda contestação com a primeira decisão ainda à vista: irritado', () => {
    const segunda = [...contestada, ...decidir(5, 'DEFERIDA'), ...pedido('PROTESTO_EM_ATA')];
    expect(ver(...segunda).PROMOTOR.emocao).toBe('irritado');
  });
});

describe('expressão da testemunha', () => {
  it('mostra a emoção da resposta que está no balão', () => {
    expect(ver(...inquiricao, ...pergunta(1), fala('TESTEMUNHA', 'irritado')).TESTEMUNHA).toEqual({
      emocao: 'irritado',
      aVista: true,
    });
  });

  it('pensando na resposta: neutro, mesmo que a anterior tenha sido irritada', () => {
    const { TESTEMUNHA } = ver(
      ...inquiricao,
      ...pergunta(1),
      fala('TESTEMUNHA', 'irritado'),
      { tipo: 'PALAVRA_CONCEDIDA', participante: 'DEFESA' },
      ...pergunta(2),
    );
    expect(TESTEMUNHA).toEqual({ emocao: 'neutro', aVista: false });
  });
});

describe('quem não tem fala no balão', () => {
  it('fica neutro e sem etiqueta', () => {
    const quieto = { emocao: 'neutro', aVista: false };
    const naInquiricao = ver(...inquiricao, ...pergunta(1), fala('TESTEMUNHA', 'nervoso'));
    expect(naInquiricao.PROMOTOR).toEqual(quieto);
    expect(ver(...acusacao).PROMOTOR).toEqual(quieto);
    expect(ver(...acusacao, fala('PROMOTOR', 'irritado')).TESTEMUNHA).toEqual(quieto);
  });

  it('juíza, réu e defesa ficam sempre no neutro, mesmo que a fala do juiz venha com emoção', () => {
    for (const cena of [ver(fala('JUIZ', 'irritado')), ver(...contestada, ...decidir(5, 'DEFERIDA'))])
      for (const autor of ['JUIZ', 'REU', 'DEFESA'] as const) expect(cena[autor].emocao).toBe('neutro');
  });
});
