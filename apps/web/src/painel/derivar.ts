import type { Autor, EventoInterno, Participante, Quesito } from '@pela-ordem/contracts';
import type { ChamadaDoPainel, ItemDoGabarito, PapelDaIa, TipoDeFalha } from '@pela-ordem/contracts/painel';
import { mmss, NOME_DA_EMOCAO, NOME_DA_FASE, NOME_DO_INSTRUMENTO, simNao } from '../lib/formato.ts';

/** As contas do painel, a partir do retrato que o servidor manda. Nada aqui guarda estado. */

/** Meta de custo médio por partida (EXECUCAO.md, "Metas dos evals"). */
export const META_POR_PARTIDA_USD = 0.2;

export const NOME_DO_PAPEL: Record<PapelDaIa, string> = {
  promotor: 'Promotor',
  testemunha: 'Testemunha',
  juiz: 'Juiz',
  jurados: 'Jurados',
  avaliador: 'Avaliador',
};
export const nomeDoPapel = (papel: string) => NOME_DO_PAPEL[papel as PapelDaIa] ?? papel;

export const NOME_DA_FALHA: Record<TipoDeFalha, string> = {
  limite: 'Limite de pedidos (429)',
  servidor: 'Servidor fora do ar (529)',
  timeout: 'Tempo esgotado',
  recusa: 'O modelo recusou',
  queda_antes: 'Conexão caiu',
  corte: 'Resposta cortada',
  json_invalido: 'JSON inválido',
  linha_quebrada: 'Uma linha quebrada',
  queda_depois: 'Caiu no meio da fala',
};

export const NOME_DO_QUESITO: Record<Quesito, string> = {
  materialidade: 'materialidade',
  autoria: 'autoria',
  absolve: 'absolve',
};

export const NOME_DO_PARTICIPANTE: Record<Participante, string> = {
  JUIZ: 'Juiz',
  ACUSACAO: 'Acusação',
  DEFESA: 'Defesa (você)',
  TESTEMUNHA: 'Testemunha',
};

const NOME_DO_AUTOR: Record<Autor, string> = {
  JUIZ: 'Juiz',
  PROMOTOR: 'Promotor',
  DEFESA: 'Defesa',
  TESTEMUNHA: 'Testemunha',
  REU: 'Réu',
};

/** Quatro casas: uma pergunta à testemunha custa uma fração de centavo. */
export const usd = (v: number, casas = 4) =>
  `US$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })}`;
export const segundos = (ms: number) =>
  `${(ms / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`;
export const milhar = (n: number) => n.toLocaleString('pt-BR');

export type ContaDoPapel = {
  chamadas: number;
  falhas: number;
  custoUsd: number;
  /** Das que deram certo. null = nenhuma ainda. */
  mediaMs: number | null;
  entrada: number;
  saida: number;
  cacheLeitura: number;
};

export function contaDoPapel(chamadas: readonly ChamadaDoPainel[], papel: string): ContaDoPapel {
  const dele = chamadas.filter((c) => c.papel === papel);
  const certas = dele.filter((c) => c.situacao === 'OK');
  const soma = (valor: (c: ChamadaDoPainel) => number, de = dele) => de.reduce((s, c) => s + valor(c), 0);
  return {
    chamadas: dele.length,
    falhas: dele.length - certas.length,
    custoUsd: soma((c) => c.custoUsd),
    mediaMs: certas.length > 0 ? soma((c) => c.latenciaMs, certas) / certas.length : null,
    // O que foi lido ou escrito no cache também é entrada do modelo.
    entrada: soma((c) => c.tokens.entrada + c.tokens.cacheLeitura + c.tokens.cacheEscrita),
    saida: soma((c) => c.tokens.saida),
    cacheLeitura: soma((c) => c.tokens.cacheLeitura),
  };
}

export const custoTotal = (chamadas: readonly ChamadaDoPainel[]) =>
  chamadas.reduce((s, c) => s + c.custoUsd, 0);

export type SituacaoDaArmadilha = 'NAO_DITA' | 'NO_AR' | 'ACERTADA' | 'PERDIDA';

/** O que aconteceu com cada item plantado. NO_AR: já foi dito, e a acusação ainda não acabou. */
export function situacaoDaArmadilha(
  item: Pick<ItemDoGabarito, 'id'>,
  ata: readonly EventoInterno[],
): { situacao: SituacaoDaArmadilha; linha: number | null } {
  const linha =
    ata.find((e) => e.tipo === 'SEGMENTO_FALADO' && e.alegacoes.some((a) => a.armadilhaId === item.id))
      ?.seq ?? null;
  if (ata.some((e) => e.tipo === 'PONTOS_CONCEDIDOS' && e.armadilhaId === item.id))
    return { situacao: 'ACERTADA', linha };
  if (linha === null) return { situacao: 'NAO_DITA', linha };
  const acabou = ata.some((e) => e.tipo === 'FASE_INICIADA' && e.seq > linha);
  return { situacao: acabou ? 'PERDIDA' : 'NO_AR', linha };
}

