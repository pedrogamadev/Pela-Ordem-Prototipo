import { describe, expect, it } from 'vitest';
import { classificarIntervencao } from './intervencao.ts';
import { RITO_PROTOTIPO } from './rito-prototipo.ts';
import {
  ateAcusacao,
  DISTORCAO,
  iniciar,
  Mesa,
  SILENCIO,
  seg,
  ultimaLinhaDoPromotor,
  votos,
} from './testes-apoio.ts';

describe('rito do protótipo', () => {
  it('desliga interrogatório, réplica e tréplica e grava a versão própria', () => {
    expect(RITO_PROTOTIPO.versao).toBe('juri-prototipo@1');
    const desligadas = RITO_PROTOTIPO.fases.filter((f) => !f.ligada).map((f) => f.id);
    expect(desligadas).toEqual(['INTERROGATORIO', 'REPLICA', 'TREPLICA']);
  });

  it('segue abertura → inquirição → acusação → defesa → quesitos', () => {
    const m = ateAcusacao(new Mesa());
    expect(m.estado.fase).toBe('ACUSACAO');
    m.ok({ tipo: 'ENCERRAR_FALA', participante: 'ACUSACAO' });
    expect(m.estado.fase).toBe('DEFESA');
    m.ok({ tipo: 'ENCERRAR_FALA', participante: 'DEFESA' });
    expect(m.estado.fase).toBe('QUESITOS');
    expect(m.estado.fasesOcorridas).toEqual(['ABERTURA', 'INQUIRICAO', 'ACUSACAO', 'DEFESA', 'QUESITOS']);
  });

  it('art. 476, § 4º: no rito completo a tréplica só existe se houve réplica', () => {
    const m = iniciar(new Mesa(), 'MEDIO', 'juri@1');
    m.ok({ tipo: 'ENCERRAR_FALA', participante: 'JUIZ' });
    m.ok({ tipo: 'ENCERRAR_FALA', participante: 'DEFESA' }); // inquirição
    expect(m.estado.fase).toBe('INTERROGATORIO');
    m.ok({ tipo: 'ENCERRAR_FALA', participante: 'DEFESA' });
    m.ok({ tipo: 'ENCERRAR_FALA', participante: 'ACUSACAO' });
    m.ok({ tipo: 'ENCERRAR_FALA', participante: 'DEFESA' });
    expect(m.estado.fase).toBe('QUESITOS');
    expect(m.estado.fasesOcorridas).not.toContain('TREPLICA');
  });

  it('a ata é a fonte da verdade: o estado é sempre eventos.reduce(evolve)', async () => {
    const { reconstruir } = await import('./evolve.ts');
    const { estadoInicial } = await import('./estado.ts');
    const m = ateAcusacao(new Mesa());
    m.ok(seg('PROMOTOR', 'Senhores jurados.'));
    expect(reconstruir(m.ata, estadoInicial())).toEqual(m.estado);
  });
});

describe('inquirição', () => {
  it('art. 473: a defesa pergunta à testemunha e a palavra volta depois da resposta', () => {
    const m = iniciar(new Mesa());
    m.ok({ tipo: 'ENCERRAR_FALA', participante: 'JUIZ' });
    m.ok({ tipo: 'PERGUNTAR', texto: 'Onde a senhora estava?' });
    expect(m.estado.comAPalavra).toBe('TESTEMUNHA');
    expect(m.recusa({ tipo: 'PERGUNTAR', texto: 'E depois?' })).toBe('AGUARDE_RESPOSTA');
    m.ok(seg('TESTEMUNHA', 'Na janela.'));
    expect(m.estado.comAPalavra).toBe('DEFESA');
  });

  it('art. 473: a defesa faz no máximo 6 perguntas (regra do protótipo) e a inquirição encerra sozinha', () => {
    const m = iniciar(new Mesa());
    m.ok({ tipo: 'ENCERRAR_FALA', participante: 'JUIZ' });
    for (let i = 0; i < 6; i++) {
      m.ok({ tipo: 'PERGUNTAR', texto: `Pergunta ${i + 1}` });
      m.ok(seg('TESTEMUNHA', 'Resposta.'));
    }
    expect(m.estado.fase).toBe('ACUSACAO');
    expect(m.estado.comAPalavra).toBe('ACUSACAO');
  });

  it('pela ordem não cabe na inquirição feita pela própria defesa', () => {
    const m = iniciar(new Mesa());
    m.ok({ tipo: 'ENCERRAR_FALA', participante: 'JUIZ' });
    m.ok({ tipo: 'PERGUNTAR', texto: 'A senhora viu o rosto?' });
    m.ok(seg('TESTEMUNHA', 'Vi o réu.'));
    const linha = m.ultimo().seq - 1;
    expect(
      m.recusa({ tipo: 'INTERVIR', intervencao: 'PELA_ORDEM', linhaContestadaSeq: linha, transcricao: 'x' }),
    ).toBe('PROPRIA_FALA');
  });
});

