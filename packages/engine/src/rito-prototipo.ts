import type { FaseId, TipoIntervencao } from '@pela-ordem/contracts';
import { RITO_JURI, type Rito } from './rito-juri.ts';

export function desligarFases(
  rito: Rito,
  fases: readonly FaseId[],
  opcoes: { versao: string; intervencoesDesligadas?: readonly TipoIntervencao[] },
): Rito {
  return {
    ...rito,
    versao: opcoes.versao,
    intervencoesDesligadas: opcoes.intervencoesDesligadas ?? rito.intervencoesDesligadas,
    fases: rito.fases.map((f) => (fases.includes(f.id) ? { ...f, ligada: false } : f)),
  };
}

/** Rito da fase 1: interrogatório, réplica e tréplica desligados. Aparte e indeferimento ficam para depois. */
export const RITO_PROTOTIPO = desligarFases(RITO_JURI, ['INTERROGATORIO', 'REPLICA', 'TREPLICA'], {
  versao: 'juri-prototipo@1',
  intervencoesDesligadas: ['APARTE', 'INDEFERIMENTO'],
});

export const RITOS: Record<string, Rito> = {
  [RITO_JURI.versao]: RITO_JURI,
  [RITO_PROTOTIPO.versao]: RITO_PROTOTIPO,
};
