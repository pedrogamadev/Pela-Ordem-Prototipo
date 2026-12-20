import type { UsoTokens } from '../porta.ts';

export type Capacidades = {
  /** Schema nativo no provedor. */
  saidaEstruturada: boolean;
  /** Dá para marcar o bloco estável para cache. */
  cacheExplicito: boolean;
  streaming: boolean;
};

export type RequisicaoNormalizada = {
  /** Só o nome, sem o prefixo do provedor. */
  modelo: string;
  temperatura: number;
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

export type RespostaBruta = { texto: string; uso: UsoTokens };

/**
 * Pedaço de um stream. O uso de tokens só se conhece no fim, então o stream termina com um pedaço `fim`.
 * (O ARQUITETURA.md previa AsyncIterable<string>; sem o pedaço final não haveria como registrar o custo.)
 */
export type PedacoStream = { tipo: 'texto'; texto: string } | { tipo: 'fim'; uso: UsoTokens };

export interface ProvedorLlm {
  readonly id: 'anthropic' | 'openai' | 'google' | 'fake';
  readonly capacidades: Capacidades;
  gerar(req: RequisicaoNormalizada): Promise<RespostaBruta>;
  stream(req: RequisicaoNormalizada): AsyncIterable<PedacoStream>;
}
