export type TipoErroLlm =
  | 'JSON_INVALIDO'
  | 'LIMITE_DE_CHAMADAS'
  | 'ORCAMENTO_ESGOTADO'
  | 'SESSAO_ENCERRADA'
  | 'PERFIL_DESCONHECIDO'
  | 'PROVEDOR_DESCONHECIDO'
  | 'ENTRADA_ACIMA_DA_FAIXA'
  | 'STREAM_INTERROMPIDO'
  | 'PROVEDOR';

export class ErroLlm extends Error {
  constructor(
    readonly tipo: TipoErroLlm,
    mensagem: string,
    /** Em STREAM_INTERROMPIDO: quantos segmentos já tinham saído. */
    readonly segmentosLiberados = 0,
  ) {
    super(mensagem);
    this.name = 'ErroLlm';
  }

  /** Erros que encerram a partida: continuar com saída de reserva esconderia o problema. */
  get fatal(): boolean {
    return (
      this.tipo === 'ORCAMENTO_ESGOTADO' ||
      this.tipo === 'LIMITE_DE_CHAMADAS' ||
      this.tipo === 'SESSAO_ENCERRADA'
    );
  }
}

export function ehFatal(e: unknown): e is ErroLlm {
  return e instanceof ErroLlm && e.fatal;
}
