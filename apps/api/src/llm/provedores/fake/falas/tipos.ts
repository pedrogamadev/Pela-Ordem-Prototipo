import type { Emocao, SimNao } from '@pela-ordem/contracts';

export type FalaGravada = { fala: string; emocao: Emocao };

/**
 * O que muda de um caso para outro na IA gravada. A regra de quando cada fala sai é comum e fica em
 * `respostas.ts`. As expressões são testadas no texto sem acento.
 */
export type FalasDoCaso = {
  /** `ficha.id` do caso. */
  casoId: string;
  /** Como estão no caso.json. O provedor descobre o caso achando um destes nomes na requisição. */
  reu: string;
  testemunha: string;
  inquiricao: {
    /** Vale a primeira que casar com a pergunta. */
    respostas: {
      quando: RegExp;
      resposta: FalaGravada;
      /** A testemunha colaborativa, do Fácil, responde isto no lugar. */
      seColaborativa?: FalaGravada;
    }[];
    semAssunto: FalaGravada;
  };
  /** Em ordem. Cada `MARCADOR` dá lugar ao próximo marcador do pedido, ou some se não houver mais. */
  acusacao: { texto: string; emocao: Emocao }[];
  juiz: {
    correcaoCerta: RegExp;
    aoDeferir: { motivo: string; fala: string };
  };
  jurados: {
    /** O que a defesa precisa dizer para ganhar mais um voto. */
    tese: RegExp;
    /** O voto na autoria de quem absolve: NAO quando a tese é "não foi ele". */
    autoriaDeQuemAbsolve: SimNao;
    opiniaoDeQuemAbsolve: string;
    opiniaoDeQuemCondena: string;
  };
};

export const MARCADOR = 'MARCADOR';
