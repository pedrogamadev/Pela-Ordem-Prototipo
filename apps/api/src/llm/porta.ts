import type { Nivel } from '@pela-ordem/contracts';
import type { z } from 'zod';

/** Perfis do jogo. Cada um tem modelo, temperatura e limites próprios. */
export type PerfilId = 'promotor' | 'testemunha' | 'juiz' | 'jurados' | 'avaliador';

export type MensagemLlm = { papel: 'usuario' | 'assistente'; texto: string };

export type PedidoLlm<S extends z.ZodType, P extends string = PerfilId> = {
  perfil: P;
  nivel: Nivel;
  /** ex.: 'promotor.v1' */
  promptVersao: string;
  /** Regras + visão do caso daquele papel. Vem primeiro, para o cache. */
  sistemaEstavel: string;
  /** O que muda a cada chamada. */
  sistemaVariavel?: string;
  mensagens: MensagemLlm[];
  /** Schema Zod da resposta (em gerarSegmentos, de cada segmento). */
  saida: S;
  sessaoId?: string;
  /** Liga desvios anotados depois (ex.: marcador fora do lugar) ao LlmCall desta chamada. */
  correlacao?: string;
};

export type UsoTokens = { entrada: number; saida: number; cacheLeitura: number; cacheEscrita: number };

export type RespostaLlm<T> = {
  dado: T;
  /** 'anthropic:claude-haiku-5-5' */
  modelo: string;
  uso: UsoTokens;
  latenciaMs: number;
  custoUsd: number;
};

/** O único contrato que os agentes conhecem. Nenhum agente sabe quem responde. */
export interface LlmPorta<P extends string = PerfilId> {
  gerarObjeto<S extends z.ZodType>(p: PedidoLlm<S, P>): Promise<RespostaLlm<z.infer<S>>>;
  gerarSegmentos<S extends z.ZodType>(p: PedidoLlm<S, P>): AsyncIterable<z.infer<S>>;
  /** Registra um desvio no LlmCall da chamada com essa correlação. */
  anotar(correlacao: string, desvio: string): void;
}
