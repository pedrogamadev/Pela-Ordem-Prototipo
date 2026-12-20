/** O tempo é do servidor. O motor recebe `agora`; o orquestrador espera pelo relógio. */
export interface Relogio {
  agora(): number;
  esperar(ms: number): Promise<void>;
}

/** Relógio de parede, com aceleração: velocidade 20 faz 1 minuto de jogo passar em 3 segundos. */
export class RelogioReal implements Relogio {
  private readonly inicioReal = Date.now();
  constructor(private readonly velocidade = 1) {
    if (velocidade <= 0) throw new Error('velocidade precisa ser positiva');
  }
  agora(): number {
    return this.inicioReal + (Date.now() - this.inicioReal) * this.velocidade;
  }
  esperar(ms: number): Promise<void> {
    return new Promise((r) => setTimeout(r, Math.max(0, ms / this.velocidade)));
  }
}

/** Relógio virtual: esperar só avança o ponteiro. Para testes, evals e partidas roteirizadas. */
export class RelogioVirtual implements Relogio {
  constructor(private t = 1_700_000_000_000) {}
  agora(): number {
    return this.t;
  }
  async esperar(ms: number): Promise<void> {
    this.t += Math.max(0, ms);
    await new Promise((r) => setImmediate(r));
  }
}

/** Espera de verdade, fora do relógio do jogo (para reconferir estado sem mexer no tempo virtual). */
export const pausaReal = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
