import type { TipoIntervencao } from '@pela-ordem/contracts';
import { type Estado, podeIntervir, RITO_PROTOTIPO } from '@pela-ordem/engine';

export const INSTRUMENTOS = ['PELA_ORDEM', 'PROTESTO_EM_ATA'] as const satisfies readonly TipoIntervencao[];
export type Instrumento = (typeof INSTRUMENTOS)[number];

export type Acoes = {
  perguntar: boolean;
  encerrarInquiricao: boolean;
  /** Linhas que podem ser contestadas agora (seq) e com qual instrumento. */
  contestar: Record<number, Instrumento[]>;
  /** seq do pedido que espera a explicação. */
  explicar: number | null;
  falar: boolean;
  encerrarDefesa: boolean;
};

export const MAXIMO_DE_PERGUNTAS =
  RITO_PROTOTIPO.fases.find((f) => f.id === 'INQUIRICAO')?.maxPerguntas ?? Number.POSITIVE_INFINITY;

/**
 * O que o aluno pode fazer agora, só pelo estado. A tela mostra isto e nada mais. Quem decide de verdade é o
 * `decide` do servidor; o teste confere que os dois concordam em cada passo da partida.
 */
export function acoesPossiveis(estado: Estado): Acoes {
  const emJogo = estado.status === 'EM_ANDAMENTO';
  const minhaPalavra = emJogo && estado.comAPalavra === 'DEFESA';
  const inquirindo = minhaPalavra && estado.fase === 'INQUIRICAO';
  const defendendo = minhaPalavra && estado.fase === 'DEFESA';
  const pendente = estado.pausa ? estado.intervencoes[estado.pausa.intervencaoSeq] : undefined;
  return {
    perguntar: inquirindo && estado.perguntas < MAXIMO_DE_PERGUNTAS,
    encerrarInquiricao: inquirindo,
    contestar: emJogo && !estado.pausa ? linhasContestaveis(estado) : {},
    explicar: emJogo && pendente && !pendente.fundamentada && !pendente.decidida ? pendente.seq : null,
    falar: defendendo,
    encerrarDefesa: defendendo,
  };
}

function linhasContestaveis(estado: Estado): Record<number, Instrumento[]> {
  const saida: Record<number, Instrumento[]> = {};
  for (const linha of Object.values(estado.linhas)) {
    if (linha.autor !== 'PROMOTOR' || linha.fase !== estado.fase) continue;
    const livres = INSTRUMENTOS.filter(
      (intervencao) =>
        !podeIntervir(estado, RITO_PROTOTIPO, {
          tipo: 'PEDIR_INTERVENCAO',
          intervencao,
          linhaContestadaSeq: linha.seq,
        }) &&
        !Object.values(estado.intervencoes).some(
          (i) => i.linhaContestadaSeq === linha.seq && i.intervencao === intervencao,
        ),
    );
    if (livres.length > 0) saida[linha.seq] = livres;
  }
  return saida;
}
