import type { Autor, EventoInterno, FaseId } from '@pela-ordem/contracts';
import { type Estado, estadoInicial, evolve, projetarPublico } from '@pela-ordem/engine';

/** O lado, e não o cargo: a mesma ata serve a todos os casos, e nenhum agente supõe o gênero de ninguém. */
const AUTOR: Record<Autor, string> = {
  JUIZ: 'Presidência',
  PROMOTOR: 'Acusação',
  DEFESA: 'Defesa',
  TESTEMUNHA: 'Testemunha',
  REU: 'Réu',
};

const FASE: Partial<Record<FaseId, string>> = {
  ABERTURA: 'Abertura da sessão',
  INQUIRICAO: 'Inquirição da testemunha',
  ACUSACAO: 'Debate da acusação',
  DEFESA: 'Debate da defesa',
  QUESITOS: 'Votação dos quesitos',
};

const INTERVENCAO = {
  PELA_ORDEM: 'pela ordem',
  PROTESTO_EM_ATA: 'protesto em ata',
  APARTE: 'aparte',
  INDEFERIMENTO: 'indeferimento',
};

/**
 * A ata pública como texto para os agentes: passa pela mesma projeção do navegador,
 * então nenhuma alegação, voto ou avaliação da correção chega ao prompt.
 */
export function ataPublicaComoTexto(
  eventos: readonly EventoInterno[],
  opcoes: { comMetricas?: boolean } = {},
): string {
  let estado: Estado = estadoInicial();
  const linhas: string[] = [];
  for (const ev of eventos) {
    estado = evolve(estado, ev);
    const p = projetarPublico(ev, estado);
    if (!p) continue;
    switch (p.tipo) {
      case 'FASE_INICIADA':
        if (FASE[p.fase]) linhas.push(`— ${FASE[p.fase]} —`);
        break;
      case 'SEGMENTO_FALADO':
        linhas.push(`[${p.seq}] ${AUTOR[p.autor]}: ${p.texto}`);
        break;
      case 'PERGUNTA_FEITA':
        linhas.push(`[${p.seq}] Defesa (pergunta ${p.numero}): ${p.texto}`);
        break;
      case 'FALA_DO_ALUNO': {
        const m =
          opcoes.comMetricas && ev.tipo === 'FALA_DO_ALUNO' && ev.metricas
            ? ` (origem da fala: ${ev.metricas.origem})`
            : '';
        linhas.push(`[${p.seq}] Defesa${m}: ${p.texto}`);
        break;
      }
      case 'INTERVENCAO_PEDIDA':
        linhas.push(
          `[${p.seq}] Defesa (pede a palavra: ${INTERVENCAO[p.intervencao]} sobre a linha ${p.linhaContestadaSeq})`,
        );
        break;
      case 'INTERVENCAO_FUNDAMENTADA': {
        const pedido = estado.intervencoes[p.intervencaoSeq];
        const sobre = pedido
          ? `${INTERVENCAO[pedido.intervencao]} sobre a linha ${pedido.linhaContestadaSeq}`
          : 'intervenção';
        linhas.push(`[${p.seq}] Defesa (${sobre}, pedido ${p.intervencaoSeq}): ${p.transcricao}`);
        break;
      }
      case 'INTERVENCAO_DECIDIDA':
        linhas.push(
          `[${p.seq}] ${AUTOR.JUIZ} (${p.decisao === 'DEFERIDA' ? 'deferida' : 'indeferida'}): ${p.fala}`,
        );
        break;
      case 'TEMPO_ESGOTADO':
        linhas.push(`[${p.seq}] (tempo esgotado: ${FASE[p.fase] ?? p.fase})`);
        break;
      default:
        break;
    }
  }
  return linhas.join('\n');
}
