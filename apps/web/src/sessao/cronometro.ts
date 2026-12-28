import type { Hora } from '@pela-ordem/contracts';
import type { Estado } from '@pela-ordem/engine';

/** A hora do servidor e quando ela chegou, no relógio local (performance.now). */
export type HoraRecebida = Hora & { recebidaEm: number };

/** Que horas são no jogo, sabendo que o relógio dele pode andar mais rápido que o de parede. */
export function horaDoJogo(hora: HoraRecebida, agoraLocal: number): number {
  return hora.agora + (agoraLocal - hora.recebidaEm) * hora.velocidade;
}

export type Relogios = {
  /** O prazo da fase. Parado durante a intervenção: a pausa não come o tempo de quem falava. */
  fase: { restanteMs: number; parado: boolean } | null;
  /** O prazo da explicação, enquanto ela não foi enviada. */
  explicacao: { restanteMs: number } | null;
};

export function relogios(estado: Estado, agora: number): Relogios {
  const { prazoEm, pausa } = estado;
  const pendente = pausa ? estado.intervencoes[pausa.intervencaoSeq] : undefined;
  return {
    fase:
      prazoEm === null
        ? null
        : { restanteMs: Math.max(0, prazoEm - (pausa ? pausa.desde : agora)), parado: pausa !== null },
    explicacao:
      pendente && !pendente.fundamentada && !pendente.decidida
        ? { restanteMs: Math.max(0, pendente.prazoFundamentacaoEm - agora) }
        : null,
  };
}
