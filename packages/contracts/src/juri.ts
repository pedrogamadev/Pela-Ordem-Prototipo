import { z } from 'zod';
import { SimNaoSchema } from './comum.ts';

export const VotoJuradoSchema = z.object({
  /** 1º quesito: a vítima morreu por causa do ferimento descrito? */
  materialidade: SimNaoSchema,
  /** 2º quesito: foi o réu quem causou esse ferimento? */
  autoria: SimNaoSchema,
  /** 3º quesito: o jurado absolve o acusado? */
  absolve: SimNaoSchema,
  /** Só nos Bastidores, depois do veredito. */
  opiniao: z.string().min(1),
  /** seq das linhas da ata que pesaram no voto. */
  pesouMais: z.array(z.number().int()),
});
export type VotoJurado = z.infer<typeof VotoJuradoSchema>;

export const JURADOS = ['J1', 'J2', 'J3', 'J4', 'J5', 'J6', 'J7'] as const;
export type JuradoId = (typeof JURADOS)[number];

export const VotosDoJuriSchema = z.object({
  J1: VotoJuradoSchema,
  J2: VotoJuradoSchema,
  J3: VotoJuradoSchema,
  J4: VotoJuradoSchema,
  J5: VotoJuradoSchema,
  J6: VotoJuradoSchema,
  J7: VotoJuradoSchema,
});
export type VotosDoJuri = z.infer<typeof VotosDoJuriSchema>;

export const QuesitoSchema = z.enum(['materialidade', 'autoria', 'absolve']);
export type Quesito = z.infer<typeof QuesitoSchema>;
