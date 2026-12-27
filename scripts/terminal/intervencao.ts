import type { TipoIntervencao } from '@pela-ordem/contracts';

export type IntervencaoDigitada = {
  tipo: TipoIntervencao;
  linhaSeq: number;
  /** null: a pessoa só pediu a palavra, e a explicação vem na próxima linha. */
  explicacao: string | null;
};

/** `po 12` ou `pr 12` pede a palavra. Com texto depois do número, a explicação já vai junto. */
export function lerIntervencao(linha: string): IntervencaoDigitada | null {
  const m = linha.trim().match(/^(po|pr)\s+(\d+)(?:\s+(.+))?$/i);
  if (!m) return null;
  return {
    tipo: m[1]?.toLowerCase() === 'po' ? 'PELA_ORDEM' : 'PROTESTO_EM_ATA',
    linhaSeq: Number(m[2]),
    explicacao: m[3] ?? null,
  };
}
