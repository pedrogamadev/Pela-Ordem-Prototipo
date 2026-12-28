import type { MotivoParada } from './provedores/tipos.ts';

/** Uma chamada de IA. Espelha a tabela LlmCall (ARQUITETURA.md, seção 12) e soma métricas do stream. */
export type LlmCall = {
  id: string;
  sessaoId?: string;
  perfil: string;
  provedor: string;
  modelo: string;
  promptVersao: string;
  tokensEntrada: number;
  tokensSaida: number;
  tokensCacheLeitura: number;
  tokensCacheEscrita: number;
  latenciaMs: number;
  /** Só no stream: do comando ao 1º texto recebido. */
  latenciaPrimeiroTokenMs?: number;
  /** Só no stream: do comando ao 1º segmento válido. */
  latenciaPrimeiroSegmentoMs?: number;
  custoUsd: number;
  sucesso: boolean;
  erro?: string;
  /** O motivo que o provedor deu para recusar o pedido ou a resposta. */
  bloqueio?: string;
  /** Por que o modelo parou. Ausente quando a resposta não chegou ao fim. `max_tokens` = resposta cortada. */
  motivoParada?: MotivoParada;
  /** O stream caiu ou foi cancelado: entrada informada pelo provedor, saída estimada pelo texto recebido. */
  usoParcial?: boolean;
  /** 1 = primeira tentativa no modelo. */
  tentativa: number;
  /** A chamada foi para o modelo reserva do perfil. */
  reserva?: boolean;
  /** Só no stream. */
  segmentosValidos?: number;
  linhasInvalidas?: number;
  desvios: string[];
  correlacao?: string;
  criadoEm: number;
};

export const foiCortada = (c: LlmCall) => c.motivoParada === 'max_tokens';

/** Registro em memória. Na API (M5) vira a tabela LlmCall. */
export class RegistroLlm {
  readonly chamadas: LlmCall[] = [];

  registrar(c: LlmCall): void {
    this.chamadas.push(c);
  }

  anotar(correlacao: string, desvio: string): void {
    const alvo = [...this.chamadas].reverse().find((c) => c.correlacao === correlacao);
    if (alvo) alvo.desvios.push(desvio);
  }

  daSessao(sessaoId: string): LlmCall[] {
    return this.chamadas.filter((c) => c.sessaoId === sessaoId);
  }

  custoTotal(filtro: (c: LlmCall) => boolean = () => true): number {
    return this.chamadas.filter(filtro).reduce((s, c) => s + c.custoUsd, 0);
  }
}
