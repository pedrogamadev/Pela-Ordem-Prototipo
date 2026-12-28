import { z } from 'zod';
import {
  AutorSchema,
  EmocaoSchema,
  FaseIdSchema,
  NivelSchema,
  ParticipanteSchema,
  SimNaoSchema,
  TipoIntervencaoSchema,
  VereditoSchema,
} from './comum.ts';
import { AlegacaoSchema, MetricasFalaSchema } from './fala.ts';
import { DecisaoSchema } from './juiz.ts';
import { QuesitoSchema, VotosDoJuriSchema } from './juri.ts';

/** seq: posição na ata (único por sessão). em: instante do servidor, em ms. */
const Base = { seq: z.number().int().positive(), em: z.number() };

export const OpiniaoJuradoSchema = z.object({
  jurado: z.string(),
  opiniao: z.string(),
  pesouMais: z.array(z.number().int()),
});

export const ResumoQuesitoSchema = z.object({
  quesito: QuesitoSchema,
  resultado: SimNaoSchema.nullable(),
  placarAberto: z.object({ SIM: z.number().int(), NAO: z.number().int() }),
});

/** O formato que vai para o banco. Inclui o que o aluno não pode ver. */
export const EventoInternoSchema = z.discriminatedUnion('tipo', [
  z.object({
    ...Base,
    tipo: z.literal('SESSAO_INICIADA'),
    casoId: z.string(),
    casoVersao: z.number().int(),
    casoHash: z.string(),
    nivel: NivelSchema,
    semente: z.number().int(),
    ritoVersao: z.string(),
  }),
  z.object({ ...Base, tipo: z.literal('FASE_INICIADA'), fase: FaseIdSchema, prazoEm: z.number().nullable() }),
  z.object({ ...Base, tipo: z.literal('PALAVRA_CONCEDIDA'), participante: ParticipanteSchema }),
  z.object({
    ...Base,
    tipo: z.literal('SEGMENTO_FALADO'),
    autor: AutorSchema,
    texto: z.string(),
    emocao: EmocaoSchema,
    alegacoes: z.array(AlegacaoSchema),
    destacar: z.boolean(),
  }),
  z.object({
    ...Base,
    tipo: z.literal('PERGUNTA_FEITA'),
    numero: z.number().int(),
    texto: z.string(),
    metricas: MetricasFalaSchema.optional(),
  }),
  z.object({
    ...Base,
    tipo: z.literal('FALA_DO_ALUNO'),
    texto: z.string(),
    metricas: MetricasFalaSchema.optional(),
  }),
  z.object({
    ...Base,
    tipo: z.literal('INTERVENCAO_PEDIDA'),
    intervencao: TipoIntervencaoSchema,
    linhaContestadaSeq: z.number().int(),
    /** Até quando a defesa pode apresentar a fundamentação, em ms. */
    prazoFundamentacaoEm: z.number(),
  }),
  z.object({
    ...Base,
    tipo: z.literal('INTERVENCAO_FUNDAMENTADA'),
    intervencaoSeq: z.number().int(),
    transcricao: z.string(),
    metricas: MetricasFalaSchema.optional(),
  }),
  z.object({ ...Base, tipo: z.literal('FALA_PAUSADA'), participante: ParticipanteSchema }),
  z.object({
    ...Base,
    tipo: z.literal('FALA_RETOMADA'),
    participante: ParticipanteSchema,
    prazoEm: z.number().nullable(),
  }),
  /** Quem falava terminou. Até `encerraEm` o outro lado ainda pode intervir. */
  z.object({
    ...Base,
    tipo: z.literal('FALA_CONCLUIDA'),
    participante: ParticipanteSchema,
    encerraEm: z.number(),
  }),
  z.object({ ...Base, tipo: z.literal('TEMPO_ESGOTADO'), fase: FaseIdSchema }),
  z.object({
    ...Base,
    tipo: z.literal('INTERVENCAO_DECIDIDA'),
    intervencaoSeq: z.number().int(),
    decisao: DecisaoSchema,
    fala: z.string(),
    correcaoCerta: z.boolean().nullable(),
    motivo: z.string(),
    avaliadoPor: z.enum(['CODIGO', 'JUIZ_IA']),
  }),
  z.object({
    ...Base,
    tipo: z.literal('PONTOS_CONCEDIDOS'),
    intervencaoSeq: z.number().int(),
    regra: z.string(),
    pontos: z.number().int(),
    armadilhaId: z.string(),
  }),
  z.object({ ...Base, tipo: z.literal('VOTOS_REGISTRADOS'), votos: VotosDoJuriSchema }),
  z.object({
    ...Base,
    tipo: z.literal('VOTO_ABERTO'),
    quesito: QuesitoSchema,
    ordem: z.number().int(),
    voto: SimNaoSchema,
  }),
  z.object({
    ...Base,
    tipo: z.literal('VEREDITO_PROFERIDO'),
    veredito: VereditoSchema,
    quesitos: z.array(ResumoQuesitoSchema),
  }),
  z.object({ ...Base, tipo: z.literal('BASTIDORES_LIBERADOS'), opinioes: z.array(OpiniaoJuradoSchema) }),
]);
export type EventoInterno = z.infer<typeof EventoInternoSchema>;
export type TipoEvento = EventoInterno['tipo'];
export type EventoDoTipo<T extends TipoEvento> = Extract<EventoInterno, { tipo: T }>;
/** Evento antes de receber seq e instante. */
export type EventoNovo = EventoInterno extends infer E
  ? E extends EventoInterno
    ? Omit<E, 'seq' | 'em'>
    : never
  : never;

