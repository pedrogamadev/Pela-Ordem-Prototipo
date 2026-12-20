import type { Nivel } from '@pela-ordem/contracts';

export type ConfigNivel = {
  palavrasPorMinuto: number;
  /** Linhas com distorção ou armadilha ganham destaque na ata. */
  destacarLinhasPlantadas: boolean;
  dicas: 'SEMPRE' | 'QUANDO_PEDIR' | 'NENHUMA';
  autos: 'POUCOS_MARCADOS' | 'TODOS' | 'COM_ENCHIMENTO';
};

/** A dificuldade é um conjunto de parâmetros, não um prompt diferente. */
export const NIVEIS: Record<Nivel, ConfigNivel> = {
  FACIL: { palavrasPorMinuto: 130, destacarLinhasPlantadas: true, dicas: 'SEMPRE', autos: 'POUCOS_MARCADOS' },
  MEDIO: { palavrasPorMinuto: 150, destacarLinhasPlantadas: false, dicas: 'QUANDO_PEDIR', autos: 'TODOS' },
  DIFICIL: {
    palavrasPorMinuto: 170,
    destacarLinhasPlantadas: false,
    dicas: 'NENHUMA',
    autos: 'COM_ENCHIMENTO',
  },
};
