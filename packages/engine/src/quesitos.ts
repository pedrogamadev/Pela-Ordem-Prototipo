import {
  JURADOS,
  type JuradoId,
  type Quesito,
  type SimNao,
  type Veredito,
  type VotosDoJuri,
} from '@pela-ordem/contracts';
import { embaralhar, gerador } from './aleatorio.ts';

export type ApuracaoQuesito = {
  quesito: Quesito;
  /** Ordem sorteada de abertura das cédulas. */
  ordem: JuradoId[];
  abertos: { jurado: JuradoId; voto: SimNao }[];
  resultado: SimNao;
};

export type Apuracao = {
  veredito: Veredito;
  quesitos: ApuracaoQuesito[];
};

const ORDEM_DOS_QUESITOS: Quesito[] = ['materialidade', 'autoria', 'absolve'];

/**
 * CPP, art. 483: os quesitos são votados em ordem fixa e a apuração de cada um para quando um lado chega a 4.
 * Os votos que sobram não são abertos (sigilo). Quem apura é o motor, nunca a IA.
 */
export function apurarQuesitos(votos: VotosDoJuri, semente: number, votosParaEncerrar = 4): Apuracao {
  const proximo = gerador(semente);
  const quesitos: ApuracaoQuesito[] = [];
  for (const quesito of ORDEM_DOS_QUESITOS) {
    const ordem = embaralhar(JURADOS, proximo);
    const abertos: ApuracaoQuesito['abertos'] = [];
    const placar = { SIM: 0, NAO: 0 };
    let resultado: SimNao | null = null;
    for (const jurado of ordem) {
      const voto = votos[jurado][quesito];
      abertos.push({ jurado, voto });
      placar[voto]++;
      if (placar[voto] >= votosParaEncerrar) {
        resultado = voto;
        break;
      }
    }
    if (!resultado) throw new Error('apuração sem maioria: o conselho precisa de 7 jurados');
    quesitos.push({ quesito, ordem, abertos, resultado });
    if (quesito === 'absolve') {
      return { veredito: resultado === 'SIM' ? 'ABSOLVIDO' : 'CONDENADO', quesitos };
    }
    // Materialidade ou autoria com maioria "não" absolve e encerra a votação (art. 483, § 1º).
    if (resultado === 'NAO') return { veredito: 'ABSOLVIDO', quesitos };
  }
  throw new Error('inalcançável');
}
