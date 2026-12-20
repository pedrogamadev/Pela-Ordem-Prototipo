import { z } from 'zod';
import {
  AutorSchema,
  EmocaoSchema,
  FaseIdSchema,
  NivelSchema,
  ParticipanteSchema,
  TipoIntervencaoSchema,
} from './comum.ts';
import { AlegacaoSchema, MetricasFalaSchema } from './fala.ts';
import { DecisaoSchema } from './juiz.ts';
import { VotosDoJuriSchema } from './juri.ts';

const Base = { comandoId: z.string().optional() };

export const ComandoSchema = z.discriminatedUnion('tipo', [
  z.object({
    ...Base,
    tipo: z.literal('INICIAR_SESSAO'),
    casoId: z.string(),
    casoVersao: z.number().int(),
    casoHash: z.string(),
    nivel: NivelSchema,
    semente: z.number().int(),
    ritoVersao: z.string(),
  }),
  z.object({
    ...Base,
    tipo: z.literal('PERGUNTAR'),
    texto: z.string().min(1),
    metricas: MetricasFalaSchema.optional(),
  }),
  z.object({
    ...Base,
    tipo: z.literal('INTERVIR'),
    intervencao: TipoIntervencaoSchema,
    linhaContestadaSeq: z.number().int(),
    transcricao: z.string().min(1),
    metricas: MetricasFalaSchema.optional(),
  }),
  z.object({
    ...Base,
    tipo: z.literal('FALAR'),
    texto: z.string().min(1),
    metricas: MetricasFalaSchema.optional(),
  }),
  z.object({
    ...Base,
    tipo: z.literal('ENCERRAR_FALA'),
    participante: ParticipanteSchema,
  }),
  z.object({
    ...Base,
    tipo: z.literal('REGISTRAR_SEGMENTO'),
    autor: AutorSchema,
    texto: z.string().min(1),
    emocao: EmocaoSchema,
    alegacoes: z.array(AlegacaoSchema),
    destacar: z.boolean(),
  }),
  z.object({
    ...Base,
    tipo: z.literal('REGISTRAR_DECISAO'),
    intervencaoSeq: z.number().int(),
    decisao: DecisaoSchema,
    fala: z.string().min(1),
    correcaoCerta: z.boolean().nullable(),
    motivo: z.string(),
    avaliadoPor: z.enum(['CODIGO', 'JUIZ_IA']),
  }),
  z.object({
    ...Base,
    tipo: z.literal('REGISTRAR_VOTOS'),
    votos: VotosDoJuriSchema,
  }),
  z.object({
    ...Base,
    tipo: z.literal('EXPIRAR_TEMPO'),
    fase: FaseIdSchema,
  }),
]);
export type Comando = z.infer<typeof ComandoSchema>;
export type TipoComando = Comando['tipo'];
