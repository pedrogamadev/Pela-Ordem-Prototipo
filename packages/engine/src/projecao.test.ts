import {
  type CasePack,
  CasePackSchema,
  type EventoInterno,
  EventoPublicoSchema,
} from '@pela-ordem/contracts';
import { describe, expect, it } from 'vitest';
import casoBruto from '../../../cases/01-bar-da-esquina/caso.json' with { type: 'json' };
import { type Estado, estadoInicial } from './estado.ts';
import { evolve } from './evolve.ts';
import { projetarPublico } from './projecao.ts';
import { Mesa, seg, ultimaLinhaDoPromotor, votos } from './testes-apoio.ts';

const caso: CasePack = CasePackSchema.parse(casoBruto);

const SEMPRE_PROIBIDAS = [
  'alegacoes',
  'distorcida',
  'armadilhaId',
  'fatoId',
  'fatoIds',
  'votos',
  'metricas',
  'avaliadoPor',
  'custoUsd',
  'tokens',
  'verdade',
  'segredos',
  'roteiro',
  'falaRoteirizada',
];
const ANTES_DO_VEREDITO = ['correcaoCerta', 'motivo', 'opiniao', 'pesouMais', 'regra', 'pontos'];

function chaves(valor: unknown, acc: Set<string> = new Set()): Set<string> {
  if (Array.isArray(valor)) for (const v of valor) chaves(v, acc);
  else if (valor && typeof valor === 'object') {
    for (const [k, v] of Object.entries(valor)) {
      acc.add(k);
      chaves(v, acc);
    }
  }
  return acc;
}

/** Joga o caso 01 nos dois níveis com todos os tipos de intervenção e decisão possíveis. */
function todasAsAtas(): EventoInterno[][] {
  const atas: EventoInterno[][] = [];
  for (const nivel of caso.ficha.niveis) {
    const m = new Mesa();
    m.ok({
      tipo: 'INICIAR_SESSAO',
      casoId: caso.ficha.id,
      casoVersao: 1,
      casoHash: 'h',
      nivel,
      semente: 5,
      ritoVersao: 'juri-prototipo@1',
    });
    for (const frase of caso.abertura) m.ok(seg('JUIZ', frase));
    m.ok({ tipo: 'ENCERRAR_FALA', participante: 'JUIZ' });
    m.ok({
      tipo: 'PERGUNTAR',
      texto: 'A senhora usa óculos?',
      metricas: { origem: 'VOZ', duracaoMs: 2000, palavras: 4, editadoDepois: false },
    });
    m.ok(seg('TESTEMUNHA', 'Só para ler.'));
    m.ok({ tipo: 'ENCERRAR_FALA', participante: 'DEFESA' });
    const itens = caso.roteiro.filter((r) => r.niveis.includes(nivel) && r.fase === 'ACUSACAO');
    for (const [i, item] of itens.entries()) {
      m.ok(seg('PROMOTOR', 'Senhores jurados.'));
      m.ok(
        seg(
          'PROMOTOR',
          item.falaRoteirizada,
          item.fatoIds.map((fatoId) => ({
            fatoId,
            distorcida: item.tipo === 'DISTORCAO',
            armadilhaId: item.id,
          })),
        ),
      );
      const pedido = m.intervir({
        intervencao: item.instrumentoCorreto,
        linhaContestadaSeq: ultimaLinhaDoPromotor(m),
        transcricao: item.reacaoEsperada,
        metricas: { origem: 'VOZ', duracaoMs: 9000, palavras: 20, editadoDepois: false },
      });
      m.ok({
        tipo: 'REGISTRAR_DECISAO',
        intervencaoSeq: pedido.seq,
        decisao: i % 2 === 0 ? 'DEFERIDA' : 'INDEFERIDA',
        fala: 'Decisão.',
        correcaoCerta: i % 2 === 0,
        motivo: 'motivo interno',
        avaliadoPor: 'JUIZ_IA',
      });
    }
    m.ok({ tipo: 'CONCLUIR_FALA', participante: 'ACUSACAO' });
    m.passar(10 * 60_000);
    m.ok({ tipo: 'EXPIRAR_TEMPO', fase: 'ACUSACAO' });
    m.ok({
      tipo: 'FALAR',
      texto: 'Há dúvida razoável.',
      metricas: { origem: 'TEXTO', duracaoMs: 0, palavras: 3, editadoDepois: true },
    });
    m.ok({ tipo: 'ENCERRAR_FALA', participante: 'DEFESA' });
    m.ok({
      tipo: 'REGISTRAR_VOTOS',
      votos: votos({ opiniao: 'pesou a dúvida', pesouMais: [5] }, { J2: { autoria: 'NAO' } }),
    });
    atas.push(m.ata);
  }
  return atas;
}

