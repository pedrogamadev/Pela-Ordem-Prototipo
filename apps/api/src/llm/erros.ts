export type TipoErroLlm =
  'JSON_INVALIDO' | 'LIMITE_DE_CHAMADAS' | 'PERFIL_DESCONHECIDO' | 'PROVEDOR_DESCONHECIDO' | 'PROVEDOR';

export class ErroLlm extends Error {
  constructor(
    readonly tipo: TipoErroLlm,
    mensagem: string,
  ) {
    super(mensagem);
    this.name = 'ErroLlm';
  }
}
