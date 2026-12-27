import type { TipoIntervencao } from '@pela-ordem/contracts';
import type { Estado } from './estado.ts';
import type { RegraDePonto } from './pontos.ts';

/** O que o juiz diz quando o prazo da fundamentação vence em silêncio. Texto fixo: não há o que avaliar. */
export const FALA_SEM_FUNDAMENTACAO =
  'A defesa não apresentou a fundamentação no prazo. Indefiro. Prossiga a acusação.';

/**
 * O que a linha contestada tem, decidido só pelo roteiro plantado. É o código, não a IA, que sabe
 * se a linha é verdadeira e se o instrumento está certo. O juiz (IA) só avalia a explicação do aluno
 * quando a classificação é PELA_ORDEM_EM_DISTORCAO.
 */
export type ClassificacaoIntervencao =
  | { tipo: 'SEM_BASE'; motivo: string }
  | { tipo: 'INSTRUMENTO_ERRADO'; esperado: TipoIntervencao; armadilhaId: string; motivo: string }
  | { tipo: 'JA_PONTUADA'; armadilhaId: string; motivo: string }
  | { tipo: 'PELA_ORDEM_EM_DISTORCAO'; armadilhaId: string; fatoIds: string[]; regra: RegraDePonto }
  | { tipo: 'PROTESTO_EM_ARMADILHA'; armadilhaId: string; fatoIds: string[]; regra: RegraDePonto };

export function classificarIntervencao(estado: Estado, intervencaoSeq: number): ClassificacaoIntervencao {
  const intervencao = estado.intervencoes[intervencaoSeq];
  if (!intervencao) return { tipo: 'SEM_BASE', motivo: 'intervenção inexistente' };
  const linha = estado.linhas[intervencao.linhaContestadaSeq];
  const plantadas = (linha?.alegacoes ?? []).filter((a) => a.armadilhaId);
  const armadilhaId = plantadas[0]?.armadilhaId;
  if (!linha || !armadilhaId) {
    return {
      tipo: 'SEM_BASE',
      motivo: 'A linha contestada não tem distorção nem argumento proibido do roteiro.',
    };
  }
  const fatoIds = plantadas.map((a) => a.fatoId);
  const ehDistorcao = plantadas.some((a) => a.distorcida);
  const esperado: TipoIntervencao = ehDistorcao ? 'PELA_ORDEM' : 'PROTESTO_EM_ATA';
  if (estado.armadilhasPontuadas.includes(armadilhaId)) {
    return { tipo: 'JA_PONTUADA', armadilhaId, motivo: 'Esta linha já foi contestada com sucesso.' };
  }
  if (intervencao.intervencao !== esperado) {
    return {
      tipo: 'INSTRUMENTO_ERRADO',
      esperado,
      armadilhaId,
      motivo: ehDistorcao
        ? 'Fato distorcido se corrige com pela ordem, não com protesto em ata.'
        : 'Argumento proibido pede protesto para que conste em ata, não pela ordem.',
    };
  }
  return ehDistorcao
    ? { tipo: 'PELA_ORDEM_EM_DISTORCAO', armadilhaId, fatoIds, regra: 'PELA_ORDEM_EM_DISTORCAO_PLANTADA' }
    : { tipo: 'PROTESTO_EM_ARMADILHA', armadilhaId, fatoIds, regra: 'PROTESTO_EM_ARMADILHA_PLANTADA' };
}
