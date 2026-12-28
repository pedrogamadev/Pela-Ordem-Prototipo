/**
 * Pedidos por minuto que cada modelo aceita, na camada gratuita do Gemini (painel do AI Studio, 28/12/2026).
 * Na camada paga o limite é maior: aumente aqui. Modelo fora da tabela não espera.
 */
export const PEDIDOS_POR_MINUTO: Record<string, number> = {
  'google:gemini-3.5-flash-lite': 15,
  'google:gemini-3.8-flash': 5,
};

/** Um minuto e uma folga, para a conta não bater com a do servidor no último instante. */
const JANELA_MS = 61_000;

/**
 * Fila por modelo: quem chega acima do limite espera a vez, em ordem de chegada. O limite é do projeto no
 * provedor, então a mesma fila vale para todas as partidas do processo.
 */
export class FilaPorModelo {
  private readonly inicios = new Map<string, number[]>();

  constructor(private readonly limites: Record<string, number> = PEDIDOS_POR_MINUTO) {}

  /** Reserva a próxima vaga do modelo e devolve quantos ms faltam para ela. */
  reservar(modelo: string, agora: number): number {
    const limite = this.limites[modelo];
    if (!limite) return 0;
    const ultimos = this.inicios.get(modelo) ?? [];
    const maisAntigo = ultimos.length < limite ? undefined : ultimos[0];
    const inicio = maisAntigo === undefined ? agora : Math.max(agora, maisAntigo + JANELA_MS);
    this.inicios.set(modelo, [...ultimos, inicio].slice(-limite));
    return inicio - agora;
  }
}
