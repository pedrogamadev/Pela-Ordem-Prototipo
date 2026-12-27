/** O tempo é do servidor. O motor recebe `agora`; o orquestrador espera e agenda pelo relógio. */
export interface Relogio {
  agora(): number;
  esperar(ms: number): Promise<void>;
  /** Chama `fn` quando o relógio do jogo chegar em `quando`. Devolve como cancelar. */
  agendar(quando: number, fn: () => void): () => void;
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
  agendar(quando: number, fn: () => void): () => void {
    const t = setTimeout(fn, Math.max(0, Math.ceil((quando - this.agora()) / this.velocidade)));
    return () => clearTimeout(t);
  }
}

/**
 * Relógio virtual, para testes, evals e partidas roteirizadas: ninguém espera de verdade. Quem espera entra
 * numa fila, e o ponteiro pula para o próximo da fila, sempre na ordem do tempo do jogo. Assim a fala do
 * promotor, a reação do aluno e o prazo da fundamentação correm ao mesmo tempo, como no relógio real.
 */
export class RelogioVirtual implements Relogio {
  private readonly fila: { quando: number; fn: () => void }[] = [];
  private girando = false;
  constructor(private t = 1_700_000_000_000) {}
  agora(): number {
    return this.t;
  }
  esperar(ms: number): Promise<void> {
    return new Promise((r) => {
      this.agendar(this.t + Math.max(0, ms), r);
    });
  }
  agendar(quando: number, fn: () => void): () => void {
    const item = { quando: Math.max(quando, this.t), fn };
    // Mesmo instante: quem agendou primeiro sai primeiro.
    const i = this.fila.findIndex((x) => x.quando > item.quando);
    this.fila.splice(i < 0 ? this.fila.length : i, 0, item);
    this.girar();
    return () => {
      const j = this.fila.indexOf(item);
      if (j >= 0) this.fila.splice(j, 1);
    };
  }
  /** Um passo por volta do event loop, para que quem acordou reaja antes de o ponteiro andar de novo. */
  private girar(): void {
    if (this.girando) return;
    this.girando = true;
    setImmediate(() => {
      this.girando = false;
      const item = this.fila.shift();
      if (!item) return;
      this.t = item.quando;
      if (this.fila.length > 0) this.girar();
      item.fn();
    });
  }
}

/** Espera de verdade, fora do relógio do jogo (para reconferir estado sem mexer no tempo virtual). */
export const pausaReal = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
