import { z } from 'zod';

export const DecisaoSchema = z.enum(['DEFERIDA', 'INDEFERIDA']);
export type Decisao = z.infer<typeof DecisaoSchema>;

/**
 * O que o juiz (IA) devolve quando avalia a explicação do aluno num pela ordem. A ordem dos campos importa:
 * o modelo gera na ordem do schema, então primeiro ele raciocina (motivo), depois conclui (correcaoCerta,
 * decisao) e só no fim escreve a fala.
 */
export const DecisaoJuizSchema = z.object({
  motivo: z.string().min(1),
  correcaoCerta: z.boolean(),
  decisao: DecisaoSchema,
  fala: z.string().min(1),
});
export type DecisaoJuiz = z.infer<typeof DecisaoJuizSchema>;
