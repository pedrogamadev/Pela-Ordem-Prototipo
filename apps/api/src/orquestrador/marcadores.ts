import type { Alegacao, Emocao, ItemRoteiro, Segmento } from '@pela-ordem/contracts';

export type SegmentoFinal = {
  texto: string;
  emocao: Emocao;
  alegacoes: Alegacao[];
  destacar: boolean;
  /** Preenchido quando o segmento é a frase plantada de um marcador. */
  marcador?: string;
};

const MARCADOR = /\{\{\s*(T\d+)\s*\}\}/g;

/**
 * Troca o marcador {{T1}} pela frase cadastrada no roteiro. A frase sai exatamente como no caso e já nasce
 * ligada aos fatos que distorce. Desvios (marcador repetido, desconhecido, com texto em volta, ausente)
 * são anotados para o LlmCall.
 */
export class MontadorDeFala {
  private readonly usados = new Set<string>();
  private readonly porMarcador: Map<string, ItemRoteiro>;
  readonly desvios: string[] = [];

  constructor(
    private readonly itens: readonly ItemRoteiro[],
    private readonly destacar: boolean,
  ) {
    this.porMarcador = new Map(itens.map((i) => [i.marcador, i]));
  }

  plantado(item: ItemRoteiro): SegmentoFinal {
    return {
      texto: item.falaRoteirizada,
      emocao: item.emocao,
      alegacoes: item.fatoIds.map((fatoId) => ({
        fatoId,
        distorcida: item.tipo === 'DISTORCAO',
        armadilhaId: item.id,
      })),
      destacar: this.destacar,
      marcador: item.marcador,
    };
  }

  processar(seg: Segmento): SegmentoFinal[] {
    const saida: SegmentoFinal[] = [];
    let resto = 0;
    const comTexto = seg.texto.replace(MARCADOR, '').trim().length > 0;
    const livre = (texto: string) => {
      const t = texto.replace(/\{\{|\}\}/g, '').trim();
      if (t) saida.push({ texto: t, emocao: seg.emocao, alegacoes: [], destacar: false });
    };
    for (const m of seg.texto.matchAll(MARCADOR)) {
      livre(seg.texto.slice(resto, m.index));
      resto = (m.index ?? 0) + m[0].length;
      const marcador = m[1] ?? '';
      const item = this.porMarcador.get(marcador);
      if (!item) {
        this.desvios.push(`marcador desconhecido {{${marcador}}} removido`);
        continue;
      }
      if (this.usados.has(marcador)) {
        this.desvios.push(`marcador {{${marcador}}} repetido: só a 1ª ocorrência vale`);
        continue;
      }
      if (comTexto) this.desvios.push(`marcador {{${marcador}}} veio com texto em volta e foi separado`);
      this.usados.add(marcador);
      saida.push(this.plantado(item));
    }
    livre(seg.texto.slice(resto));
    return saida;
  }

  /** Frases dos marcadores que o promotor não escreveu. Entram na posição padrão. */
  faltantes(): SegmentoFinal[] {
    const faltam = this.itens.filter((i) => !this.usados.has(i.marcador));
    for (const i of faltam) {
      this.desvios.push(`marcador {{${i.marcador}}} ausente: inserido na posição padrão`);
      this.usados.add(i.marcador);
    }
    return faltam.map((i) => this.plantado(i));
  }
}

/** Posição padrão: antes dos 2 últimos segmentos ainda não liberados; sem fila, no fim. */
export function inserirNaPosicaoPadrao(fila: SegmentoFinal[], novos: SegmentoFinal[]): void {
  fila.splice(Math.max(0, fila.length - 2), 0, ...novos);
}

export function palavras(texto: string): number {
  return texto.trim().split(/\s+/).filter(Boolean).length;
}

/** Quanto tempo a frase leva para ser dita no ritmo do nível. */
export function duracaoDaFalaMs(texto: string, palavrasPorMinuto: number): number {
  return Math.round((palavras(texto) / palavrasPorMinuto) * 60_000);
}
