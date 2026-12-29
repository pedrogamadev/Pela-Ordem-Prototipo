import type {
  CasoDoAluno,
  CasoResumo,
  ComandoDoAluno,
  EventoPublico,
  Hora,
  Nivel,
  PrologoDoAluno,
  ResultadoDaPartida,
  Saude,
  SessaoCriada,
  Situacao,
} from '@pela-ordem/contracts';

/** PERDIDA: o servidor respondeu que a partida não existe mais (foi reiniciado, por exemplo). */
export type Conexao = 'CONECTANDO' | 'CONECTADA' | 'RECONECTANDO' | 'PERDIDA';

export type Ouvinte = {
  aoEvento: (ev: EventoPublico) => void;
  aoHora: (hora: Hora) => void;
  aoSituacao: (situacao: Situacao) => void;
  aoConexao: (conexao: Conexao) => void;
};

/**
 * Tudo o que a tela pede ao servidor passa por aqui. Os componentes só conhecem o store; o store só conhece
 * esta interface. No M6, o token e o stream com cabeçalho entram noutra implementação.
 */
export interface PortaDoServidor {
  saude(): Promise<Saude>;
  listarCasos(): Promise<CasoResumo[]>;
  /** As cenas de antes da dificuldade. */
  abrirPrologo(casoId: string): Promise<PrologoDoAluno>;
  abrirCaso(casoId: string, nivel: Nivel): Promise<CasoDoAluno>;
  criarSessao(casoId: string, nivel: Nivel): Promise<SessaoCriada>;
  enviar(sessaoId: string, comando: ComandoDoAluno): Promise<void>;
  resultado(sessaoId: string): Promise<ResultadoDaPartida>;
  abandonar(sessaoId: string): Promise<void>;
  /** Recebe a ata ao vivo, com reconexão. Devolve como parar. */
  acompanhar(sessaoId: string, ouvinte: Ouvinte): () => void;
}

export class ErroDoServidor extends Error {
  constructor(
    /** 0 = a resposta nem chegou. */
    readonly status: number,
    readonly codigo: string,
    mensagem: string,
  ) {
    super(mensagem);
    this.name = 'ErroDoServidor';
  }
}

export const mensagemDoErro = (e: unknown) =>
  e instanceof ErroDoServidor ? e.message : 'Algo deu errado na tela. Recarregue a página.';
