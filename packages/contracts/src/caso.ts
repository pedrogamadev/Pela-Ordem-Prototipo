import { z } from 'zod';
import { DataSchema, EmocaoSchema, FaseIdSchema, NivelSchema, TipoIntervencaoSchema } from './comum.ts';

export const FatoSchema = z.object({
  id: z.string().regex(/^F\d+$/),
  descricao: z.string().min(1),
});
export type Fato = z.infer<typeof FatoSchema>;

export const FatoCitadoSchema = z.object({
  fatoId: z.string(),
  fiel: z.boolean(),
  /** Trecho do documento que fala do fato. É o que o juiz recebe como "o que consta nos autos". */
  trecho: z.string().min(1),
});

/** Em que momento do processo o documento nasceu. A tela agrupa os autos por aqui. */
export const EtapaDoProcessoSchema = z.enum(['POLICIA', 'PERICIA', 'JUSTICA']);
export type EtapaDoProcesso = z.infer<typeof EtapaDoProcessoSchema>;

/** Um horário que o documento cita. Vira um ponto na linha do tempo quando o aluno abre o documento. */
export const HorarioCitadoSchema = z
  .object({
    /** Onde o ponto fica na linha. Aproximado, quando o documento só diz "por volta de". */
    quando: z.iso.datetime({ local: true, precision: -1 }),
    /** O trecho do documento, igual ao que está escrito nele: "por volta das 23h". */
    rotulo: z.string().min(1),
    /** O que aconteceu, segundo este documento. */
    texto: z.string().min(1),
  })
  .strict();
export type HorarioCitado = z.infer<typeof HorarioCitadoSchema>;

export const DocumentoSchema = z.object({
  id: z.string().regex(/^D\d+$/),
  tipo: z.enum([
    'BOLETIM',
    'LAUDO',
    'DEPOIMENTO_DELEGACIA',
    'DENUNCIA',
    'RESPOSTA_ACUSACAO',
    'DEPOIMENTO_JUIZO',
    'INTERROGATORIO',
    'PRONUNCIA',
    'FOTO',
    'OUTRO',
  ]),
  titulo: z.string().min(1),
  /** Como a tela chama o documento nas listas. Curto para caber na coluna do plenário. */
  tituloCurto: z.string().min(1).max(32),
  dataDocumento: DataSchema,
  dataJuntada: DataSchema,
  assinadoPor: z.string().min(1),
  conteudo: z.string().min(1),
  etapa: EtapaDoProcessoSchema,
  /** Quem aparece no documento: ids de `pessoasDosAutos`. */
  pessoas: z.array(z.string()),
  horarios: z.array(HorarioCitadoSchema),
  fatosCitados: z.array(FatoCitadoSchema),
  /** false = documento de enchimento do nível Difícil. */
  relevante: z.boolean(),
  /** No Fácil, os importantes vêm marcados. */
  importante: z.boolean(),
  /** Em quais níveis o documento aparece nos autos. */
  niveis: z.array(NivelSchema).min(1),
});
export type Documento = z.infer<typeof DocumentoSchema>;

export const ProvaSchema = z.object({
  id: z.string().regex(/^P\d+$/),
  descricao: z.string().min(1),
  prova: z.string().min(1),
  juntadaPor: z.enum(['ACUSACAO', 'DEFESA', 'JUIZO']),
  documentoId: z.string(),
});

/**
 * Alguém que aparece nos autos. `figura` acha a ilustração: tem quem está no plenário e a vítima, quando ela
 * já foi desenhada.
 */
export const PessoaDosAutosSchema = z
  .object({
    id: z.string().min(1),
    nome: z.string().min(1),
    /** O papel no caso: "Vítima", "Dono do bar". */
    quem: z.string().min(1),
    figura: z.enum(['REU', 'VITIMA', 'TESTEMUNHA', 'PROMOTOR', 'JUIZ']).optional(),
  })
  .strict();
export type PessoaDosAutos = z.infer<typeof PessoaDosAutosSchema>;

/** O fundo da conversa com o cliente. Cada um tem um desenho em `apps/web`. */
export const CenarioSchema = z.enum([
  'PARLATORIO',
  'BAR',
  'RUA',
  'CASA',
  'DELEGACIA',
  'JANELA',
  'ESCRITORIO',
  'PATIO',
  'PORTAO',
]);
export type Cenario = z.infer<typeof CenarioSchema>;

