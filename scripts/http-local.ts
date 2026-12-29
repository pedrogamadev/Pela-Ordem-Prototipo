import type { IncomingMessage, ServerResponse } from 'node:http';

/** O básico de HTTP e SSE do servidor local, usado pelas rotas do jogo e pelas do painel. */

const LIMITE_DO_CORPO = 64 * 1024;

export class ErroHttp extends Error {
  constructor(
    readonly status: number,
    readonly codigo: string,
    mensagem: string,
  ) {
    super(mensagem);
  }
}

export function responder(res: ServerResponse, status: number, corpo?: unknown): void {
  if (corpo === undefined) {
    res.writeHead(status).end();
    return;
  }
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(corpo));
}

export function abrirSse(res: ServerResponse): void {
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store' });
  res.on('error', () => {});
}

export function escrever(
  res: ServerResponse,
  tipo: 'evento' | 'hora' | 'situacao' | 'retrato',
  dados: unknown,
  id?: number,
): void {
  res.write(`${id === undefined ? '' : `id: ${id}\n`}event: ${tipo}\ndata: ${JSON.stringify(dados)}\n\n`);
}

/** Corpo que não é JSON é recusado: assim um site aberto no navegador não consegue enviar comando sem CORS. */
export function exigirJson(req: IncomingMessage): void {
  const temCorpo =
    Number(req.headers['content-length'] ?? 0) > 0 || req.headers['transfer-encoding'] !== undefined;
  const tipo = req.headers['content-type']?.split(';')[0]?.trim().toLowerCase();
  if (temCorpo && tipo !== 'application/json')
    throw new ErroHttp(415, 'TIPO_DE_CONTEUDO', 'O corpo precisa ser application/json.');
}

export async function lerJson(req: IncomingMessage): Promise<unknown> {
  const pedacos: Buffer[] = [];
  let tamanho = 0;
  for await (const pedaco of req as AsyncIterable<Buffer>) {
    tamanho += pedaco.length;
    if (tamanho > LIMITE_DO_CORPO)
      throw new ErroHttp(413, 'CORPO_GRANDE', 'O texto enviado é grande demais.');
    pedacos.push(pedaco);
  }
  try {
    return JSON.parse(Buffer.concat(pedacos).toString('utf8'));
  } catch {
    throw new ErroHttp(400, 'JSON_INVALIDO', 'O corpo não é um JSON válido.');
  }
}
