import type { Comando, Nivel } from '@pela-ordem/contracts';
import { describe, expect, it } from 'vitest';
import { classificarIntervencao, FALA_SEM_FUNDAMENTACAO } from './intervencao.ts';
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
      m.recusa({ tipo: 'PEDIR_INTERVENCAO', intervencao: 'PELA_ORDEM', linhaContestadaSeq: linha }),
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
      m.recusa({ tipo: 'PEDIR_INTERVENCAO', intervencao: 'PELA_ORDEM', linhaContestadaSeq: linha }),
    ).toBe('PROPRIA_FALA');
  });

  it('pela ordem pausa a fala do promotor e nenhum segmento entra até a decisão', () => {
    const m = ateAcusacao(new Mesa());
    m.ok(seg('PROMOTOR', 'A testemunha viu o réu às 22h.', DISTORCAO));
    const [pedido] = m.ok({
      tipo: 'PEDIR_INTERVENCAO',
      intervencao: 'PELA_ORDEM',
      linhaContestadaSeq: ultimaLinhaDoPromotor(m),
    });
    if (!pedido) throw new Error('sem pedido');
    const ninguemPassa = () => {
      expect(m.recusa(seg('PROMOTOR', 'Continuando.'))).toBe('FALA_PAUSADA');
      expect(m.recusa({ tipo: 'ENCERRAR_FALA', participante: 'ACUSACAO' })).toBe('FALA_PAUSADA');
      expect(
        m.recusa({ tipo: 'PEDIR_INTERVENCAO', intervencao: 'PROTESTO_EM_ATA', linhaContestadaSeq: 1 }),
      ).toBe('INTERVENCAO_PENDENTE');
    };
    expect(m.ultimo().tipo).toBe('FALA_PAUSADA');
    ninguemPassa();
    m.ok({
      tipo: 'FUNDAMENTAR_INTERVENCAO',
      intervencaoSeq: pedido.seq,
      transcricao: 'Ela viu um homem de camisa escura, depois das 23h.',
    });
    ninguemPassa();
  });

  it('Lei 8.906/94, art. 7º, X (pela ordem): pontua quando a linha tem distorção plantada e o juiz confirma a correção', () => {
    const m = ateAcusacao(new Mesa());
    m.ok(seg('PROMOTOR', 'A testemunha viu o réu às 22h.', DISTORCAO));
    const pedido = m.intervir({
      intervencao: 'PELA_ORDEM',
      linhaContestadaSeq: ultimaLinhaDoPromotor(m),
      transcricao: 'Ela viu um homem de camisa escura, depois das 23h.',
    });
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
    const pedido = m.intervir({
      intervencao: 'PELA_ORDEM',
      linhaContestadaSeq: ultimaLinhaDoPromotor(m),
      transcricao: 'Isso é mentira.',
    });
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
    const pedido = m.intervir({
      intervencao: 'PROTESTO_EM_ATA',
      linhaContestadaSeq: ultimaLinhaDoPromotor(m),
      transcricao: 'Peço que conste em ata o uso do silêncio do réu.',
    });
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
    const pedido = m.intervir({
      intervencao: 'PROTESTO_EM_ATA',
      linhaContestadaSeq: ultimaLinhaDoPromotor(m),
      transcricao: 'Protesto.',
    });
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
    const pedido = m.intervir({
      intervencao: 'PELA_ORDEM',
      linhaContestadaSeq: ultimaLinhaDoPromotor(m),
      transcricao: 'O réu tem direito ao silêncio.',
    });
    const c = classificarIntervencao(m.estado, pedido.seq);
    expect(c.tipo).toBe('INSTRUMENTO_ERRADO');
  });

  it('a mesma armadilha só pontua uma vez', () => {
    const m = ateAcusacao(new Mesa());
    m.ok(seg('PROMOTOR', 'Na delegacia ele ficou calado.', SILENCIO));
    const linha = ultimaLinhaDoPromotor(m);
    const p1 = m.intervir({
      intervencao: 'PROTESTO_EM_ATA',
      linhaContestadaSeq: linha,
      transcricao: 'a',
    });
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
        tipo: 'PEDIR_INTERVENCAO',
        intervencao: 'PROTESTO_EM_ATA',
        linhaContestadaSeq: linha,
      }),
    ).toBe('LINHA_JA_CONTESTADA');
    expect(m.estado.pontos).toBe(10);
  });

  it('aparte ainda não existe no protótipo', () => {
    const m = ateAcusacao(new Mesa());
    m.ok(seg('PROMOTOR', 'Senhores jurados.'));
    expect(
      m.recusa({
        tipo: 'PEDIR_INTERVENCAO',
        intervencao: 'APARTE',
        linhaContestadaSeq: ultimaLinhaDoPromotor(m),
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
        tipo: 'PEDIR_INTERVENCAO',
        intervencao: 'PELA_ORDEM',
        linhaContestadaSeq: linhaDaTestemunha,
      }),
    ).toBe('LINHA_INVALIDA');
  });
});

