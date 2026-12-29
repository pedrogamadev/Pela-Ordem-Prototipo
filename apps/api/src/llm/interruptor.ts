import type { ModoIa } from './fabrica.ts';
import type { PerfilId } from './porta.ts';

/**
 * Qual IA cada papel usa: a real ou as respostas gravadas. O serviço consulta a cada chamada, então a troca vale
 * da próxima em diante. A que está em curso termina, com as retentativas dela, na IA em que começou.
 */
export class InterruptorDeIa<P extends string = PerfilId> {
  private readonly modos: Map<P, ModoIa>;
  /** Por que a IA real não está disponível (falta a chave, por exemplo). Vazio = dá para ligar. */
  readonly impedimentos: readonly string[];

  constructor(papeis: readonly P[], inicial: ModoIa, problemas: readonly string[] = []) {
    this.modos = new Map(papeis.map((p) => [p, inicial]));
    // A mesma falta se repete em cada papel e nível: aqui basta uma vez.
    this.impedimentos = [...new Set(problemas.map((p) => p.replace(/^perfil [^:]+: /, '')))];
  }

  modoDe(papel: P): ModoIa {
    return this.modos.get(papel) ?? 'fake';
  }

  /** Sem papel, troca todos. */
  trocar(modo: ModoIa, papel?: P): void {
    if (modo === 'real' && this.impedimentos.length > 0)
      throw new Error(`IA real indisponível: ${this.impedimentos.join('; ')}`);
    for (const p of papel ? [papel] : this.modos.keys()) this.modos.set(p, modo);
  }

  get resumo(): ModoIa | 'mista' {
    const usados = new Set(this.modos.values());
    return usados.size > 1 ? 'mista' : ([...usados][0] ?? 'fake');
  }
}