/**
 * O formato que vai para o navegador. Sem alegações, sem votos, sem custo.
 * Avaliação da correção, pontos e opiniões dos jurados só aparecem depois do veredito.
 */
export const EventoPublicoSchema = z.discriminatedUnion('tipo', [
  z.object({ ...Base, tipo: z.literal('SESSAO_INICIADA'), casoId: z.string(), nivel: NivelSchema }),
  z.object({ ...Base, tipo: z.literal('FASE_INICIADA'), fase: FaseIdSchema, prazoEm: z.number().nullable() }),
  z.object({ ...Base, tipo: z.literal('PALAVRA_CONCEDIDA'), participante: ParticipanteSchema }),
  z
    .object({
      ...Base,
      tipo: z.literal('SEGMENTO_FALADO'),
      autor: AutorSchema,
      texto: z.string(),
      emocao: EmocaoSchema,
      destacar: z.boolean(),
    })
    .strict(),
  z.object({ ...Base, tipo: z.literal('PERGUNTA_FEITA'), numero: z.number().int(), texto: z.string() }),
  z.object({ ...Base, tipo: z.literal('FALA_DO_ALUNO'), texto: z.string() }),
  z.object({
    ...Base,
    tipo: z.literal('INTERVENCAO_PEDIDA'),
    intervencao: TipoIntervencaoSchema,
    linhaContestadaSeq: z.number().int(),
    prazoFundamentacaoEm: z.number(),
  }),
  z
    .object({
      ...Base,
      tipo: z.literal('INTERVENCAO_FUNDAMENTADA'),
      intervencaoSeq: z.number().int(),
      transcricao: z.string(),
    })
    .strict(),
  z.object({ ...Base, tipo: z.literal('FALA_PAUSADA'), participante: ParticipanteSchema }),
  z.object({
    ...Base,
    tipo: z.literal('FALA_RETOMADA'),
    participante: ParticipanteSchema,
    prazoEm: z.number().nullable(),
  }),
  /** Quem falava terminou. Até `encerraEm` o outro lado ainda pode intervir. */
  z.object({
    ...Base,
    tipo: z.literal('FALA_CONCLUIDA'),
    participante: ParticipanteSchema,
    encerraEm: z.number(),
  }),
  z.object({ ...Base, tipo: z.literal('TEMPO_ESGOTADO'), fase: FaseIdSchema }),
  z.object({
    ...Base,
    tipo: z.literal('INTERVENCAO_DECIDIDA'),
    intervencaoSeq: z.number().int(),
    decisao: DecisaoSchema,
    fala: z.string(),
    correcaoCerta: z.boolean().nullable().optional(),
    motivo: z.string().optional(),
  }),
  z.object({
    ...Base,
    tipo: z.literal('PONTOS_CONCEDIDOS'),
    intervencaoSeq: z.number().int(),
    regra: z.string(),
    pontos: z.number().int(),
  }),
  z.object({
    ...Base,
    tipo: z.literal('VOTO_ABERTO'),
    quesito: QuesitoSchema,
    ordem: z.number().int(),
    voto: SimNaoSchema,
  }),
  z.object({
    ...Base,
    tipo: z.literal('VEREDITO_PROFERIDO'),
    veredito: VereditoSchema,
    quesitos: z.array(ResumoQuesitoSchema),
  }),
  z.object({ ...Base, tipo: z.literal('BASTIDORES_LIBERADOS'), opinioes: z.array(OpiniaoJuradoSchema) }),
]);
export type EventoPublico = z.infer<typeof EventoPublicoSchema>;
