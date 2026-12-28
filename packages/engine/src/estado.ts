import type {
  Alegacao,
  Autor,
  FaseId,
  Nivel,
  Participante,
  TipoIntervencao,
  Veredito,
  VotosDoJuri,
} from '@pela-ordem/contracts';

export type LinhaDaAta = {
  seq: number;
  autor: Autor;
  fase: FaseId;
  /** Sempre vazia no navegador: o evento público não leva as alegações. */
  alegacoes: Alegacao[];
};

export type IntervencaoRegistrada = {
  seq: number;
  intervencao: TipoIntervencao;
  linhaContestadaSeq: number;
  /** Até quando a defesa pode fundamentar. */
  prazoFundamentacaoEm: number;
  fundamentada: boolean;
  decidida: boolean;
};

export type Estado = {
  status: 'NAO_INICIADA' | 'EM_ANDAMENTO' | 'ENCERRADA';
  /** No navegador só vêm o caso e o nível: o resto não está no evento público. */
  sessao: {
    casoId: string;
    nivel: Nivel;
    casoVersao?: number;
    casoHash?: string;
    semente?: number;
    ritoVersao?: string;
  } | null;
  fase: FaseId | null;
  fasesOcorridas: FaseId[];
  prazoEm: number | null;
  comAPalavra: Participante | null;
  /** Fala pausada por uma intervenção ainda sem decisão. */
  pausa: { desde: number; intervencaoSeq: number } | null;
  /** A fala terminou, e o outro lado pode intervir até esta hora. Na pausa não conta: a retomada reabre. */
  encerraEm: number | null;
  perguntas: number;
  linhas: Record<number, LinhaDaAta>;
  intervencoes: Record<number, IntervencaoRegistrada>;
  armadilhasPontuadas: string[];
  pontos: number;
  votos: VotosDoJuri | null;
  veredito: Veredito | null;
  ultimoSeq: number;
};

export function estadoInicial(): Estado {
  return {
    status: 'NAO_INICIADA',
    sessao: null,
    fase: null,
    fasesOcorridas: [],
    prazoEm: null,
    comAPalavra: null,
    pausa: null,
    encerraEm: null,
    perguntas: 0,
    linhas: {},
    intervencoes: {},
    armadilhasPontuadas: [],
    pontos: 0,
    votos: null,
    veredito: null,
    ultimoSeq: 0,
  };
}
