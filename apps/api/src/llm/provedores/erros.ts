/** Falha de provedor já normalizada: o serviço decide o que fazer sem conhecer o SDK. */
export type TipoFalhaProvedor =
  | 'limite' // 429
  | 'servidor' // 5xx, sobrecarga
  | 'timeout'
  | 'conexao'
  | 'requisicao' // 400, 404, 422: não adianta repetir
  | 'schema' // 400 por palavra-chave do JSON Schema
  | 'autenticacao' // 401, 403
  | 'recusa'; // o modelo recusou responder

const REPETIVEIS: ReadonlySet<TipoFalhaProvedor> = new Set(['limite', 'servidor', 'timeout', 'conexao']);

/** Formato das chaves de API (sk-<provedor>-...). Escrito sem o prefixo literal de nenhum provedor. */
export const PADRAO_DE_CHAVE = /\bsk-[a-z]+-[A-Za-z0-9_-]{8,}/g;

/** Tira qualquer coisa com cara de chave de uma mensagem de erro. A chave nunca aparece em log nem no LlmCall. */
export function semSegredos(texto: string): string {
  return texto
    .replace(PADRAO_DE_CHAVE, '[chave omitida]')
    .replace(/(x-api-key|x-goog-api-key|authorization)\s*[:=]\s*\S+/gi, '$1: [omitido]');
}

export class ErroProvedor extends Error {
  constructor(
    readonly tipo: TipoFalhaProvedor,
    mensagem: string,
    readonly status?: number,
    /** Em 'schema': a palavra-chave que a API recusou. */
    readonly palavraChave?: string,
  ) {
    super(semSegredos(mensagem));
    this.name = 'ErroProvedor';
  }

  get repetivel(): boolean {
    return REPETIVEIS.has(this.tipo);
  }
}