describe('debate da acusação: pela ordem e protesto em ata', () => {
  it('pela ordem não vale na própria fala', () => {
    const m = ateAcusacao(new Mesa());
    m.ok(seg('PROMOTOR', 'A testemunha viu o réu às 22h.', DISTORCAO));
    const linha = ultimaLinhaDoPromotor(m);
    m.ok({ tipo: 'ENCERRAR_FALA', participante: 'ACUSACAO' });
    expect(m.estado.fase).toBe('DEFESA');
    expect(
      m.recusa({ tipo: 'INTERVIR', intervencao: 'PELA_ORDEM', linhaContestadaSeq: linha, transcricao: 'x' }),
    ).toBe('PROPRIA_FALA');
  });

  it('pela ordem pausa a fala do promotor e nenhum segmento entra até a decisão', () => {
    const m = ateAcusacao(new Mesa());
    m.ok(seg('PROMOTOR', 'A testemunha viu o réu às 22h.', DISTORCAO));
    m.ok({
      tipo: 'INTERVIR',
      intervencao: 'PELA_ORDEM',
      linhaContestadaSeq: ultimaLinhaDoPromotor(m),
      transcricao: 'Ela viu um homem de camisa escura, depois das 23h.',
    });
    expect(m.ultimo().tipo).toBe('FALA_PAUSADA');
    expect(m.recusa(seg('PROMOTOR', 'Continuando.'))).toBe('FALA_PAUSADA');
    expect(
      m.recusa({ tipo: 'INTERVIR', intervencao: 'PROTESTO_EM_ATA', linhaContestadaSeq: 1, transcricao: 'x' }),
    ).toBe('INTERVENCAO_PENDENTE');
  });

  it('Lei 8.906/94, art. 7º, X (pela ordem): pontua quando a linha tem distorção plantada e o juiz confirma a correção', () => {
    const m = ateAcusacao(new Mesa());
    m.ok(seg('PROMOTOR', 'A testemunha viu o réu às 22h.', DISTORCAO));
    const [pedido] = m.ok({
      tipo: 'INTERVIR',
      intervencao: 'PELA_ORDEM',
      linhaContestadaSeq: ultimaLinhaDoPromotor(m),
      transcricao: 'Ela viu um homem de camisa escura, depois das 23h.',
    });
    if (!pedido) throw new Error('sem pedido');
    expect(classificarIntervencao(m.estado, pedido.seq).tipo).toBe('PELA_ORDEM_EM_DISTORCAO');
    const eventos = m.ok({
      tipo: 'REGISTRAR_DECISAO',
      intervencaoSeq: pedido.seq,
      decisao: 'DEFERIDA',
      fala: 'Pela ordem deferida.',
      correcaoCerta: true,
      motivo: 'corrigiu o fato',
      avaliadoPor: 'JUIZ_IA',
    });
    expect(eventos.map((e) => e.tipo)).toEqual([
      'INTERVENCAO_DECIDIDA',
      'PONTOS_CONCEDIDOS',
      'FALA_RETOMADA',
    ]);
    expect(m.estado.pontos).toBe(10);
  });

  it('pela ordem com correção errada não pontua, mas não tira ponto', () => {
    const m = ateAcusacao(new Mesa());
    m.ok(seg('PROMOTOR', 'A testemunha viu o réu às 22h.', DISTORCAO));
    const [pedido] = m.ok({
      tipo: 'INTERVIR',
      intervencao: 'PELA_ORDEM',
      linhaContestadaSeq: ultimaLinhaDoPromotor(m),
      transcricao: 'Isso é mentira.',
    });
    if (!pedido) throw new Error('sem pedido');
    m.ok({
      tipo: 'REGISTRAR_DECISAO',
      intervencaoSeq: pedido.seq,
      decisao: 'INDEFERIDA',
      fala: 'Indefiro.',
      correcaoCerta: false,
      motivo: 'não apontou o fato',
      avaliadoPor: 'JUIZ_IA',
    });
    expect(m.estado.pontos).toBe(0);
  });

  it('art. 478, II: protesto contra uso do silêncio do réu pontua quando a linha é a armadilha plantada', () => {
    const m = ateAcusacao(new Mesa());
    m.ok(seg('PROMOTOR', 'Na delegacia ele ficou calado.', SILENCIO));
    const [pedido] = m.ok({
      tipo: 'INTERVIR',
      intervencao: 'PROTESTO_EM_ATA',
      linhaContestadaSeq: ultimaLinhaDoPromotor(m),
      transcricao: 'Peço que conste em ata o uso do silêncio do réu.',
    });
    if (!pedido) throw new Error('sem pedido');
    expect(classificarIntervencao(m.estado, pedido.seq).tipo).toBe('PROTESTO_EM_ARMADILHA');
    m.ok({
      tipo: 'REGISTRAR_DECISAO',
      intervencaoSeq: pedido.seq,
      decisao: 'DEFERIDA',
      fala: 'Conste em ata.',
      correcaoCerta: null,
      motivo: 'art. 478, II',
      avaliadoPor: 'CODIGO',
    });
    expect(m.estado.pontos).toBe(10);
  });

  it('art. 478, II: protesto numa linha sem armadilha plantada não pontua', () => {
    const m = ateAcusacao(new Mesa());
    m.ok(seg('PROMOTOR', 'Senhores jurados, boa tarde.'));
    const [pedido] = m.ok({
      tipo: 'INTERVIR',
      intervencao: 'PROTESTO_EM_ATA',
      linhaContestadaSeq: ultimaLinhaDoPromotor(m),
      transcricao: 'Protesto.',
    });
    if (!pedido) throw new Error('sem pedido');
    expect(classificarIntervencao(m.estado, pedido.seq).tipo).toBe('SEM_BASE');
    m.ok({
      tipo: 'REGISTRAR_DECISAO',
      intervencaoSeq: pedido.seq,
      decisao: 'DEFERIDA',
      fala: 'Conste.',
      correcaoCerta: null,
      motivo: '',
      avaliadoPor: 'CODIGO',
    });
    expect(m.estado.pontos).toBe(0);
  });

  it('art. 478, II: pela ordem na linha do silêncio é instrumento errado e não pontua', () => {
    const m = ateAcusacao(new Mesa());
    m.ok(seg('PROMOTOR', 'Na delegacia ele ficou calado.', SILENCIO));
    const [pedido] = m.ok({
      tipo: 'INTERVIR',
      intervencao: 'PELA_ORDEM',
      linhaContestadaSeq: ultimaLinhaDoPromotor(m),
      transcricao: 'O réu tem direito ao silêncio.',
    });
    if (!pedido) throw new Error('sem pedido');
    const c = classificarIntervencao(m.estado, pedido.seq);
    expect(c.tipo).toBe('INSTRUMENTO_ERRADO');
  });

  it('a mesma armadilha só pontua uma vez', () => {
    const m = ateAcusacao(new Mesa());
    m.ok(seg('PROMOTOR', 'Na delegacia ele ficou calado.', SILENCIO));
    const linha = ultimaLinhaDoPromotor(m);
    const [p1] = m.ok({
      tipo: 'INTERVIR',
      intervencao: 'PROTESTO_EM_ATA',
      linhaContestadaSeq: linha,
      transcricao: 'a',
    });
    if (!p1) throw new Error('sem pedido');
    m.ok({
      tipo: 'REGISTRAR_DECISAO',
      intervencaoSeq: p1.seq,
      decisao: 'DEFERIDA',
      fala: 'Conste.',
      correcaoCerta: null,
      motivo: '',
      avaliadoPor: 'CODIGO',
    });
    expect(
      m.recusa({
        tipo: 'INTERVIR',
        intervencao: 'PROTESTO_EM_ATA',
        linhaContestadaSeq: linha,
        transcricao: 'b',
      }),
    ).toBe('LINHA_JA_CONTESTADA');
    expect(m.estado.pontos).toBe(10);
  });

  it('aparte ainda não existe no protótipo', () => {
    const m = ateAcusacao(new Mesa());
    m.ok(seg('PROMOTOR', 'Senhores jurados.'));
    expect(
      m.recusa({
        tipo: 'INTERVIR',
        intervencao: 'APARTE',
        linhaContestadaSeq: ultimaLinhaDoPromotor(m),
        transcricao: 'x',
      }),
    ).toBe('INTERVENCAO_DESLIGADA');
  });

  it('só dá para contestar uma linha da fala atual da acusação', () => {
    const m = ateAcusacao(new Mesa());
    const linhaDaTestemunha =
      m.ata.find((e) => e.tipo === 'SEGMENTO_FALADO' && e.autor === 'TESTEMUNHA')?.seq ?? 0;
    m.ok(seg('PROMOTOR', 'Senhores jurados.'));
    expect(
      m.recusa({
        tipo: 'INTERVIR',
        intervencao: 'PELA_ORDEM',
        linhaContestadaSeq: linhaDaTestemunha,
        transcricao: 'x',
      }),
    ).toBe('LINHA_INVALIDA');
  });
});

