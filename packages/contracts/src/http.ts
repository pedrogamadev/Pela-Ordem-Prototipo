import { z } from 'zod';
import { AvaliacaoSaidaSchema } from './avaliacao.ts';
import {
  CargoDoJuizSchema,
  CargoDoPromotorSchema,
  ConversaComClienteSchema,
  DocumentoSchema,
  PessoaDosAutosSchema,
  PrologoSchema,
} from './caso.ts';
import { NivelSchema, VereditoSchema } from './comum.ts';
import { EventoPublicoSchema, OpiniaoJuradoSchema, ResumoQuesitoSchema } from './eventos.ts';

/**
 * Mensagens entre a tela e o servidor. O servidor local usa este subconjunto; a API do M5 parte dele.
 * Tudo é `strict`: campo que não está aqui não pode ir para o navegador.
 */

export const ErroHttpSchema = z.object({ codigo: z.string(), mensagem: z.string() }).strict();
export type ErroHttp = z.infer<typeof ErroHttpSchema>;

/** GET /saude. `mista`: parte dos papéis na IA real, parte na gravada (só pelo painel técnico). */
export const SaudeSchema = z.object({ ok: z.literal(true), ia: z.enum(['fake', 'real', 'mista']) }).strict();
export type Saude = z.infer<typeof SaudeSchema>;

const PessoaSchema = z.object({ id: z.string(), nome: z.string() }).strict();

/** Quem aparece no plenário: o nome, o cargo e o id que acha a ilustração. O réu é um só por caso, sem id. */
export const PersonagensDoAlunoSchema = z
  .object({
    juiz: PessoaSchema.extend({ cargo: CargoDoJuizSchema }),
    promotor: PessoaSchema.extend({ cargo: CargoDoPromotorSchema }),
    reu: PessoaSchema.omit({ id: true }),
    testemunha: PessoaSchema,
  })
  .strict();
export type PersonagensDoAluno = z.infer<typeof PersonagensDoAlunoSchema>;

/** Quem está no cartaz do caso. A testemunha fica de fora: ela só aparece depois da escolha. */
export const PersonagensDoCartazSchema = PersonagensDoAlunoSchema.omit({ testemunha: true });
export type PersonagensDoCartaz = z.infer<typeof PersonagensDoCartazSchema>;

/** Cada item de GET /casos. */
export const CasoResumoSchema = z
  .object({
    id: z.string(),
    titulo: z.string(),
    crime: z.string(),
    resumo: z.string(),
    /** Em cada nível que o caso tem, quantos documentos há para ler. */
    niveis: z.array(z.object({ nivel: NivelSchema, documentos: z.number().int() }).strict()),
    duracaoMin: z.number().int(),
    personagens: PersonagensDoCartazSchema,
  })
  .strict();
export type CasoResumo = z.infer<typeof CasoResumoSchema>;

/**
 * GET /casos/:id/prologo : as cenas que passam depois do clique no caso. Não vem em GET /casos porque leva o id
 * da testemunha, que acha a ilustração dela, e a testemunha só aparece depois da escolha.
 */
export const PrologoDoAlunoSchema = z
  .object({
    cenas: z.array(PrologoSchema.shape.cenas.element.omit({ documentoId: true })),
    testemunhaId: z.string(),
    /** Sem ilustração da vítima, o boletim mostra uma silhueta no lugar da foto. */
    temFotoDaVitima: z.boolean(),
  })
  .strict();
export type PrologoDoAluno = z.infer<typeof PrologoDoAlunoSchema>;
export type CenaDoPrologo = PrologoDoAluno['cenas'][number];

export const DocumentoDoAlunoSchema = z
  .object({
    ...DocumentoSchema.pick({
      id: true,
      tipo: true,
      titulo: true,
      tituloCurto: true,
      dataDocumento: true,
      dataJuntada: true,
      assinadoPor: true,
      conteudo: true,
      etapa: true,
      pessoas: true,
      horarios: true,
    }).shape,
    /** Só existe no nível em que os importantes vêm marcados (Fácil). */
    importante: z.boolean().optional(),
  })
  .strict();
export type DocumentoDoAluno = z.infer<typeof DocumentoDoAlunoSchema>;

/** GET /casos/:id?nivel= : o que o aluno lê antes do plenário. */
export const CasoDoAlunoSchema = z
  .object({
    id: z.string(),
    titulo: z.string(),
    crime: z.string(),
    resumo: z.string(),
    nivel: NivelSchema,
    personagens: PersonagensDoAlunoSchema,
    autos: z.array(DocumentoDoAlunoSchema),
    /** Quem está no plenário e quem é citado nos documentos deste nível. */
    pessoasDosAutos: z.array(PessoaDosAutosSchema),
    conversaComCliente: ConversaComClienteSchema,
    dicas: z
      .object({ modo: z.enum(['SEMPRE', 'QUANDO_PEDIR', 'NENHUMA']), itens: z.array(z.string()) })
      .strict(),
  })
  .strict();
export type CasoDoAluno = z.infer<typeof CasoDoAlunoSchema>;

/** Corpo de POST /sessoes. */
export const PedidoDeSessaoSchema = z.object({ casoId: z.string(), nivel: NivelSchema }).strict();
export type PedidoDeSessao = z.infer<typeof PedidoDeSessaoSchema>;

export const SessaoCriadaSchema = z.object({ id: z.string() }).strict();
export type SessaoCriada = z.infer<typeof SessaoCriadaSchema>;

/**
 * As três mensagens de GET /sessoes/:id/eventos (SSE). `evento` leva um EventoPublico e o `seq` dele no `id`.
 * `hora` acerta o cronômetro: o relógio do jogo e quantas vezes ele anda mais rápido que o de parede.
 */
export const HoraSchema = z.object({ agora: z.number(), velocidade: z.number().positive() }).strict();
export type Hora = z.infer<typeof HoraSchema>;

/** AVALIACAO_PRONTA avisa que o avaliador terminou. Se deu certo ou falhou, quem diz é o resultado. */
export const SituacaoSchema = z
  .object({
    situacao: z.enum(['AVALIACAO_PRONTA', 'INTERROMPIDA', 'ABANDONADA']),
    mensagem: z.string().optional(),
  })
  .strict();
export type Situacao = z.infer<typeof SituacaoSchema>;

/** GET /sessoes/:id/resultado, só depois do veredito. */
export const ResultadoDaPartidaSchema = z
  .object({
    casoId: z.string(),
    nivel: NivelSchema,
    /** Projetada com o estado final: já traz a avaliação da correção e os pontos. */
    ata: z.array(EventoPublicoSchema),
    veredito: VereditoSchema,
    quesitos: z.array(ResumoQuesitoSchema),
    pontosObtidos: z.number().int(),
    pontosPossiveis: z.number().int(),
    bastidores: z.array(OpiniaoJuradoSchema),
    avaliacao: z.discriminatedUnion('situacao', [
      z.object({ situacao: z.literal('PENDENTE') }).strict(),
      z.object({ situacao: z.literal('PRONTA'), ...AvaliacaoSaidaSchema.shape }).strict(),
      z.object({ situacao: z.literal('FALHOU') }).strict(),
    ]),
  })
  .strict();
export type ResultadoDaPartida = z.infer<typeof ResultadoDaPartidaSchema>;
