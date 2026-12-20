/** Orçamento em memória por processo. Ao atingir, a próxima chamada falha com erro claro. */
export class Orcamento {
  gastoUsd = 0;
  constructor(readonly limiteUsd: number) {
    if (!Number.isFinite(limiteUsd) || limiteUsd < 0) throw new Error(`orçamento inválido: ${limiteUsd}`);
  }
  /** Cabe mais uma chamada com este custo estimado? Gasto que já atingiu o teto bloqueia qualquer chamada. */
  cabe(estimadoUsd: number): boolean {
    return this.gastoUsd < this.limiteUsd && this.gastoUsd + estimadoUsd <= this.limiteUsd;
  }
  somar(custoUsd: number): void {
    this.gastoUsd += custoUsd;
  }
}

export function orcamentoDoAmbiente(): number {
  const bruto = process.env.ORCAMENTO_DIARIO_USD?.trim();
  if (!bruto) return 5;
  const valor = Number(bruto);
  if (!Number.isFinite(valor) || valor < 0) throw new Error(`ORCAMENTO_DIARIO_USD inválido: ${bruto}`);
  return valor;
}