describe('intervenção em dois passos', () => {
  function pedir(m: Mesa, linhaContestadaSeq = ultimaLinhaDoPromotor(m)): number {
    const [pedido] = m.ok({ tipo: 'PEDIR_INTERVENCAO', intervencao: 'PROTESTO_EM_ATA', linhaContestadaSeq });
    if (!pedido) throw new Error('sem pedido');
    return pedido.seq;
  }
  const fundamentar = (intervencaoSeq: number): Comando => ({
    tipo: 'FUNDAMENTAR_INTERVENCAO',
    intervencaoSeq,
    transcricao: 'Conste em ata o uso do silêncio.',
  });
  const decidir = (intervencaoSeq: number): Comando => ({
    tipo: 'REGISTRAR_DECISAO',
    intervencaoSeq,
    decisao: 'DEFERIDA',
    fala: 'Conste em ata.',
    correcaoCerta: null,
    motivo: '',
    avaliadoPor: 'CODIGO',
  });
  const noSilencio = (nivel: Nivel = 'MEDIO') => {
    const m = ateAcusacao(new Mesa(), nivel);
    m.ok(seg('PROMOTOR', 'Na delegacia ele ficou calado.', SILENCIO));
    return m;
  };

  it.each([
    ['FACIL', 60],
    ['MEDIO', 45],
    ['DIFICIL', 30],
  ] as const)(
    'no nível %s a defesa tem %i s para fundamentar, e o prazo vai no evento do pedido',
    (nivel, segundos) => {
      const m = noSilencio(nivel);
      const seq = pedir(m);
      const pedido = m.ata.find((e) => e.seq === seq);
      expect(pedido).toEqual({
        tipo: 'INTERVENCAO_PEDIDA',
        seq,
        em: m.agora,
        intervencao: 'PROTESTO_EM_ATA',
        linhaContestadaSeq: seq - 1,
        prazoFundamentacaoEm: m.agora + segundos * 1_000,
      });
      m.passar(segundos * 1_000 - 1);
      expect(m.recusa({ tipo: 'EXPIRAR_FUNDAMENTACAO', intervencaoSeq: seq })).toBe('PRAZO_EM_CURSO');
      m.passar(1);
      expect(m.recusa(fundamentar(seq))).toBe('PRAZO_DA_FUNDAMENTACAO_ESGOTADO');
    },
  );

  it('só fundamenta a intervenção pendente, e uma vez só', () => {
    const m = noSilencio();
    expect(m.recusa(fundamentar(99))).toBe('SEM_INTERVENCAO_PENDENTE');
    const seq = pedir(m);
    expect(m.recusa(fundamentar(seq + 1))).toBe('SEM_INTERVENCAO_PENDENTE');
    expect(m.ok(fundamentar(seq)).map((e) => e.tipo)).toEqual(['INTERVENCAO_FUNDAMENTADA']);
    expect(m.recusa(fundamentar(seq))).toBe('JA_FUNDAMENTADA');
    m.ok(decidir(seq));
    expect(m.recusa(fundamentar(seq))).toBe('SEM_INTERVENCAO_PENDENTE');
  });

  it('o juiz só decide depois da fundamentação', () => {
    const m = noSilencio();
    const seq = pedir(m);
    expect(m.recusa(decidir(seq))).toBe('AGUARDE_FUNDAMENTACAO');
    m.ok(fundamentar(seq));
    m.ok(decidir(seq));
    expect(m.estado.pontos).toBe(10);
  });

  it('o juiz também decide depois do prazo, mas deferir sem fundamentação não dá ponto', () => {
    const m = noSilencio();
    const seq = pedir(m);
    m.passar(45_000);
    m.ok(decidir(seq));
    expect(m.estado.pausa).toBeNull();
    expect(m.estado.pontos).toBe(0);
  });

  it('com a defesa fundamentada, o prazo não vence mais: falta só a decisão', () => {
    const m = noSilencio();
    const seq = pedir(m);
    m.ok(fundamentar(seq));
    m.passar(10 * 60_000);
    expect(m.recusa({ tipo: 'EXPIRAR_FUNDAMENTACAO', intervencaoSeq: seq })).toBe('JA_FUNDAMENTADA');
    m.ok(decidir(seq));
    expect(m.estado.pontos).toBe(10);
  });

  it('prazo vencido em silêncio: indeferida pelo código, fala retomada, sem tirar ponto e sem comer o tempo da acusação', () => {
    const m = noSilencio();
    const linha = ultimaLinhaDoPromotor(m);
    const prazoDaAcusacao = m.estado.prazoEm ?? 0;
    const seq = pedir(m);
    m.passar(45_000);
    const eventos = m.ok({ tipo: 'EXPIRAR_FUNDAMENTACAO', intervencaoSeq: seq });
    expect(eventos.map((e) => e.tipo)).toEqual(['INTERVENCAO_DECIDIDA', 'FALA_RETOMADA']);
    expect(eventos[0]).toMatchObject({
      decisao: 'INDEFERIDA',
      fala: FALA_SEM_FUNDAMENTACAO,
      correcaoCerta: null,
      avaliadoPor: 'CODIGO',
    });
    expect(m.estado.pontos).toBe(0);
    expect(m.estado.prazoEm).toBe(prazoDaAcusacao + 45_000);
    expect(m.estado.comAPalavra).toBe('ACUSACAO');
    expect(m.recusa(fundamentar(seq))).toBe('PRAZO_DA_FUNDAMENTACAO_ESGOTADO');
    m.ok(seg('PROMOTOR', 'Continuando.'));
    // A linha conta como contestada com aquele instrumento, e só com aquele.
    expect(
      m.recusa({ tipo: 'PEDIR_INTERVENCAO', intervencao: 'PROTESTO_EM_ATA', linhaContestadaSeq: linha }),
    ).toBe('LINHA_JA_CONTESTADA');
    m.ok({ tipo: 'PEDIR_INTERVENCAO', intervencao: 'PELA_ORDEM', linhaContestadaSeq: linha });
  });
});

