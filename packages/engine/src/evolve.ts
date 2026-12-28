import type { EventoInterno, EventoPublico } from '@pela-ordem/contracts';
import type { Estado } from './estado.ts';

/**
 * Aplica um evento ao estado. Roda igual na API, no navegador e no replay. O navegador só recebe eventos
 * públicos: o que eles não trazem (alegações, semente, votos) fica vazio, e o que a tela mostra sai igual.
 */
export function evolve(estado: Estado, ev: EventoInterno | EventoPublico): Estado {
  const e: Estado = { ...estado, ultimoSeq: Math.max(estado.ultimoSeq, ev.seq) };
  switch (ev.tipo) {
    case 'SESSAO_INICIADA':
      return {
        ...e,
        status: 'EM_ANDAMENTO',
        sessao: {
          casoId: ev.casoId,
          nivel: ev.nivel,
          ...('casoHash' in ev
            ? {
                casoVersao: ev.casoVersao,
                casoHash: ev.casoHash,
                semente: ev.semente,
                ritoVersao: ev.ritoVersao,
              }
            : {}),
        },
      };
    case 'FASE_INICIADA':
      return {
        ...e,
        fase: ev.fase,
        prazoEm: ev.prazoEm,
        comAPalavra: null,
        pausa: null,
        encerraEm: null,
        fasesOcorridas: [...e.fasesOcorridas, ev.fase],
        status: ev.fase === 'ENCERRADA' ? 'ENCERRADA' : e.status,
      };
    case 'PALAVRA_CONCEDIDA':
      return { ...e, comAPalavra: ev.participante };
    case 'SEGMENTO_FALADO':
      return {
        ...e,
        linhas: {
          ...e.linhas,
          [ev.seq]: {
            seq: ev.seq,
            autor: ev.autor,
            fase: e.fase ?? 'ABERTURA',
            alegacoes: 'alegacoes' in ev ? ev.alegacoes : [],
          },
        },
      };
    case 'PERGUNTA_FEITA':
      return { ...e, perguntas: ev.numero };
    case 'FALA_DO_ALUNO':
      return e;
    case 'INTERVENCAO_PEDIDA':
      return {
        ...e,
        intervencoes: {
          ...e.intervencoes,
          [ev.seq]: {
            seq: ev.seq,
            intervencao: ev.intervencao,
            linhaContestadaSeq: ev.linhaContestadaSeq,
            prazoFundamentacaoEm: ev.prazoFundamentacaoEm,
            fundamentada: false,
            decidida: false,
          },
        },
      };
    case 'INTERVENCAO_FUNDAMENTADA': {
      const anterior = e.intervencoes[ev.intervencaoSeq];
      if (!anterior) return e;
      return {
        ...e,
        intervencoes: { ...e.intervencoes, [ev.intervencaoSeq]: { ...anterior, fundamentada: true } },
      };
    }
    case 'FALA_PAUSADA': {
      const pendente = Object.values(e.intervencoes).find((i) => !i.decidida);
      return { ...e, pausa: { desde: ev.em, intervencaoSeq: pendente?.seq ?? 0 } };
    }
    case 'FALA_RETOMADA':
      return { ...e, pausa: null, prazoEm: ev.prazoEm, comAPalavra: ev.participante };
    case 'FALA_CONCLUIDA':
      return { ...e, encerraEm: ev.encerraEm };
    case 'TEMPO_ESGOTADO':
      return e;
    case 'INTERVENCAO_DECIDIDA': {
      const anterior = e.intervencoes[ev.intervencaoSeq];
      if (!anterior) return e;
      return {
        ...e,
        intervencoes: { ...e.intervencoes, [ev.intervencaoSeq]: { ...anterior, decidida: true } },
      };
    }
    case 'PONTOS_CONCEDIDOS':
      return {
        ...e,
        pontos: e.pontos + ev.pontos,
        armadilhasPontuadas:
          'armadilhaId' in ev ? [...e.armadilhasPontuadas, ev.armadilhaId] : e.armadilhasPontuadas,
      };
    case 'VOTOS_REGISTRADOS':
      return { ...e, votos: ev.votos };
    case 'VOTO_ABERTO':
      return e;
    case 'VEREDITO_PROFERIDO':
      return { ...e, veredito: ev.veredito };
    case 'BASTIDORES_LIBERADOS':
      return e;
  }
}

export function reconstruir(eventos: readonly (EventoInterno | EventoPublico)[], inicial: Estado): Estado {
  return eventos.reduce(evolve, inicial);
}
