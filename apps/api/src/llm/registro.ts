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
  /** Só no stream: do comando ao 1º segmento válido. */
  latenciaPrimeiroSegmentoMs?: number;
  custoUsd: number;
  sucesso: boolean;
  erro?: string;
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
