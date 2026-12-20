import { z } from 'zod';

export const NivelSchema = z.enum(['FACIL', 'MEDIO', 'DIFICIL']);
export type Nivel = z.infer<typeof NivelSchema>;

/** Quem pode ter a palavra no plenário. */
export const ParticipanteSchema = z.enum(['JUIZ', 'ACUSACAO', 'DEFESA', 'TESTEMUNHA']);
export type Participante = z.infer<typeof ParticipanteSchema>;

/** Quem assina uma linha da ata. */
export const AutorSchema = z.enum(['JUIZ', 'PROMOTOR', 'DEFESA', 'TESTEMUNHA', 'REU']);
export type Autor = z.infer<typeof AutorSchema>;

export const EmocaoSchema = z.enum(['neutro', 'nervoso', 'irritado', 'confiante']);
export type Emocao = z.infer<typeof EmocaoSchema>;

export const FaseIdSchema = z.enum([
  'ABERTURA',
  'INQUIRICAO',
  'INTERROGATORIO',
  'ACUSACAO',
  'DEFESA',
  'REPLICA',
  'TREPLICA',
  'QUESITOS',
  'ENCERRADA',
]);
export type FaseId = z.infer<typeof FaseIdSchema>;

export const TipoIntervencaoSchema = z.enum(['PELA_ORDEM', 'APARTE', 'INDEFERIMENTO', 'PROTESTO_EM_ATA']);
export type TipoIntervencao = z.infer<typeof TipoIntervencaoSchema>;

export const SimNaoSchema = z.enum(['SIM', 'NAO']);
export type SimNao = z.infer<typeof SimNaoSchema>;

export const VereditoSchema = z.enum(['ABSOLVIDO', 'CONDENADO']);
export type Veredito = z.infer<typeof VereditoSchema>;

export const DataSchema = z.iso.date();