describe('projeção pública', () => {
  const atas = todasAsAtas();

  it('o jogo do caso 01 gera todos os tipos de evento', () => {
    const tipos = new Set(atas.flat().map((e) => e.tipo));
    expect([...tipos].sort()).toEqual(
      [
        'SESSAO_INICIADA',
        'FASE_INICIADA',
        'PALAVRA_CONCEDIDA',
        'SEGMENTO_FALADO',
        'PERGUNTA_FEITA',
        'FALA_DO_ALUNO',
        'INTERVENCAO_PEDIDA',
        'INTERVENCAO_FUNDAMENTADA',
        'FALA_PAUSADA',
        'FALA_RETOMADA',
        'FALA_CONCLUIDA',
        'TEMPO_ESGOTADO',
        'INTERVENCAO_DECIDIDA',
        'PONTOS_CONCEDIDOS',
        'VOTOS_REGISTRADOS',
        'VOTO_ABERTO',
        'VEREDITO_PROFERIDO',
        'BASTIDORES_LIBERADOS',
      ].sort(),
    );
  });

  it('nenhuma projeção pública tem chave proibida, durante o jogo', () => {
    for (const ata of atas) {
      let estado: Estado = estadoInicial();
      for (const ev of ata) {
        estado = evolve(estado, ev);
        if (estado.veredito) break;
        const pub = projetarPublico(ev, estado);
        if (!pub) continue;
        EventoPublicoSchema.parse(pub);
        const encontradas = [...chaves(pub)].filter((k) =>
          [...SEMPRE_PROIBIDAS, ...ANTES_DO_VEREDITO].includes(k),
        );
        expect(encontradas, `${ev.tipo} vazou ${encontradas.join(', ')}`).toEqual([]);
      }
    }
  });

  it('depois do veredito, replay mostra pontos e bastidores, mas nunca alegações, votos ou custo', () => {
    for (const ata of atas) {
      const final = ata.reduce(evolve, estadoInicial());
      const publicos = ata.map((ev) => projetarPublico(ev, final)).filter((p) => p !== null);
      for (const pub of publicos) {
        const encontradas = [...chaves(pub)].filter((k) => SEMPRE_PROIBIDAS.includes(k));
        expect(encontradas, `${pub.tipo} vazou ${encontradas.join(', ')}`).toEqual([]);
      }
      expect(publicos.some((p) => p.tipo === 'BASTIDORES_LIBERADOS')).toBe(true);
      expect(ata.some((e) => e.tipo === 'VOTOS_REGISTRADOS')).toBe(true);
      expect(publicos.some((p) => (p.tipo as string) === 'VOTOS_REGISTRADOS')).toBe(false);
    }
  });

  it('intervenção em dois passos: o prazo vai para a tela, e as métricas da fala não', () => {
    const [ata] = atas;
    const publicoDe = (tipo: EventoInterno['tipo']) => {
      const ev = ata?.find((e) => e.tipo === tipo);
      if (!ev) throw new Error(`sem ${tipo}`);
      return projetarPublico(ev, estadoInicial());
    };
    expect(Object.keys(publicoDe('INTERVENCAO_PEDIDA') ?? {}).sort()).toEqual(
      ['seq', 'em', 'tipo', 'intervencao', 'linhaContestadaSeq', 'prazoFundamentacaoEm'].sort(),
    );
    const fundamentada = ata?.find((e) => e.tipo === 'INTERVENCAO_FUNDAMENTADA');
    expect(fundamentada).toHaveProperty('metricas');
    expect(Object.keys(publicoDe('INTERVENCAO_FUNDAMENTADA') ?? {}).sort()).toEqual(
      ['seq', 'em', 'tipo', 'intervencaoSeq', 'transcricao'].sort(),
    );
  });

  it('o texto da frase plantada vai para a ata, mas sem dizer que ela é plantada', () => {
    const [ata] = atas;
    const linha = ata?.find((e) => e.tipo === 'SEGMENTO_FALADO' && e.alegacoes.length > 0);
    if (!linha) throw new Error('sem linha plantada');
    const pub = projetarPublico(linha, estadoInicial());
    expect(pub).not.toHaveProperty('alegacoes');
  });
});
