import { z } from 'zod';
import { EmocaoSchema } from './comum.ts';

/** O que todo agente que fala devolve (testemunha, juiz quando fala livre). */
export const FalaAgenteSchema = z.object({
  fala: z.string().min(1),
  emocao: EmocaoSchema,
  intencao: z.enum(['PEDIR_APARTE', 'PELA_ORDEM', 'INDEFERIR_PERGUNTA']).optional(),
});
export type FalaAgente = z.infer<typeof FalaAgenteSchema>;

/** Um segmento da fala do promotor, gerado em stream. */
export const SegmentoSchema = z.object({
  texto: z.string().min(1),
  emocao: EmocaoSchema,
});
export type Segmento = z.infer<typeof SegmentoSchema>;

/** Métricas que acompanham uma fala do aluno. */
export const MetricasFalaSchema = z.object({
  origem: z.enum(['VOZ', 'TEXTO']),
  duracaoMs: z.number().int().nonnegative(),
  palavras: z.number().int().nonnegative(),
  editadoDepois: z.boolean(),
});
export type MetricasFala = z.infer<typeof MetricasFalaSchema>;

/** Uma alegação de uma linha da ata sobre um fato do caso. Nunca vai para o navegador. */
export const AlegacaoSchema = z.object({
  fatoId: z.string(),
  distorcida: z.boolean(),
  armadilhaId: z.string().optional(),
});
export type Alegacao = z.infer<typeof AlegacaoSchema>;