describe('depois da última linha da acusação', () => {
  const contestar = (m: Mesa) =>
    m.intervir({
      intervencao: 'PELA_ORDEM',
      linhaContestadaSeq: ultimaLinhaDoPromotor(m),
      transcricao: 'Ela não viu o réu.',
    }).seq;
  const indeferir = (intervencaoSeq: number): Comando => ({
    tipo: 'REGISTRAR_DECISAO',
    intervencaoSeq,
    decisao: 'INDEFERIDA',
    fala: 'Indefiro.',
    correcaoCerta: false,
    motivo: '',
    avaliadoPor: 'JUIZ_IA',
  });
  const concluir: Comando = { tipo: 'CONCLUIR_FALA', participante: 'ACUSACAO' };
  const naUltimaLinha = () => {
    const m = ateAcusacao(new Mesa());
    m.ok(seg('PROMOTOR', 'Ela viu o réu às 22h.', DISTORCAO));
    return m;
  };

  it('a fala concluída abre 10 s para a última contestação, e a palavra continua com a acusação', () => {
    const m = naUltimaLinha();
    const eventos = m.ok(concluir);
    expect(eventos).toMatchObject([
      { tipo: 'FALA_CONCLUIDA', participante: 'ACUSACAO', encerraEm: m.agora + 10_000 },
    ]);
    expect(m.estado).toMatchObject({
      fase: 'ACUSACAO',
      comAPalavra: 'ACUSACAO',
      encerraEm: m.agora + 10_000,
    });
    expect(m.recusa(concluir)).toBe('FALA_JA_CONCLUIDA');
    expect(m.recusa(seg('PROMOTOR', 'E digo mais.'))).toBe('FALA_JA_CONCLUIDA');
    expect(m.recusa({ tipo: 'CONCLUIR_FALA', participante: 'DEFESA' })).toBe('SEM_PALAVRA');
  });

  it('contestar nessa janela vale, e a decisão reabre a contagem inteira', () => {
    const m = naUltimaLinha();
    m.ok(concluir);
    m.passar(9_000);
    const pedido = contestar(m);
    expect(m.recusa({ tipo: 'ENCERRAR_FALA', participante: 'ACUSACAO' })).toBe('FALA_PAUSADA');
    m.passar(20_000);
    const eventos = m.ok(indeferir(pedido));
    expect(eventos.map((e) => e.tipo)).toEqual(['INTERVENCAO_DECIDIDA', 'FALA_RETOMADA', 'FALA_CONCLUIDA']);
    expect(m.estado.encerraEm).toBe(m.agora + 10_000);
  });

  it('explicação que vence nessa janela também reabre a contagem', () => {
    const m = naUltimaLinha();
    m.ok(concluir);
    const [pedido] = m.ok({
      tipo: 'PEDIR_INTERVENCAO',
      intervencao: 'PELA_ORDEM',
      linhaContestadaSeq: ultimaLinhaDoPromotor(m),
    });
    m.passar(45_000);
    m.ok({ tipo: 'EXPIRAR_FUNDAMENTACAO', intervencaoSeq: pedido?.seq ?? 0 });
    expect(m.estado.encerraEm).toBe(m.agora + 10_000);
  });

  it('decisão no meio da fala não abre contagem: o promotor ainda vai continuar', () => {
    const m = naUltimaLinha();
    m.ok(indeferir(contestar(m)));
    expect(m.estado.encerraEm).toBeNull();
    m.ok(seg('PROMOTOR', 'Continuando.'));
  });

  it('art. 477: o prazo da fase limita a janela, na abertura e na reabertura', () => {
    const m = naUltimaLinha();
    const prazo = m.estado.prazoEm ?? 0;
    m.passar(prazo - m.agora - 4_000);
    m.ok(concluir);
    expect(m.estado.encerraEm).toBe(prazo);
    m.passar(1_000);
    const pedido = contestar(m);
    m.passar(30_000);
    m.ok(indeferir(pedido));
    // A pausa não come o prazo: sobram os mesmos 3 s, e a janela não passa deles.
    expect(m.estado.prazoEm).toBe(prazo + 30_000);
    expect(m.estado.encerraEm).toBe(m.agora + 3_000);
    m.passar(3_000);
    expect(
      m.recusa({
        tipo: 'PEDIR_INTERVENCAO',
        intervencao: 'PROTESTO_EM_ATA',
        linhaContestadaSeq: ultimaLinhaDoPromotor(m),
      }),
    ).toBe('PRAZO_ESGOTADO');
    m.ok({ tipo: 'EXPIRAR_TEMPO', fase: 'ACUSACAO' });
    expect(m.estado).toMatchObject({ fase: 'DEFESA', encerraEm: null });
  });

  it('art. 477: prazo já vencido não abre janela', () => {
    const m = naUltimaLinha();
    m.passar(5 * 60_000);
    expect(m.recusa(concluir)).toBe('PRAZO_ESGOTADO');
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
    const pedido = m.intervir({
      intervencao: 'PELA_ORDEM',
      linhaContestadaSeq: ultimaLinhaDoPromotor(m),
      transcricao: 'x',
    });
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
