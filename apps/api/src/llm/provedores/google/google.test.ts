import { describe, expect, it } from 'vitest';
import { ErroProvedor } from '../erros.ts';
import type { PedacoStream, RequisicaoNormalizada } from '../tipos.ts';
import { ProvedorGoogle } from './google.ts';
import { adaptarSchema } from './schema.ts';

const CHAVE_FALSA = 'chave-falsa-de-teste';

type Enviado = { url: string; corpo: Record<string, unknown>; cabecalhos: Headers };

/** Provedor com fetch simulado: confere o que sai e devolve respostas montadas à mão. Sem rede. */
function simulado(responder: (sinal: AbortSignal | null | undefined) => Response | Promise<Response>) {
  const enviados: Enviado[] = [];
  const provedor = new ProvedorGoogle({
    apiKey: CHAVE_FALSA,
    fetch: (async (url: string | URL | Request, init?: RequestInit) => {
      enviados.push({
        url: String(url),
        corpo: JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>,
        cabecalhos: new Headers(init?.headers),
      });
      return responder(init?.signal);
    }) as typeof fetch,
  });
  return { provedor, enviados };
}

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

const pedaco = (texto: string, extra: Record<string, unknown> = {}, finishReason?: string) => ({
  candidates: [
    { content: { role: 'model', parts: [{ text: texto }] }, ...(finishReason ? { finishReason } : {}) },
  ],
  usageMetadata: { promptTokenCount: 900, cachedContentTokenCount: 800, candidatesTokenCount: 30, ...extra },
});

/** SSE com os pedaços dados. Com `cai`, a conexão morre depois do último. */
const sse = (pedacos: unknown[], cai = false) => {
  const partes = pedacos.map((p) => `data: ${JSON.stringify(p)}\n\n`);
  return new Response(
    new ReadableStream<Uint8Array>({
      pull(c) {
        const parte = partes.shift();
        if (parte) c.enqueue(new TextEncoder().encode(parte));
        else if (cai) c.error(new Error('socket fechado'));
        else c.close();
      },
    }),
    { status: 200, headers: { 'content-type': 'text/event-stream' } },
  );
};

const req = (extra: Partial<RequisicaoNormalizada> = {}): RequisicaoNormalizada => ({
  modelo: 'gemini-3.5-flash-lite',
  temperatura: 0.6,
  maxTokens: 400,
  sistemaEstavel: 'REGRAS + VISÃO',
  sistemaVariavel: 'VARIÁVEL',
  mensagens: [{ papel: 'usuario', texto: 'Pergunta' }],
  cache: false,
  timeoutMs: 15_000,
  ...extra,
});

const erroDe = async (p: Promise<unknown>) => {
  const e = await p.catch((x: unknown) => x);
  expect(e).toBeInstanceOf(ErroProvedor);
  return e as ErroProvedor;
};

async function ler(provedor: ProvedorGoogle, extra: Partial<RequisicaoNormalizada> = {}) {
  const pedacos: PedacoStream[] = [];
  let erro: unknown = null;
  try {
    for await (const x of provedor.stream(req(extra))) pedacos.push(x);
  } catch (e) {
    erro = e;
  }
  return { pedacos, erro: erro as ErroProvedor | null };
}

