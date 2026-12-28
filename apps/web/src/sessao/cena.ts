import type { Autor, EventoPublico } from '@pela-ordem/contracts';
import type { Estado } from '@pela-ordem/engine';
import { itensDaAta, type LinhaDaAta } from './ata.ts';

export type Cena = {
  /** Quem está com a palavra agora, contando a pausa: na intervenção ela passa pela defesa e pelo juiz. */
  falando: Autor | null;
  /** Ao lado da defesa: a testemunha na inquirição, o réu no resto. */
  convidado: 'TESTEMUNHA' | 'REU';
  /** A fala atual do juiz, inclusive a decisão. Some depois que outros falam por cima. */
  juiz: LinhaDaAta | null;
  /** O balão do meio: a última fala do promotor, da testemunha ou da defesa, conforme a fase. */
  balao: LinhaDaAta | null;
  /** Na inquirição, a pergunta que o balão responde. */
  pergunta: string | null;
};

/** A acusação retoma na mesma hora em que o juiz decide. A decisão fica à vista por mais estas falas. */
const FALAS_ATE_O_JUIZ_SUMIR = 2;

const DONO_DO_BALAO: Partial<Record<string, Autor>> = {
  INQUIRICAO: 'TESTEMUNHA',
  ACUSACAO: 'PROMOTOR',
  DEFESA: 'DEFESA',
};

export function cenaAtual(eventos: readonly EventoPublico[], estado: Estado): Cena {
  const itens = itensDaAta(eventos);
  const daFase = itens
    .slice(itens.findLastIndex((i) => i.tipo === 'FASE') + 1)
    .flatMap((i) => (i.tipo === 'LINHA' ? [i] : []));
  const doJuiz = itens.findLastIndex((i) => i.tipo === 'LINHA' && i.autor === 'JUIZ');
  const juiz = itens[doJuiz]?.tipo === 'LINHA' ? itens[doJuiz] : null;
  const depoisDoJuiz = itens.slice(doJuiz + 1);
  // O anúncio da fase vem antes dela, por isso a fase nova não apaga a fala do juiz. A decisão, sim.
  const juizAVista =
    depoisDoJuiz.filter((i) => i.tipo === 'LINHA').length <= FALAS_ATE_O_JUIZ_SUMIR &&
    depoisDoJuiz.filter((i) => i.tipo === 'FASE').length <= (juiz?.decisao ? 0 : 1);
  const dono = DONO_DO_BALAO[estado.fase ?? ''];
  const pergunta = daFase.findLast((l) => l.autor === 'DEFESA');
  const resposta = daFase.findLast((l) => l.autor === dono);
  // Pergunta nova sem resposta: o balão espera, em vez de mostrar a resposta da pergunta anterior.
  const esperando = estado.fase === 'INQUIRICAO' && (pergunta?.seq ?? 0) > (resposta?.seq ?? 0);
  return {
    falando: quemFala(estado),
    convidado: estado.fase === 'INQUIRICAO' ? 'TESTEMUNHA' : 'REU',
    juiz: juizAVista ? juiz : null,
    balao: esperando ? null : (resposta ?? null),
    pergunta: estado.fase === 'INQUIRICAO' ? (pergunta?.texto ?? null) : null,
  };
}

function quemFala(estado: Estado): Autor | null {
  if (estado.pausa) return estado.intervencoes[estado.pausa.intervencaoSeq]?.fundamentada ? 'JUIZ' : 'DEFESA';
  if (estado.comAPalavra === 'ACUSACAO') return estado.encerraEm === null ? 'PROMOTOR' : null;
  return estado.comAPalavra;
}

/** A faixa do topo: de quem é a vez e o que dá para fazer agora. */
export function avisoDaVez(estado: Estado): { texto: string; minhaVez: boolean } {
  const vez = (texto: string) => ({ texto, minhaVez: true });
  const espera = (texto: string) => ({ texto, minhaVez: false });
  if (estado.pausa)
    return quemFala(estado) === 'DEFESA'
      ? vez('Sua vez · a fala da acusação parou. Explique o pedido ao juiz antes de o tempo acabar.')
      : espera('O juiz está decidindo o seu pedido · aguarde.');
  switch (estado.fase) {
    case 'INQUIRICAO':
      return estado.comAPalavra === 'TESTEMUNHA'
        ? espera('A testemunha está respondendo · aguarde.')
        : vez('Sua vez · pergunte à testemunha ou encerre a inquirição.');
    case 'ACUSACAO':
      return estado.encerraEm === null
        ? espera('O promotor está com a palavra · conteste na hora a linha que estiver errada.')
        : vez('O promotor terminou · é a última chance de contestar uma linha antes da sua defesa.');
    case 'DEFESA':
      return vez('Sua vez · fale aos jurados. Você pode enviar a defesa em vários trechos.');
    case 'QUESITOS':
    case 'ENCERRADA':
      return espera('Os jurados estão votando os quesitos.');
    default:
      return espera('O juiz está abrindo a sessão.');
  }
}