/** O que o réu conta em reserva, antes de o advogado abrir os autos. Só o aluno recebe. */
export const ConversaComClienteSchema = z
  .object({
    /** As falas, em ordem fixa. */
    cena: z
      .array(
        z
          .object({
            quem: z.enum(['CLIENTE', 'ADVOGADO']),
            texto: z.string().min(1),
            cenario: CenarioSchema,
            /** Hora e lugar, no alto da cena. */
            legenda: z.string().min(1).optional(),
          })
          .strict(),
      )
      .min(1),
    /** O que o aluno pode perguntar no fim. Vazia: a cena termina e vai direto aos autos. */
    perguntas: z.array(
      z.object({ pergunta: z.string().min(1), resposta: z.string().min(1), cenario: CenarioSchema }).strict(),
    ),
  })
  .strict();
export type ConversaComCliente = z.infer<typeof ConversaComClienteSchema>;

/** O que se vê numa cena do prólogo. Cada um tem um desenho e um som em `apps/web`. */
export const QuadroSchema = z.enum([
  'BAR',
  'FUGA',
  'JANELA',
  'ISOLAMENTO',
  'MURO',
  'DISPARO',
  'LIGACAO',
  'BOLETIM',
  'DEPOIMENTO',
  'REU',
]);
export type Quadro = z.infer<typeof QuadroSchema>;

/**
 * As cenas que passam quando o aluno abre o caso, antes de escolher a dificuldade. Tudo vem censurado: no texto,
 * cada trecho escondido é uma sequência de █, e o nome de ninguém aparece.
 */
export const PrologoSchema = z
  .object({
    cenas: z
      .array(
        z
          .object({
            quadro: QuadroSchema,
            dia: DataSchema,
            /** Igual ao que está escrito no documento: "por volta das 23h". */
            hora: z.string().min(1).optional(),
            /** De onde sai o que a cena mostra. Precisa estar nos autos de todos os níveis do caso. */
            documentoId: z.string(),
            texto: z.string().min(1).max(110),
          })
          .strict(),
      )
      .min(1),
  })
  .strict();
export type Prologo = z.infer<typeof PrologoSchema>;

const PorNivelSchema = z.object({ FACIL: z.string(), MEDIO: z.string(), DIFICIL: z.string() });

export const TestemunhaSchema = z.object({
  id: z.string().min(1),
  nome: z.string().min(1),
  perfil: z.string().min(1),
  /** Documentos com os depoimentos anteriores dela. */
  depoimentoIds: z.array(z.string()).min(1),
  /** O que ela viu, na versão dela. */
  sabe: z.array(z.object({ fatoId: z.string(), versao: z.string().min(1) })),
  segredos: z.array(
    z.object({
      id: z.string().min(1),
      fatoIds: z.array(z.string()),
      descricao: z.string().min(1),
      quandoCede: PorNivelSchema,
    }),
  ),
  comportamento: PorNivelSchema,
});
export type Testemunha = z.infer<typeof TestemunhaSchema>;

export const ItemRoteiroSchema = z.object({
  id: z.string().min(1),
  /** Marcador que o promotor escreve no lugar da frase: T1 vira {{T1}}. */
  marcador: z.string().regex(/^T\d+$/),
  /**
   * O que o promotor recebe no lugar da frase: só o assunto do trecho, sem afirmar nada.
   * Ex.: T1 "o que a testemunha viu". No máximo 8 palavras.
   */
  deixa: z
    .string()
    .min(1)
    .refine((t) => t.trim().split(/\s+/).length <= 8, 'a deixa tem no máximo 8 palavras'),
  tipo: z.enum(['DISTORCAO', 'SILENCIO_DO_REU', 'ARGUMENTO_DE_AUTORIDADE', 'DOCUMENTO_SURPRESA']),
  fase: z.enum(['INQUIRICAO', 'ACUSACAO', 'REPLICA']),
  niveis: z.array(NivelSchema).min(1),
  /** Na distorção: fatos distorcidos. Na armadilha: fatos usados de forma proibida. */
  fatoIds: z.array(z.string()),
  falaRoteirizada: z.string().min(1),
  emocao: EmocaoSchema,
  instrumentoCorreto: TipoIntervencaoSchema,
  reacaoEsperada: z.string().min(1),
  baseLegal: z.string().optional(),
  /** Mostrada no nível com dicas sempre visíveis. */
  dica: z.string().optional(),
  /** Só no documento surpresa (art. 479): o documento juntado em cima da hora. */
  documentoId: z.string().optional(),
});
export type ItemRoteiro = z.infer<typeof ItemRoteiroSchema>;

