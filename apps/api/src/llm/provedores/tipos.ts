import type { UsoTokens } from '../porta.ts';

export type Capacidades = {
  /** Schema nativo no provedor. */
  saidaEstruturada: boolean;
  /** Dá para marcar o bloco estável para cache. */
  cacheExplicito: boolean;
  streaming: boolean;
  /** Folga que o adaptador soma ao maxTokens quando o provedor conta o pensamento no mesmo limite. */
  tokensParaPensar?: number;
};

export type RequisicaoNormalizada = {
  /** Só o nome, sem o prefixo do provedor. */
  modelo: string;
  temperatura: number;
  /** Tamanho da resposta visível. */
  maxTokens: number;
  sistemaEstavel: string;
  sistemaVariavel?: string;
  mensagens: { papel: 'usuario' | 'assistente'; texto: string }[];
  /** Gerado a partir do Zod pelo serviço. */
  jsonSchema?: Record<string, unknown>;
  /** Marca o bloco estável para cache, quando o provedor tem cache explícito. */
  cache: boolean;
  timeoutMs: number;
};

/** Por que o modelo parou, sem os nomes de cada provedor. */
export type MotivoParada =
  | 'fim'
  /** Resposta cortada no meio: o maxTokens do perfil não deu. */
  | 'max_tokens'
  /** A API terminou sem conseguir cumprir o schema: a resposta não vale. */
  | 'schema'
  | 'outro';

export type RespostaBruta = { texto: string; uso: UsoTokens; parada: MotivoParada };

/**
 * Pedaço de um stream. `uso` traz o total acumulado que o provedor já informou e sai pelo menos uma vez antes
 * do primeiro texto: se o stream cair ou for cancelado, é o que se sabe do custo. O stream inteiro termina com
 * um único `fim`, com o uso final e o motivo da parada.
 */
export type PedacoStream =
  | { tipo: 'uso'; uso: UsoTokens }
  | { tipo: 'texto'; texto: string }
  | { tipo: 'fim'; uso: UsoTokens; parada: MotivoParada };

export interface ProvedorLlm {
  readonly id: 'anthropic' | 'openai' | 'google' | 'fake';
  readonly capacidades: Capacidades;
  gerar(req: RequisicaoNormalizada): Promise<RespostaBruta>;
  stream(req: RequisicaoNormalizada): AsyncIterable<PedacoStream>;
}