describe('adaptador google com fetch simulado', () => {
  it('monta o pedido: sistema em ordem, pensamento mínimo com folga, sem temperature, chave só no cabeçalho', async () => {
    const { provedor, enviados } = simulado(() => json(pedaco('ok', {}, 'STOP')));
    await provedor.gerar(req());
    await provedor.gerar(req({ modelo: 'gemini-3.8-flash' }));
    const { url, corpo, cabecalhos } = enviados[0] as Enviado;
    expect(url).toMatch(/\/models\/gemini-3\.5-flash-lite:generateContent$/);
    expect(url).not.toContain(CHAVE_FALSA);
    expect(cabecalhos.get('x-goog-api-key')).toBe(CHAVE_FALSA);
    expect(corpo.systemInstruction).toMatchObject({
      parts: [{ text: 'REGRAS + VISÃO' }, { text: 'VARIÁVEL' }],
    });
    expect(corpo.contents).toEqual([{ role: 'user', parts: [{ text: 'Pergunta' }] }]);
    expect(corpo.generationConfig).toEqual({
      maxOutputTokens: 400 + (provedor.capacidades.tokensParaPensar ?? 0),
      thinkingConfig: { thinkingLevel: 'MINIMAL' },
    });
    expect(enviados[1]?.corpo.generationConfig).toMatchObject({ thinkingConfig: { thinkingLevel: 'LOW' } });
  });

  it('saída estruturada: só palavras aceitas pela API, com a ordem dos campos gravada', async () => {
    const { provedor, enviados } = simulado(() => json(pedaco('{}', {}, 'STOP')));
    await provedor.gerar(
      req({
        jsonSchema: {
          $schema: 'https://json-schema.org/draft/2020-12/schema',
          type: 'object',
          properties: { motivo: { type: 'string', minLength: 1 }, decisao: { enum: ['DEFERIDA'] } },
          required: ['motivo', 'decisao'],
          additionalProperties: false,
        },
      }),
    );
    expect(enviados[0]?.corpo.generationConfig).toMatchObject({
      responseMimeType: 'application/json',
      responseJsonSchema: {
        type: 'object',
        properties: { motivo: { type: 'string' }, decisao: { enum: ['DEFERIDA'] } },
        required: ['motivo', 'decisao'],
        additionalProperties: false,
        propertyOrdering: ['motivo', 'decisao'],
      },
    });
  });

  it('campo com nome de palavra-chave não é confundido com ela', () => {
    expect(
      adaptarSchema({ type: 'object', properties: { minLength: { type: 'string', minLength: 2 } } }),
    ).toEqual({
      type: 'object',
      properties: { minLength: { type: 'string' } },
      propertyOrdering: ['minLength'],
    });
  });

  it('uso: tira o cache da entrada, soma o pensamento na saída e não devolve o pensamento como texto', async () => {
    const { provedor } = simulado(() =>
      json({
        candidates: [
          {
            content: { parts: [{ text: 'pensando', thought: true }, { text: 'Sim.' }] },
            finishReason: 'STOP',
          },
        ],
        usageMetadata: {
          promptTokenCount: 900,
          cachedContentTokenCount: 800,
          candidatesTokenCount: 30,
          thoughtsTokenCount: 70,
        },
      }),
    );
    expect(await provedor.gerar(req())).toEqual({
      texto: 'Sim.',
      uso: { entrada: 100, saida: 100, cacheLeitura: 800, cacheEscrita: 0 },
      parada: 'fim',
    });
  });

  it('corte por MAX_TOKENS chega como motivo de parada', async () => {
    const { provedor } = simulado(() => json(pedaco('{"fala":"Si', {}, 'MAX_TOKENS')));
    expect((await provedor.gerar(req())).parada).toBe('max_tokens');
  });

  it('pedido bloqueado e resposta parada por segurança viram recusa', async () => {
    const bloqueado = simulado(() => json({ promptFeedback: { blockReason: 'PROHIBITED_CONTENT' } }));
    expect(await erroDe(bloqueado.provedor.gerar(req()))).toMatchObject({
      tipo: 'recusa',
      detalhes: { bloqueio: 'PROHIBITED_CONTENT' },
    });
    const parado = simulado(() => json(pedaco('', {}, 'SAFETY')));
    expect(await erroDe(parado.provedor.gerar(req()))).toMatchObject({
      tipo: 'recusa',
      detalhes: { bloqueio: 'SAFETY' },
    });
  });

  it('traduz os erros da API, mostra só a explicação e nunca a chave', async () => {
    const casos: [number, string, ErroProvedor['tipo'], boolean][] = [
      [429, 'You exceeded your current quota', 'limite', true],
      [503, 'The model is overloaded', 'servidor', true],
      [504, 'Deadline exceeded', 'timeout', true],
      [400, 'API key not valid. Please pass a valid API key.', 'autenticacao', false],
      [401, 'The API key is missing', 'autenticacao', false],
      [403, `Permission denied for ${CHAVE_FALSA}`, 'autenticacao', false],
      [404, 'model not found', 'requisicao', false],
    ];
    for (const [status, message, tipo, repetivel] of casos) {
      const { provedor, enviados } = simulado(() => json({ error: { code: status, message } }, status));
      const erro = await erroDe(provedor.gerar(req()));
      expect([status, erro.tipo, erro.repetivel]).toEqual([status, tipo, repetivel]);
      expect(erro.message).not.toContain('{');
      expect(erro.message).not.toContain(CHAVE_FALSA);
      // As retentativas são do LlmServico: o SDK não pode repetir por conta própria.
      expect(enviados).toHaveLength(1);
    }
  });

  it('separa o 429 por minuto, com a espera pedida, do 429 do dia', async () => {
    const corpo = (quotaId: string, retryDelay?: string) => ({
      error: {
        code: 429,
        status: 'RESOURCE_EXHAUSTED',
        message: 'You exceeded your current quota.',
        details: [
          { '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaId }] },
          ...(retryDelay ? [{ '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay }] : []),
        ],
      },
    });
    const casos: [unknown, ErroProvedor['tipo'], number | undefined][] = [
      [corpo('GenerateRequestsPerMinutePerProjectPerModel-FreeTier', '21.4s'), 'limite', 21_400],
      [corpo('GenerateRequestsPerMinutePerProjectPerModel-FreeTier'), 'limite', 30_000],
      [corpo('GenerateRequestsPerDayPerProjectPerModel-FreeTier', '21s'), 'cota', undefined],
      [corpo('OutraCota', '3600s'), 'cota', undefined],
      [{ error: { code: 'quota_exceeded', message: 'daily quota' } }, 'cota', undefined],
      [{ error: { code: 'rate_limit_exceeded', message: 'slow down' } }, 'limite', 30_000],
    ];
    for (const [resposta, tipo, esperaMs] of casos) {
      const erro = await erroDe(simulado(() => json(resposta, 429)).provedor.gerar(req()));
      expect([erro.tipo, erro.detalhes.esperaMs]).toEqual([tipo, esperaMs]);
    }
  });

  it('estourar o prazo vira timeout', async () => {
    const { provedor } = simulado(
      (sinal) =>
        new Promise((_, falhou) => {
          sinal?.addEventListener('abort', () => falhou(new DOMException('Aborted', 'AbortError')));
        }),
    );
    expect((await erroDe(provedor.gerar(req({ timeoutMs: 5 })))).tipo).toBe('timeout');
  });

  it('stream: uso antes do texto e um único fim, com o uso final', async () => {
    const { provedor, enviados } = simulado(() =>
      sse([
        pedaco('{"texto":"A",', { candidatesTokenCount: 5 }),
        pedaco('"emocao":"neutro"}\n', { candidatesTokenCount: 12 }, 'STOP'),
      ]),
    );
    const { pedacos, erro } = await ler(provedor);
    expect(erro).toBeNull();
    expect(enviados[0]?.url).toContain(':streamGenerateContent');
    expect(pedacos.map((x) => x.tipo)).toEqual(['uso', 'texto', 'uso', 'texto', 'fim']);
    expect(pedacos.map((x) => (x.tipo === 'texto' ? x.texto : '')).join('')).toBe(
      '{"texto":"A","emocao":"neutro"}\n',
    );
    expect(pedacos.at(-1)).toEqual({
      tipo: 'fim',
      uso: { entrada: 100, saida: 12, cacheLeitura: 800, cacheEscrita: 0 },
      parada: 'fim',
    });
  });

  it('stream: erro que a API devolve fora de application/json é entendido do mesmo jeito', async () => {
    const corpo = { error: { code: 400, message: 'API key not valid. Please pass a valid API key.' } };
    const { provedor } = simulado(
      () =>
        new Response(JSON.stringify(corpo, null, 2), {
          status: 400,
          headers: { 'content-type': 'text/event-stream' },
        }),
    );
    const { erro } = await ler(provedor);
    expect(erro?.tipo).toBe('autenticacao');
    expect(erro?.message).toContain('(400): API key not valid.');
    expect(erro?.message).not.toContain('{');
  });

  it('stream: erro no meio da fala chega com o tipo certo', async () => {
    const { provedor } = simulado(() =>
      sse([pedaco('{"texto":'), { error: { code: 503, status: 'UNAVAILABLE', message: 'overloaded' } }]),
    );
    const { erro } = await ler(provedor);
    expect(erro?.tipo).toBe('servidor');
    expect(erro?.message).toBe('Gemini sobrecarregado (503): overloaded');
    // Meio segundo, a espera padrão do serviço, não basta para a sobrecarga passar.
    expect(erro?.detalhes.esperaMs).toBeGreaterThanOrEqual(3_000);
  });

  it('stream que cai, ou que fecha sem motivo de parada, é falha de conexão, não fim', async () => {
    for (const cai of [true, false]) {
      const { pedacos, erro } = await ler(simulado(() => sse([pedaco('{"texto":')], cai)).provedor);
      expect(erro?.tipo).toBe('conexao');
      expect(pedacos.map((x) => x.tipo)).toEqual(['uso', 'texto']);
    }
  });

  it('stream: quem para de ler antes do fim fecha a conexão', async () => {
    let sinal: AbortSignal | null | undefined;
    const { provedor } = simulado((s) => {
      sinal = s;
      return sse([pedaco('a'), pedaco('b'), pedaco('c', {}, 'STOP')]);
    });
    for await (const x of provedor.stream(req())) if (x.tipo === 'texto') break;
    expect(sinal?.aborted).toBe(true);
  });
});
