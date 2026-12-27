import type { Nivel } from '@pela-ordem/contracts';
import type { PerfilId } from './porta.ts';

export type ConfigPerfil = {
  /** 'provedor:modelo' */
  modelo: string;
  porNivel?: Partial<Record<Nivel, string>>;
  /** Se o principal falhar depois das retentativas. */
  reserva?: string;
  /** Provedores que aceitam (o adaptador anthropic não envia: a API 2026-10-21 recusa temperature). */
  temperatura: number;
  maxTokens: number;
  timeoutMs: number;
  /**
   * Marca o bloco estável para cache. Só compensa onde há releitura na mesma partida (testemunha e juiz):
   * no perfil chamado uma vez por partida, a escrita de cache custa mais que a entrada normal e nunca é lida.
   */
  cache: boolean;
};

/** Trocar modelo é mudar uma linha. Ordem de resolução: LLM_<PERFIL> no ambiente → porNivel → modelo. */
export const PERFIS = {
  promotor: {
    modelo: 'anthropic:claude-sonnet-5-5',
    porNivel: { FACIL: 'anthropic:claude-haiku-5-5' },
    reserva: 'anthropic:claude-haiku-5-5',
    temperatura: 0.7,
    // Até 16 linhas de 35 palavras, em JSON, ficam perto de 1200 tokens: 2000 dá folga para a fala terminar.
    maxTokens: 2000,
    timeoutMs: 30_000,
    cache: false,
  },
  testemunha: {
    modelo: 'anthropic:claude-haiku-5-5',
    temperatura: 0.6,
    maxTokens: 400,
    timeoutMs: 15_000,
    cache: true,
  },
  juiz: {
    modelo: 'anthropic:claude-haiku-5-5',
    temperatura: 0.2,
    maxTokens: 300,
    timeoutMs: 15_000,
    cache: true,
  },
  jurados: {
    modelo: 'anthropic:claude-haiku-5-5',
    temperatura: 0.8,
    maxTokens: 1800,
    timeoutMs: 30_000,
    cache: false,
  },
  avaliador: {
    modelo: 'anthropic:claude-sonnet-5-5',
    temperatura: 0.2,
    maxTokens: 2000,
    timeoutMs: 60_000,
    cache: false,
  },
} satisfies Record<PerfilId, ConfigPerfil>;

/** LLM_PROMOTOR, LLM_JUIZ_EVAL... */
export function variavelDoPerfil(perfil: string): string {
  return `LLM_${perfil.toUpperCase().replaceAll('-', '_')}`;
}
