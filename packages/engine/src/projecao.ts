import type { EventoInterno, EventoPublico } from '@pela-ordem/contracts';
import type { Estado } from './estado.ts';

/**
 * Decide o que de cada evento pode ir para o navegador. Alegações, votos e custo nunca vão.
 * A avaliação da correção e os pontos só depois do veredito. `null` = o evento não vai.
 */
export function projetarPublico(ev: EventoInterno, estado: Estado): EventoPublico | null {
  const depoisDoVeredito = estado.veredito !== null;
  const base = { seq: ev.seq, em: ev.em };
  switch (ev.tipo) {
    case 'SESSAO_INICIADA':
      return { ...base, tipo: ev.tipo, casoId: ev.casoId, nivel: ev.nivel };
    case 'FASE_INICIADA':
      return { ...base, tipo: ev.tipo, fase: ev.fase, prazoEm: ev.prazoEm };
    case 'PALAVRA_CONCEDIDA':
      return { ...base, tipo: ev.tipo, participante: ev.participante };
    case 'SEGMENTO_FALADO':
      return {
        ...base,
        tipo: ev.tipo,
        autor: ev.autor,
        texto: ev.texto,
        emocao: ev.emocao,
        destacar: ev.destacar,
      };
    case 'PERGUNTA_FEITA':
      return { ...base, tipo: ev.tipo, numero: ev.numero, texto: ev.texto };
    case 'FALA_DO_ALUNO':
      return { ...base, tipo: ev.tipo, texto: ev.texto };
    case 'INTERVENCAO_PEDIDA':
      return {
        ...base,
        tipo: ev.tipo,
        intervencao: ev.intervencao,
        linhaContestadaSeq: ev.linhaContestadaSeq,
        prazoFundamentacaoEm: ev.prazoFundamentacaoEm,
      };
    case 'INTERVENCAO_FUNDAMENTADA':
      return { ...base, tipo: ev.tipo, intervencaoSeq: ev.intervencaoSeq, transcricao: ev.transcricao };
    case 'FALA_PAUSADA':
      return { ...base, tipo: ev.tipo, participante: ev.participante };
    case 'FALA_RETOMADA':
      return { ...base, tipo: ev.tipo, participante: ev.participante, prazoEm: ev.prazoEm };
    case 'FALA_CONCLUIDA':
      return { ...base, tipo: ev.tipo, participante: ev.participante, encerraEm: ev.encerraEm };
    case 'TEMPO_ESGOTADO':
      return { ...base, tipo: ev.tipo, fase: ev.fase };
    case 'INTERVENCAO_DECIDIDA':
      return {
        ...base,
        tipo: ev.tipo,
        intervencaoSeq: ev.intervencaoSeq,
        decisao: ev.decisao,
        fala: ev.fala,
        ...(depoisDoVeredito ? { correcaoCerta: ev.correcaoCerta, motivo: ev.motivo } : {}),
      };
    case 'PONTOS_CONCEDIDOS':
      return depoisDoVeredito
        ? { ...base, tipo: ev.tipo, intervencaoSeq: ev.intervencaoSeq, regra: ev.regra, pontos: ev.pontos }
        : null;
    case 'VOTOS_REGISTRADOS':
      return null;
    case 'VOTO_ABERTO':
      return { ...base, tipo: ev.tipo, quesito: ev.quesito, ordem: ev.ordem, voto: ev.voto };
    case 'VEREDITO_PROFERIDO':
      return { ...base, tipo: ev.tipo, veredito: ev.veredito, quesitos: ev.quesitos };
    case 'BASTIDORES_LIBERADOS':
      return depoisDoVeredito ? { ...base, tipo: ev.tipo, opinioes: ev.opinioes } : null;
  }
}
