import type { Autor, Emocao } from '@pela-ordem/contracts';
import type { Cena } from './cena.ts';

export type Expressao = {
  /** Escolhe a ilustração. */
  emocao: Emocao;
  /** false = não há o que dizer dela: a pessoa não falou nem reagiu. A etiqueta de texto não aparece. */
  aVista: boolean;
};

const QUIETO: Expressao = { emocao: 'neutro', aVista: false };

/**
 * A expressão de cada um na cena. A ilustração e a etiqueta usam este mesmo resultado, para nunca se
 * contradizerem. A reação do promotor à contestação é só visual: não existe na ata nem nas regras.
 */
export function expressoes(cena: Cena, pausada: boolean): Record<Autor, Expressao> {
  return {
    PROMOTOR: reacaoDoPromotor(cena, pausada) ?? daFala(cena, 'PROMOTOR'),
    TESTEMUNHA: daFala(cena, 'TESTEMUNHA'),
    JUIZ: QUIETO,
    REU: QUIETO,
    DEFESA: QUIETO,
  };
}

/** A emoção da fala que está no balão. Com a testemunha pensando, o balão está vazio. */
function daFala({ balao }: Cena, autor: Autor): Expressao {
  if (balao?.autor !== autor) return QUIETO;
  return { emocao: balao.emocao ?? 'neutro', aVista: true };
}

function reacaoDoPromotor({ juiz }: Cena, pausada: boolean): Expressao | null {
  // A pausa vem antes: numa segunda contestação, a decisão da primeira ainda pode estar na cena.
  if (pausada) return { emocao: 'irritado', aVista: true };
  if (juiz?.decisao === 'DEFERIDA') return { emocao: 'nervoso', aVista: true };
  if (juiz?.decisao === 'INDEFERIDA') return { emocao: 'confiante', aVista: true };
  return null;
}