export type LinhaTecnica = {
  seq: number;
  em: number;
  titulo: string;
  texto?: string;
  /** O que só o painel sabe: motivo da decisão, semente, quem avaliou. */
  detalhe?: string;
  /** Fala de gente, passo do rito ou o que mexe na nota. */
  peso: 'FALA' | 'RITO' | 'NOTA';
  /** Id do item do gabarito que está nesta linha. */
  plantada?: string;
};

export function linhaTecnica(ev: EventoInterno): LinhaTecnica {
  const { seq, em } = ev;
  const rito = (titulo: string, detalhe?: string): LinhaTecnica => ({
    seq,
    em,
    titulo,
    peso: 'RITO',
    ...(detalhe ? { detalhe } : {}),
  });
  switch (ev.tipo) {
    case 'SESSAO_INICIADA':
      return rito('Sessão iniciada', `semente ${ev.semente} · ${ev.ritoVersao} · caso v${ev.casoVersao}`);
    case 'FASE_INICIADA':
      return rito(
        `Fase: ${NOME_DA_FASE[ev.fase]}`,
        ev.prazoEm === null ? undefined : `prazo de ${mmss(ev.prazoEm - em)}`,
      );
    case 'PALAVRA_CONCEDIDA':
      return rito(`Palavra: ${NOME_DO_PARTICIPANTE[ev.participante]}`);
    case 'SEGMENTO_FALADO': {
      const plantada = ev.alegacoes.find((a) => a.armadilhaId)?.armadilhaId;
      const fatos = ev.alegacoes.map((a) => `${a.fatoId}${a.distorcida ? ' distorcido' : ''}`);
      return {
        seq,
        em,
        titulo: `${NOME_DO_AUTOR[ev.autor]} · ${NOME_DA_EMOCAO[ev.emocao]}`,
        texto: ev.texto,
        peso: 'FALA',
        ...(fatos.length > 0 ? { detalhe: `fatos: ${fatos.join(', ')}` } : {}),
        ...(plantada ? { plantada } : {}),
      };
    }
    case 'PERGUNTA_FEITA':
      return { seq, em, titulo: `Defesa · pergunta ${ev.numero}`, texto: ev.texto, peso: 'FALA' };
    case 'FALA_DO_ALUNO':
      return { seq, em, titulo: 'Defesa', texto: ev.texto, peso: 'FALA' };
    case 'INTERVENCAO_PEDIDA':
      return {
        ...rito(
          `${NOME_DO_INSTRUMENTO[ev.intervencao]} contra a linha ${ev.linhaContestadaSeq}`,
          `${mmss(ev.prazoFundamentacaoEm - em)} para explicar`,
        ),
        peso: 'NOTA',
      };
    case 'INTERVENCAO_FUNDAMENTADA':
      return { seq, em, titulo: 'Defesa · explicação', texto: ev.transcricao, peso: 'FALA' };
    case 'FALA_PAUSADA':
      return rito('Fala pausada');
    case 'FALA_RETOMADA':
      return rito('Fala retomada');
    case 'FALA_CONCLUIDA':
      return rito('Fala concluída', `${mmss(ev.encerraEm - em)} para a última contestação`);
    case 'TEMPO_ESGOTADO':
      return rito(`Tempo esgotado: ${NOME_DA_FASE[ev.fase]}`);
    case 'INTERVENCAO_DECIDIDA': {
      const correcao =
        ev.correcaoCerta === null ? '' : ev.correcaoCerta ? 'correção certa · ' : 'correção errada · ';
      return {
        seq,
        em,
        titulo: `Juiz ${ev.decisao === 'DEFERIDA' ? 'deferiu' : 'indeferiu'} · decidido ${ev.avaliadoPor === 'CODIGO' ? 'pelo código' : 'pela IA'}`,
        texto: ev.fala,
        detalhe: `${correcao}${ev.motivo}`,
        peso: 'NOTA',
      };
    }
    case 'PONTOS_CONCEDIDOS':
      return { seq, em, titulo: `+${ev.pontos} pontos`, detalhe: ev.regra, peso: 'NOTA' };
    case 'VOTOS_REGISTRADOS':
      return rito('Os 7 votos chegaram');
    case 'VOTO_ABERTO':
      return rito(`Cédula ${ev.ordem} · ${NOME_DO_QUESITO[ev.quesito]}: ${simNao(ev.voto).toLowerCase()}`);
    case 'VEREDITO_PROFERIDO':
      return {
        seq,
        em,
        titulo: `Veredito: ${ev.veredito === 'ABSOLVIDO' ? 'absolvido' : 'condenado'}`,
        peso: 'NOTA',
      };
    case 'BASTIDORES_LIBERADOS':
      return rito('Bastidores liberados');
  }
}
