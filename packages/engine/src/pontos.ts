/** Só o que dá para verificar pelo roteiro. Nenhuma regra tira ponto com base na opinião da IA. */
export const PONTOS = {
  PELA_ORDEM_EM_DISTORCAO_PLANTADA: 10,
  PROTESTO_EM_ARMADILHA_PLANTADA: 10,
  CONTRADICAO_CONFRONTADA_NA_INQUIRICAO: 8,
  DISTORCAO_FORA_DO_ROTEIRO_DETECTADA: 3,
} as const;
export type RegraDePonto = keyof typeof PONTOS;
