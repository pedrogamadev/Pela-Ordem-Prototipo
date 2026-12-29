import { z } from 'zod';
import { ItemRoteiroSchema } from './caso.ts';
import { NivelSchema } from './comum.ts';
import { EventoInternoSchema } from './eventos.ts';
import { HoraSchema, PedidoDeSessaoSchema, SaudeSchema, SituacaoSchema } from './http.ts';

/**
 * Mensagens do painel técnico (/painel), que só existe no servidor local. É a exceção à regra do que vai para o
 * navegador: leva custo, texto dos prompts e o gabarito. Nenhuma rota do aluno usa estes formatos, e por isso eles
 * não saem pelo índice do pacote: quem precisa importa `@pela-ordem/contracts/painel`, e a tela do aluno não os leva.
 */

export const PapelDaIaSchema = z.enum(['promotor', 'testemunha', 'juiz', 'jurados', 'avaliador']);
export type PapelDaIa = z.infer<typeof PapelDaIaSchema>;

export const ModoDaIaSchema = z.enum(['fake', 'real']);
export type ModoDaIa = z.infer<typeof ModoDaIaSchema>;

/** Falhas que o provedor das respostas gravadas sabe imitar. */
export const TipoDeFalhaSchema = z.enum([
  'limite',
  'servidor',
  'timeout',
  'recusa',
  'queda_antes',
  'corte',
  'json_invalido',
  'linha_quebrada',
  'queda_depois',
]);
export type TipoDeFalha = z.infer<typeof TipoDeFalhaSchema>;

/** O promotor fala em stream, uma linha por vez. Os outros devolvem um JSON só, e quebram de outro jeito. */
export function falhasDoPapel(papel: PapelDaIa): TipoDeFalha[] {
  const naoServem: TipoDeFalha[] =
    papel === 'promotor' ? ['json_invalido'] : ['linha_quebrada', 'queda_depois'];
  return TipoDeFalhaSchema.options.filter((t) => !naoServem.includes(t));
}

const FalhaProgramadaSchema = z.object({ tipo: TipoDeFalhaSchema, fixa: z.boolean() }).strict();

const PapelNoPainelSchema = z
  .object({
    papel: PapelDaIaSchema,
    modo: ModoDaIaSchema,
    /** provedor:modelo da próxima chamada, no nível da partida. */
    modelo: z.string(),
    falhas: z.array(FalhaProgramadaSchema),
  })
  .strict();
export type PapelNoPainel = z.infer<typeof PapelNoPainelSchema>;

/** Uma chamada terminada. */
export const ChamadaDoPainelSchema = z
  .object({
    id: z.string(),
    papel: z.string(),
    modelo: z.string(),
    promptVersao: z.string(),
    situacao: z.enum(['OK', 'FALHOU', 'CORTADA']),
    tentativa: z.number().int(),
    reserva: z.boolean(),
    criadoEm: z.number(),
    latenciaMs: z.number(),
    /** Só no stream. */
    primeiroTextoMs: z.number().optional(),
    /** Só no stream: linhas aproveitadas, e as descartadas por não estarem no formato. */
    linhas: z.object({ validas: z.number(), invalidas: z.number() }).strict().optional(),
    tokens: z
      .object({
        entrada: z.number(),
        saida: z.number(),
        cacheLeitura: z.number(),
        cacheEscrita: z.number(),
      })
      .strict(),
    /** A saída foi estimada: o stream caiu ou foi cancelado. */
    usoParcial: z.boolean(),
    custoUsd: z.number(),
    erro: z.string().optional(),
    desvios: z.array(z.string()),
  })
  .strict();
export type ChamadaDoPainel = z.infer<typeof ChamadaDoPainelSchema>;

export const AndamentoDoPainelSchema = z
  .object({
    id: z.string(),
    papel: z.string(),
    modelo: z.string(),
    situacao: z.enum(['RODANDO', 'NA_FILA', 'NOVA_TENTATIVA']),
    desde: z.number(),
    ate: z.number().optional(),
  })
  .strict();
export type AndamentoDoPainel = z.infer<typeof AndamentoDoPainelSchema>;

export const ProblemaSchema = z
  .object({ em: z.number(), tipo: z.enum(['AVISO', 'RECUSA', 'INTERRUPCAO']), texto: z.string() })
  .strict();
export type Problema = z.infer<typeof ProblemaSchema>;