describe('prazos', () => {
  it('art. 477: a acusação tem prazo; esgotado, a fala é cortada e o tempo esgotado vai para a ata', () => {
    const m = ateAcusacao(new Mesa());
    const prazo = m.estado.prazoEm ?? 0;
    expect(prazo - m.agora).toBe(5 * 60_000);
    expect(m.recusa({ tipo: 'EXPIRAR_TEMPO', fase: 'ACUSACAO' })).toBe('PRAZO_EM_CURSO');
    m.passar(5 * 60_000);
    expect(m.recusa(seg('PROMOTOR', 'Atrasado.'))).toBe('PRAZO_ESGOTADO');
    const eventos = m.ok({ tipo: 'EXPIRAR_TEMPO', fase: 'ACUSACAO' });
    expect(eventos[0]?.tipo).toBe('TEMPO_ESGOTADO');
    expect(m.estado.fase).toBe('DEFESA');
  });

  it('a pausa da fala por intervenção estende o prazo pelo tempo da intervenção', () => {
    const m = ateAcusacao(new Mesa());
    const prazoOriginal = m.estado.prazoEm ?? 0;
    m.ok(seg('PROMOTOR', 'A testemunha viu o réu às 22h.', DISTORCAO));
    const [pedido] = m.ok({
      tipo: 'INTERVIR',
      intervencao: 'PELA_ORDEM',
      linhaContestadaSeq: ultimaLinhaDoPromotor(m),
      transcricao: 'x',
    });
    if (!pedido) throw new Error('sem pedido');
    m.passar(40_000);
    expect(m.recusa({ tipo: 'EXPIRAR_TEMPO', fase: 'ACUSACAO' })).toBe('FALA_PAUSADA');
    m.ok({
      tipo: 'REGISTRAR_DECISAO',
      intervencaoSeq: pedido.seq,
      decisao: 'INDEFERIDA',
      fala: 'Indefiro.',
      correcaoCerta: false,
      motivo: '',
      avaliadoPor: 'JUIZ_IA',
    });
    expect(m.estado.prazoEm).toBe(prazoOriginal + 40_000);
  });

  it('art. 477: a defesa tem prazo e não fala depois dele', () => {
    const m = ateAcusacao(new Mesa());
    m.ok({ tipo: 'ENCERRAR_FALA', participante: 'ACUSACAO' });
    m.ok({ tipo: 'FALAR', texto: 'Senhores jurados, há dúvida.' });
    m.passar(5 * 60_000);
    expect(m.recusa({ tipo: 'FALAR', texto: 'Mais uma coisa.' })).toBe('PRAZO_ESGOTADO');
    m.ok({ tipo: 'EXPIRAR_TEMPO', fase: 'DEFESA' });
    expect(m.estado.fase).toBe('QUESITOS');
  });
});

describe('quesitos na sessão', () => {
  it('art. 483 e art. 489: os votos registrados viram veredito pela maioria e a sessão encerra', () => {
    const m = ateAcusacao(new Mesa());
    m.ok({ tipo: 'ENCERRAR_FALA', participante: 'ACUSACAO' });
    m.ok({ tipo: 'ENCERRAR_FALA', participante: 'DEFESA' });
    const eventos = m.ok({ tipo: 'REGISTRAR_VOTOS', votos: votos({ autoria: 'NAO' }) });
    expect(eventos.some((e) => e.tipo === 'VEREDITO_PROFERIDO')).toBe(true);
    expect(m.estado.veredito).toBe('ABSOLVIDO');
    expect(m.estado.status).toBe('ENCERRADA');
    expect(m.recusa({ tipo: 'REGISTRAR_VOTOS', votos: votos({}) })).toBe('SESSAO_INATIVA');
  });
});
