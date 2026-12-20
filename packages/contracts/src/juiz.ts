import { z } from 'zod';

export const DecisaoSchema = z.enum(['DEFERIDA', 'INDEFERIDA']);
export type Decisao = z.infer<typeof DecisaoSchema>;

/** O que o juiz (IA) devolve quando avalia a explicação do aluno num pela ordem. */
export const DecisaoJuizSchema = z.object({
  decisao: DecisaoSchema,
  fala: z.string().min(1),
  correcaoCerta: z.boolean(),
  motivo: z.string().min(1),
});
export type DecisaoJuiz = z.infer<typeof DecisaoJuizSchema>;
