import { z } from 'zod';

const ItemRubricaSchema = z.object({
  /** null quando o critério não se aplica (clareza e tempo com fala digitada). */
  nota: z.number().int().min(0).max(25).nullable(),
  comentario: z.string(),
});

/** O que o avaliador devolve depois do veredito. Chaves fixas: nenhum provedor precisa aceitar mapa livre. */
export const AvaliacaoSaidaSchema = z.object({
  rubrica: z.object({
    argumentacao: ItemRubricaSchema,
    usoDasProvas: ItemRubricaSchema,
    clarezaETempo: ItemRubricaSchema,
    intervencoes: ItemRubricaSchema,
  }),
  comentarios: z.array(
    z.object({
      seq: z.number().int(),
      tipo: z.enum(['ACERTO', 'PERDIDA', 'OBSERVACAO']),
      titulo: z.string().min(1),
      texto: z.string().min(1),
    }),
  ),
  resumo: z.string().min(1),
});
export type AvaliacaoSaida = z.infer<typeof AvaliacaoSaidaSchema>;