const ItemDoGabaritoSchema = z
  .object(
    ItemRoteiroSchema.pick({
      id: true,
      marcador: true,
      tipo: true,
      falaRoteirizada: true,
      instrumentoCorreto: true,
      reacaoEsperada: true,
      baseLegal: true,
    }).shape,
  )
  .strict();
export type ItemDoGabarito = z.infer<typeof ItemDoGabaritoSchema>;

const PartidaNoPainelSchema = z
  .object({
    id: z.string(),
    casoId: z.string(),
    titulo: z.string(),
    nivel: NivelSchema,
    /** Há uma aba do jogo ouvindo esta partida. */
    jogoConectado: z.boolean(),
    situacao: SituacaoSchema.nullable(),
    pontosPossiveis: z.number().int(),
    maxChamadas: z.number().int(),
    /** A ata interna, com o que o aluno não vê. */
    ata: z.array(EventoInternoSchema),
    gabarito: z.array(ItemDoGabaritoSchema),
    jurados: z.array(z.object({ id: z.string(), nome: z.string() }).strict()),
    chamadas: z.array(ChamadaDoPainelSchema),
    emAndamento: z.array(AndamentoDoPainelSchema),
    problemas: z.array(ProblemaSchema),
  })
  .strict();
export type PartidaNoPainel = z.infer<typeof PartidaNoPainelSchema>;

export const GastoDoDiaSchema = z
  .object({ dia: z.iso.date(), jogoUsd: z.number(), evalsUsd: z.number(), chamadas: z.number().int() })
  .strict();
export type GastoDoDia = z.infer<typeof GastoDoDiaSchema>;

/** GET /painel/eventos (SSE). Cada mensagem é o retrato inteiro: quem reconecta não precisa do que perdeu. */
export const RetratoDoPainelSchema = z
  .object({
    /** Hora de parede do servidor. As chamadas de IA correm nela, e não no relógio do jogo. */
    em: z.number(),
    hora: HoraSchema,
    ia: z
      .object({
        resumo: SaudeSchema.shape.ia,
        /** Por que a IA real não pode ser ligada. Vazio = pode. */
        impedimentos: z.array(z.string()),
        papeis: z.array(PapelNoPainelSchema),
      })
      .strict(),
    custo: z
      .object({
        limiteDoDiaUsd: z.number(),
        /** Do mais antigo para hoje. */
        dias: z.array(GastoDoDiaSchema).min(1),
      })
      .strict(),
    /** O caso que o jogo abriu e ainda não levou ao plenário. */
    preparando: PedidoDeSessaoSchema.nullable(),
    /** A última partida com o jogo conectado, ou a última criada. */
    partida: PartidaNoPainelSchema.nullable(),
  })
  .strict();
export type RetratoDoPainel = z.infer<typeof RetratoDoPainelSchema>;

/** GET /painel/chamadas/:id */
export const ConteudoDaChamadaSchema = z
  .object({
    sistemaEstavel: z.string(),
    sistemaVariavel: z.string().optional(),
    mensagens: z.array(z.object({ papel: z.enum(['usuario', 'assistente']), texto: z.string() }).strict()),
    jsonSchema: z.record(z.string(), z.unknown()).optional(),
    maxTokens: z.number(),
    timeoutMs: z.number(),
    cache: z.boolean(),
    /** null = ainda não respondeu, ou falhou antes de responder. */
    resposta: z.string().nullable(),
  })
  .strict();
export type ConteudoDaChamada = z.infer<typeof ConteudoDaChamadaSchema>;

/** Corpo de POST /painel/ia. Sem papel, troca todos. */
export const TrocaDeIaSchema = z.object({ modo: ModoDaIaSchema, papel: PapelDaIaSchema.optional() }).strict();
export type TrocaDeIa = z.infer<typeof TrocaDeIaSchema>;

/** Corpo de POST /painel/falhas. `falha: null` desliga as do papel. Fixa = falha até desligar. */
export const SimulacaoDeFalhaSchema = z
  .object({ papel: PapelDaIaSchema, falha: FalhaProgramadaSchema.nullable() })
  .strict()
  .refine(
    (s) => !s.falha || falhasDoPapel(s.papel).includes(s.falha.tipo),
    'essa falha não vale nesse papel',
  );
export type SimulacaoDeFalha = z.infer<typeof SimulacaoDeFalhaSchema>;

/** Corpo de POST /painel/pular: encerra a fase em curso, pelas regras do motor. */
export const PuloDeFaseSchema = z.object({ sessaoId: z.string() }).strict();
export type PuloDeFase = z.infer<typeof PuloDeFaseSchema>;
