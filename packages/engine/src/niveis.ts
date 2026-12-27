import type { Nivel } from '@pela-ordem/contracts';

export type ConfigNivel = {
  palavrasPorMinuto: number;
  /** Linhas com distorção ou armadilha ganham destaque na ata. */
  destacarLinhasPlantadas: boolean;
  dicas: 'SEMPRE' | 'QUANDO_PEDIR' | 'NENHUMA';
  autos: 'POUCOS_MARCADOS' | 'TODOS' | 'COM_ENCHIMENTO';
  /** Do pedido de intervenção até a explicação. A fala da acusação fica parada nesse tempo. */
  segundosParaFundamentar: number;
};

/** A dificuldade é um conjunto de parâmetros, não um prompt diferente. */
export const NIVEIS: Record<Nivel, ConfigNivel> = {
  FACIL: {
    palavrasPorMinuto: 130,
    destacarLinhasPlantadas: true,
    dicas: 'SEMPRE',
    autos: 'POUCOS_MARCADOS',
    segundosParaFundamentar: 60,
  },
  MEDIO: {
    palavrasPorMinuto: 150,
    destacarLinhasPlantadas: false,
    dicas: 'QUANDO_PEDIR',
    autos: 'TODOS',
    segundosParaFundamentar: 45,
  },
  DIFICIL: {
    palavrasPorMinuto: 170,
    destacarLinhasPlantadas: false,
    dicas: 'NENHUMA',
    autos: 'COM_ENCHIMENTO',
    segundosParaFundamentar: 30,
  },
};
