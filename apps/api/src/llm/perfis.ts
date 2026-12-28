import type { Nivel } from '@pela-ordem/contracts';
import type { PerfilId } from './porta.ts';

/**
 * Cada provedor tem um modelo de cada categoria (PROVEDORES_CONHECIDOS, em resolucao.ts). É o que deixa o jogo
 * inteiro trocar de IA por LLM_PROVEDOR, sem mexer nos perfis.
 */
export type Categoria = 'forte' | 'rapido';

export type ConfigPerfil = {
  /** Uma Categoria, ou 'provedor:modelo' para prender o perfil a um modelo, seja qual for o LLM_PROVEDOR. */
  modelo: string;
  porNivel?: Partial<Record<Nivel, string>>;
  /** Se o principal falhar depois das retentativas. Uma Categoria sai do mesmo provedor do principal. */
  reserva?: string;
  /** Só para provedores que aceitam: os modelos atuais da Anthropic e do Google não têm mais temperature. */
  temperatura: number;
  maxTokens: number;
  timeoutMs: number;
  /**
   * Marca o bloco estável para cache. Só compensa onde há releitura na mesma partida (testemunha e juiz):
   * no perfil chamado uma vez por partida, a escrita de cache custa mais que a entrada normal e nunca é lida.
   */
  cache: boolean;
};

/** Ordem de resolução: LLM_<PERFIL> no ambiente → porNivel → modelo. */
export const PERFIS = {
  promotor: {
    modelo: 'forte',
    porNivel: { FACIL: 'rapido' },
    reserva: 'rapido',
    temperatura: 0.7,
    // Até 16 linhas de 35 palavras, em JSON, ficam perto de 1200 tokens: 2000 dá folga para a fala terminar.
    maxTokens: 2000,
    timeoutMs: 30_000,
    cache: false,
  },
  testemunha: {
    modelo: 'rapido',
    temperatura: 0.6,
    maxTokens: 400,
    timeoutMs: 15_000,
    cache: true,
  },
  juiz: {
    modelo: 'rapido',
    temperatura: 0.2,
    maxTokens: 300,
    timeoutMs: 15_000,
    cache: true,
  },
  jurados: {
    modelo: 'rapido',
    // Sem os votos não há veredito: a falha aqui perderia a partida inteira.
    reserva: 'forte',
    temperatura: 0.8,
    maxTokens: 1800,
    timeoutMs: 30_000,
    cache: false,
  },
  avaliador: {
    modelo: 'forte',
    reserva: 'rapido',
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
