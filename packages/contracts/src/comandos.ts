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

const PerguntarSchema = z.object({
  ...Base,
  tipo: z.literal('PERGUNTAR'),
  texto: z.string().min(1),
  metricas: MetricasFalaSchema.optional(),
});

/** Primeiro passo da intervenção: só o instrumento e a linha. A fala do outro lado para na hora. */
const PedirIntervencaoSchema = z.object({
  ...Base,
  tipo: z.literal('PEDIR_INTERVENCAO'),
  intervencao: TipoIntervencaoSchema,
  linhaContestadaSeq: z.number().int(),
});

/** Segundo passo: a explicação, dentro do prazo que veio no evento do pedido. */
const FundamentarIntervencaoSchema = z.object({
  ...Base,
  tipo: z.literal('FUNDAMENTAR_INTERVENCAO'),
  /** seq do evento INTERVENCAO_PEDIDA. */
  intervencaoSeq: z.number().int(),
  transcricao: z.string().min(1),
  metricas: MetricasFalaSchema.optional(),
});

const FalarSchema = z.object({
  ...Base,
  tipo: z.literal('FALAR'),
  texto: z.string().min(1),
  metricas: MetricasFalaSchema.optional(),
});

/** Todos os comandos que o motor entende: os do aluno e os do sistema. */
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
  PerguntarSchema,
  PedirIntervencaoSchema,
  FundamentarIntervencaoSchema,
  FalarSchema,
  z.object({
    ...Base,
    tipo: z.literal('ENCERRAR_FALA'),
    participante: ParticipanteSchema,
  }),
  /** A última linha já foi dita: abre a janela para a última contestação. */
  z.object({
    ...Base,
    tipo: z.literal('CONCLUIR_FALA'),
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
  /** O prazo da fundamentação venceu sem explicação. */
  z.object({
    ...Base,
    tipo: z.literal('EXPIRAR_FUNDAMENTACAO'),
    intervencaoSeq: z.number().int(),
  }),
]);
export type Comando = z.infer<typeof ComandoSchema>;
export type TipoComando = Comando['tipo'];

/**
 * Só o que o aluno pode enviar. É com este schema que a API valida o corpo do HTTP: comando do sistema
 * (`REGISTRAR_*`, `EXPIRAR_*`, `CONCLUIR_FALA`, `INICIAR_SESSAO`) e campo a mais são recusados.
 */
export const ComandoDoAlunoSchema = z.discriminatedUnion('tipo', [
  PerguntarSchema.strict(),
  PedirIntervencaoSchema.strict(),
  FundamentarIntervencaoSchema.strict(),
  FalarSchema.strict(),
  /** Encerra a fala do próprio aluno. Não existe campo para encerrar a fala de outro. */
  z.object({ ...Base, tipo: z.literal('ENCERRAR_MINHA_FALA') }).strict(),
]);
export type ComandoDoAluno = z.infer<typeof ComandoDoAlunoSchema>;

/** Traduz o comando do aluno para o do motor. O aluno é sempre a defesa. */
export function paraComandoDoMotor(cmd: ComandoDoAluno): Comando {
  if (cmd.tipo !== 'ENCERRAR_MINHA_FALA') return cmd;
  return {
    tipo: 'ENCERRAR_FALA',
    participante: 'DEFESA',
    ...(cmd.comandoId === undefined ? {} : { comandoId: cmd.comandoId }),
  };
}