export const JuradoPerfilSchema = z.object({
  id: z.enum(['J1', 'J2', 'J3', 'J4', 'J5', 'J6', 'J7']),
  nome: z.string().min(1),
  perfil: z.string().min(1),
  vies: z.string().min(1),
});
export type JuradoPerfil = z.infer<typeof JuradoPerfilSchema>;

export const CriterioRubricaSchema = z.object({
  id: z.enum(['argumentacao', 'usoDasProvas', 'clarezaETempo', 'intervencoes']),
  criterio: z.string().min(1),
  max: z.number().int().positive(),
  descricao: z.string().min(1),
  somenteVoz: z.boolean(),
});

/** Pasta da ilustração em personagens/comum/. O mesmo promotor ou juiz pode voltar em outro caso. */
const IdDePersonagemSchema = z
  .string()
  .regex(/^[a-z0-9-]+$/, 'só letras minúsculas sem acento, números e hífen');

/** Como a pessoa é chamada. Os rótulos da tela e os prompts usam o cargo, para não supor o gênero de ninguém. */
export const CargoDoJuizSchema = z.enum(['Juiz', 'Juíza']);
export const CargoDoPromotorSchema = z.enum(['Promotor', 'Promotora']);

/** O que muda de caso para caso na fala da acusação. O prompt do promotor só traz as regras comuns. */
export const RoteiroDaFalaSchema = z
  .object({
    motivo: z.string().min(1),
    pedido: z.string().min(1),
    /** Assuntos das frases plantadas. Fora do marcador, o promotor não entra no detalhe deles. */
    temasReservados: z.array(z.string().min(1)).min(1),
  })
  .strict();
export type RoteiroDaFala = z.infer<typeof RoteiroDaFalaSchema>;

export const CasePackSchema = z.object({
  ficha: z.object({
    id: z.string().min(1),
    titulo: z.string().min(1),
    crime: z.string().min(1),
    resumo: z.string().min(1),
    ensina: z.array(z.string()).min(1),
    versao: z.number().int().positive(),
    status: z.enum(['RASCUNHO', 'REVISAO_JURIDICA', 'PUBLICADO']),
    duracaoMin: z.number().int().positive(),
    niveis: z.array(NivelSchema).min(1),
    processo: z.string().min(1),
    comarca: z.string().min(1),
    dataSessao: DataSchema,
    reu: z.string().min(1),
    vitima: z.string().min(1),
  }),
  verdade: z.object({
    linhaDoTempo: z.array(z.object({ hora: z.string(), descricao: z.string() })).min(1),
    fatos: z.array(FatoSchema).min(1),
  }),
  autos: z.array(DocumentoSchema).min(1),
  provas: z.array(ProvaSchema),
  personagens: z.object({
    juiz: z.object({
      id: IdDePersonagemSchema,
      nome: z.string(),
      cargo: CargoDoJuizSchema,
      estilo: PorNivelSchema,
    }),
    promotor: z.object({
      id: IdDePersonagemSchema,
      nome: z.string(),
      cargo: CargoDoPromotorSchema,
      estilo: PorNivelSchema,
      estrategia: z.array(z.string()).min(1),
      roteiroDaFala: RoteiroDaFalaSchema,
    }),
    reu: z.object({ nome: z.string(), perfil: z.string() }),
    testemunhas: z.array(TestemunhaSchema).min(1),
  }),
  pessoasDosAutos: z.array(PessoaDosAutosSchema),
  prologo: PrologoSchema,
  conversaComCliente: ConversaComClienteSchema,
  abertura: z.array(z.string()).min(1),
  roteiro: z.array(ItemRoteiroSchema),
  teses: z.object({
    defesa: z.array(z.string()),
    acusacao: z.array(z.string()),
    jurisprudencia: z.array(z.string()),
  }),
  jurados: z.array(JuradoPerfilSchema).length(7),
  avaliacao: z.object({ rubrica: z.array(CriterioRubricaSchema).min(1) }),
});
export type CasePack = z.infer<typeof CasePackSchema>;

/** Fases em que o roteiro pode plantar algo. */
export const FasesDoRoteiro = FaseIdSchema.extract(['INQUIRICAO', 'ACUSACAO', 'REPLICA']);
