import type { ConversaComCliente } from '@pela-ordem/contracts';

/** Onde o aluno está na conversa com o cliente, antes dos autos. */
export type EstadoDaConversa = {
  /** Índice da fala em `cena`. Depois da última, fica nela. */
  fala: number;
  /** Índice da pergunta que está sendo respondida. */
  pergunta: number | null;
  /** As perguntas que já foram feitas, na ordem. */
  feitas: number[];
};

export const INICIO_DA_CONVERSA: EstadoDaConversa = { fala: 0, pergunta: null, feitas: [] };

export type FalaNaCena = Omit<ConversaComCliente['cena'][number], 'legenda'> & {
  legenda: string | undefined;
  /** A pergunta do aluno que esta fala responde. */
  pergunta: string | null;
};

/** A fala que está na tela agora. */
export function falaAtual({ cena, perguntas }: ConversaComCliente, e: EstadoDaConversa): FalaNaCena {
  const respondida = e.pergunta === null ? undefined : perguntas[e.pergunta];
  if (respondida)
    return {
      quem: 'CLIENTE',
      texto: respondida.resposta,
      cenario: respondida.cenario,
      legenda: undefined,
      pergunta: respondida.pergunta,
    };
  const fala = cena[Math.min(e.fala, cena.length - 1)];
  if (!fala) throw new Error('conversa sem falas');
  return { ...fala, legenda: fala.legenda, pergunta: null };
}

/** Ainda há fala da parte linear pela frente. */
export const temMaisFalas = ({ cena }: ConversaComCliente, e: EstadoDaConversa) => e.fala < cena.length - 1;

export const avancar = (c: ConversaComCliente, e: EstadoDaConversa): EstadoDaConversa =>
  temMaisFalas(c, e) ? { ...e, fala: e.fala + 1 } : e;

/** As perguntas só aparecem depois da última fala. Um caso pode não ter nenhuma. */
export const perguntasAbertas = (c: ConversaComCliente, e: EstadoDaConversa) =>
  temMaisFalas(c, e)
    ? []
    : c.perguntas.map((p, indice) => ({ indice, texto: p.pergunta, feita: e.feitas.includes(indice) }));

export function perguntar(c: ConversaComCliente, e: EstadoDaConversa, indice: number): EstadoDaConversa {
  if (temMaisFalas(c, e) || !c.perguntas[indice]) return e;
  return {
    ...e,
    pergunta: indice,
    feitas: e.feitas.includes(indice) ? e.feitas : [...e.feitas, indice],
  };
}
