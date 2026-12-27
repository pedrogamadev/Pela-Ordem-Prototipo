import { describe, expect, it } from 'vitest';
import { palavraRecusada, removerPalavras } from './schema.ts';

describe('adaptador anthropic: schema da saída estruturada', () => {
  const schema = {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    type: 'object',
    properties: {
      minimum: { type: 'string', minLength: 1 },
      nota: { anyOf: [{ type: 'integer', minimum: 0, maximum: 25 }, { type: 'null' }] },
      lista: { type: 'array', items: { type: 'integer', minimum: -1 }, maxItems: 3 },
    },
    required: ['minimum', 'nota', 'lista'],
    additionalProperties: false,
  };

  it('remove só as palavras-chave indicadas, em qualquer profundidade, e mantém campos com o mesmo nome', () => {
    const limpo = removerPalavras(
      schema,
      new Set(['minimum', 'maximum', 'minLength', 'maxItems']),
    ) as typeof schema;
    expect(limpo).not.toHaveProperty('$schema');
    expect(limpo.properties).toHaveProperty('minimum');
    expect(limpo.properties.minimum).toEqual({ type: 'string' });
    expect(limpo.properties.nota).toEqual({ anyOf: [{ type: 'integer' }, { type: 'null' }] });
    expect(limpo.properties.lista).toEqual({ type: 'array', items: { type: 'integer' } });
    expect(limpo.required).toEqual(['minimum', 'nota', 'lista']);
  });

  it('acha a palavra-chave recusada na mensagem de erro da API', () => {
    expect(palavraRecusada("output_config.format.schema: keyword 'maxItems' is not supported", schema)).toBe(
      'maxItems',
    );
    expect(palavraRecusada('messages: field required', schema)).toBeUndefined();
  });
});

import Anthropic from '@anthropic-ai/sdk';
import { ErroProvedor, semSegredos } from '../erros.ts';
import type { PedacoStream, RequisicaoNormalizada } from '../tipos.ts';
import { ProvedorAnthropic, paradaDe } from './anthropic.ts';

const CHAVE_FALSA = 'chave-falsa-de-teste';

/** Cliente com fetch simulado: confere o corpo enviado e devolve respostas montadas à mão. Sem rede. */
function clienteSimulado(responder: (corpo: Record<string, unknown>) => Response) {
  const enviados: Record<string, unknown>[] = [];
  const cliente = new Anthropic({
    apiKey: CHAVE_FALSA,
    maxRetries: 0,
    fetch: (async (_url: string, init?: RequestInit) => {
      const corpo = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      enviados.push(corpo);
      return responder(corpo);
    }) as unknown as typeof fetch,
  });
  return { cliente, enviados };
}

const mensagem = (texto: string, extra: Record<string, unknown> = {}) =>
  new Response(
    JSON.stringify({
      id: 'msg_1',
      type: 'message',
      role: 'assistant',
      model: 'claude-haiku-5-5',
      content: [{ type: 'text', text: texto }],
      stop_reason: 'end_turn',
      stop_sequence: null,
      usage: {
        input_tokens: 120,
        output_tokens: 30,
        cache_read_input_tokens: 800,
        cache_creation_input_tokens: 0,
      },
      ...extra,
    }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  );

const req = (extra: Partial<RequisicaoNormalizada> = {}): RequisicaoNormalizada => ({
  modelo: 'claude-haiku-5-5',
  temperatura: 0.6,
  maxTokens: 400,
  sistemaEstavel: 'REGRAS + VISÃO',
  sistemaVariavel: 'VARIÁVEL',
  mensagens: [{ papel: 'usuario', texto: 'Pergunta' }],
  cache: true,
  timeoutMs: 15_000,
  ...extra,
});

describe('adaptador anthropic com fetch simulado', () => {
  it('monta o corpo: bloco estável primeiro e com cache, saída estruturada sem palavras não aceitas, sem temperature', async () => {
    const { cliente, enviados } = clienteSimulado(() => mensagem('{"fala":"Sim.","emocao":"neutro"}'));
    const p = new ProvedorAnthropic({ cliente });
    const r = await p.gerar(
      req({
        jsonSchema: {
          type: 'object',
          properties: { fala: { type: 'string', minLength: 1 } },
          required: ['fala'],
        },
      }),
    );
    const corpo = enviados[0] ?? {};
    expect(corpo.system).toEqual([
      { type: 'text', text: 'REGRAS + VISÃO', cache_control: { type: 'ephemeral' } },
      { type: 'text', text: 'VARIÁVEL' },
    ]);
    expect(corpo.output_config).toEqual({
      format: {
        type: 'json_schema',
        schema: { type: 'object', properties: { fala: { type: 'string' } }, required: ['fala'] },
      },
    });
    expect(corpo).not.toHaveProperty('temperature');
    expect(corpo.thinking).toEqual({ type: 'disabled' });
    expect(corpo.max_tokens).toBe(400);
    expect(r.uso).toEqual({ entrada: 120, saida: 30, cacheLeitura: 800, cacheEscrita: 0 });
  });

  it('sem cache no perfil, o bloco estável vai sem cache_control; Sonnet 5.5 desliga o pensamento com between_tools', async () => {
    const { cliente, enviados } = clienteSimulado(() => mensagem('ok'));
    await new ProvedorAnthropic({ cliente }).gerar(req({ cache: false, modelo: 'claude-sonnet-5-5' }));
    expect((enviados[0]?.system as unknown[] | undefined)?.[0]).toEqual({
      type: 'text',
      text: 'REGRAS + VISÃO',
    });
    expect(enviados[0]?.thinking).toEqual({ type: 'between_tools' });
  });

  it('429 vira ErroProvedor limite, repetível; 400 comum vira requisicao', async () => {
    const erro = (status: number, mensagemDeErro: string) =>
      new Response(JSON.stringify({ type: 'error', error: { type: 'x', message: mensagemDeErro } }), {
        status,
        headers: { 'content-type': 'application/json' },
      });
    const limite = await new ProvedorAnthropic({ cliente: clienteSimulado(() => erro(429, 'rate')).cliente })
      .gerar(req())
      .catch((e: unknown) => e);
    expect(limite).toBeInstanceOf(ErroProvedor);
    expect((limite as ErroProvedor).tipo).toBe('limite');
    expect((limite as ErroProvedor).repetivel).toBe(true);
    const ruim = await new ProvedorAnthropic({
      cliente: clienteSimulado(() => erro(400, 'messages: bad')).cliente,
    })
      .gerar(req())
      .catch((e: unknown) => e);
    expect((ruim as ErroProvedor).tipo).toBe('requisicao');
    expect((ruim as Error).message).not.toContain(CHAVE_FALSA);
  });

  it('palavra-chave recusada pela API sai do schema e a chamada é refeita uma vez', async () => {
    let chamadas = 0;
    const { cliente, enviados } = clienteSimulado(() => {
      chamadas++;
      if (chamadas === 1) {
        return new Response(
          JSON.stringify({
            type: 'error',
            error: { type: 'invalid_request_error', message: "schema keyword 'pattern' is not supported" },
          }),
          { status: 400, headers: { 'content-type': 'application/json' } },
        );
      }
      return mensagem('{"fala":"ok"}');
    });
    await new ProvedorAnthropic({ cliente }).gerar(
      req({
        jsonSchema: {
          type: 'object',
          properties: { fala: { type: 'string', pattern: '^o' } },
          required: ['fala'],
        },
      }),
    );
    expect(chamadas).toBe(2);
    const schemaFinal = (enviados[1]?.output_config as { format: { schema: unknown } } | undefined)?.format
      .schema;
    expect(schemaFinal).toEqual({
      type: 'object',
      properties: { fala: { type: 'string' } },
      required: ['fala'],
    });
  });

  it('recusa do modelo vira ErroProvedor recusa', async () => {
    const { cliente } = clienteSimulado(() =>
      mensagem('', {
        stop_reason: 'refusal',
        stop_details: { type: 'refusal', category: null, explanation: null },
      }),
    );
    const erro = await new ProvedorAnthropic({ cliente }).gerar(req()).catch((e: unknown) => e);
    expect((erro as ErroProvedor).tipo).toBe('recusa');
  });

  it('stream: devolve o texto em pedaços e termina com o uso do message_start e do message_delta', async () => {
    const eventos = [
      {
        type: 'message_start',
        message: {
          id: 'm',
          type: 'message',
          role: 'assistant',
          model: 'claude-haiku-5-5',
          content: [],
          stop_reason: null,
          stop_sequence: null,
          usage: {
            input_tokens: 50,
            output_tokens: 1,
            cache_read_input_tokens: 0,
            cache_creation_input_tokens: 700,
          },
        },
      },
      { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
      { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: '{"texto":"A",' } },
      { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: '"emocao":"neutro"}\n' } },
      { type: 'content_block_stop', index: 0 },
      {
        type: 'message_delta',
        delta: { stop_reason: 'end_turn', stop_sequence: null },
        usage: { output_tokens: 12 },
      },
      { type: 'message_stop' },
    ];
    const sse = eventos.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
    const { cliente, enviados } = clienteSimulado(
      () => new Response(sse, { status: 200, headers: { 'content-type': 'text/event-stream' } }),
    );
    const pedacos = [];
    for await (const x of new ProvedorAnthropic({ cliente }).stream(req())) pedacos.push(x);
    expect(enviados[0]?.stream).toBe(true);
    expect(enviados[0]).not.toHaveProperty('output_config');
    expect(
      pedacos
        .filter((x) => x.tipo === 'texto')
        .map((x) => (x.tipo === 'texto' ? x.texto : ''))
        .join(''),
    ).toBe('{"texto":"A","emocao":"neutro"}\n');
    expect(pedacos.at(-1)).toEqual({
      tipo: 'fim',
      uso: { entrada: 50, saida: 12, cacheLeitura: 0, cacheEscrita: 700 },
      parada: 'fim',
    });
  });

  /** SSE com os eventos dados. Com `cai`, a conexão morre depois do último evento. */
  const sseDe = (eventos: Record<string, unknown>[], cai = false) => {
    const partes = eventos.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`);
    const corpo = new ReadableStream<Uint8Array>({
      async pull(c) {
        const parte = partes.shift();
        if (parte) c.enqueue(new TextEncoder().encode(parte));
        else if (cai) c.error(new Error('socket fechado'));
        else c.close();
      },
    });
    return new Response(corpo, { status: 200, headers: { 'content-type': 'text/event-stream' } });
  };
  const inicio = {
    type: 'message_start',
    message: {
      id: 'm',
      type: 'message',
      role: 'assistant',
      model: 'claude-haiku-5-5',
      content: [],
      stop_reason: null,
      stop_sequence: null,
      usage: {
        input_tokens: 50,
        output_tokens: 1,
        cache_read_input_tokens: 0,
        cache_creation_input_tokens: 700,
      },
    },
  };
  const texto = (t: string) => ({
    type: 'content_block_delta',
    index: 0,
    delta: { type: 'text_delta', text: t },
  });
  const abre = { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } };
  const fecha = (motivo: string, saida: number) => [
    { type: 'content_block_stop', index: 0 },
    {
      type: 'message_delta',
      delta: { stop_reason: motivo, stop_sequence: null },
      usage: { output_tokens: saida },
    },
    { type: 'message_stop' },
  ];

  it('stream que cai no meio: o uso do message_start já saiu antes do primeiro texto', async () => {
    const { cliente } = clienteSimulado(() => sseDe([inicio, abre, texto('{"texto":')], true));
    const pedacos: PedacoStream[] = [];
    const erro = await (async () => {
      for await (const x of new ProvedorAnthropic({ cliente }).stream(req())) pedacos.push(x);
    })().catch((e: unknown) => e);
    expect((erro as ErroProvedor).tipo).toBe('conexao');
    expect(pedacos).toEqual([
      { tipo: 'uso', uso: { entrada: 50, saida: 1, cacheLeitura: 0, cacheEscrita: 700 } },
      { tipo: 'texto', texto: '{"texto":' },
    ]);
  });

  it('stream recusado no meio: o uso final do message_delta sai antes do erro', async () => {
    const { cliente } = clienteSimulado(() => sseDe([inicio, abre, texto('A'), ...fecha('refusal', 9)]));
    const pedacos: PedacoStream[] = [];
    const erro = await (async () => {
      for await (const x of new ProvedorAnthropic({ cliente }).stream(req())) pedacos.push(x);
    })().catch((e: unknown) => e);
    expect((erro as ErroProvedor).tipo).toBe('recusa');
    expect(pedacos.at(-1)).toEqual({
      tipo: 'uso',
      uso: { entrada: 50, saida: 9, cacheLeitura: 0, cacheEscrita: 700 },
    });
  });

  it('corte por max_tokens chega como motivo de parada, no stream e fora dele', async () => {
    const { cliente } = clienteSimulado((corpo) =>
      corpo.stream
        ? sseDe([inicio, abre, texto('{"texto":'), ...fecha('max_tokens', 400)])
        : mensagem('{"fala":"Si', { stop_reason: 'max_tokens' }),
    );
    const p = new ProvedorAnthropic({ cliente });
    expect((await p.gerar(req())).parada).toBe('max_tokens');
    const pedacos: PedacoStream[] = [];
    for await (const x of p.stream(req())) pedacos.push(x);
    expect(pedacos.at(-1)).toMatchObject({ tipo: 'fim', parada: 'max_tokens', uso: { saida: 400 } });
  });

  it('traduz os motivos de parada da API, inclusive o dos modelos 5.6', () => {
    expect(['end_turn', 'stop_sequence', 'max_tokens', 'schema_enforcement_failed'].map(paradaDe)).toEqual([
      'fim',
      'fim',
      'max_tokens',
      'schema',
    ]);
    expect(paradaDe('model_context_window_exceeded')).toBe('outro');
    expect(paradaDe(null)).toBe('outro');
  });

  it('Sonnet 5.6 não aceita desligar o pensamento: vai sem thinking e com esforço low, com ou sem schema', async () => {
    const { cliente, enviados } = clienteSimulado((corpo) =>
      corpo.stream ? sseDe([inicio, abre, texto('ok'), ...fecha('end_turn', 2)]) : mensagem('{"fala":"ok"}'),
    );
    const p = new ProvedorAnthropic({ cliente });
    const schema = { type: 'object', properties: { fala: { type: 'string' } }, required: ['fala'] };
    await p.gerar(req({ modelo: 'claude-sonnet-5-6', jsonSchema: schema }));
    for await (const _ of p.stream(req({ modelo: 'claude-sonnet-5-6' })));
    for (const corpo of enviados) expect(corpo).not.toHaveProperty('thinking');
    expect(enviados[0]?.output_config).toEqual({ effort: 'low', format: { type: 'json_schema', schema } });
    expect(enviados[1]?.output_config).toEqual({ effort: 'low' });
  });
});

describe('mensagens de erro sem segredos', () => {
  it('mascara qualquer coisa com formato de chave', () => {
    const chave = ['sk', 'xyz', 'api03', 'a'.repeat(24)].join('-');
    const erro = new ErroProvedor('requisicao', `falhou com x-api-key: ${chave} e ${chave}`);
    expect(erro.message).not.toContain(chave);
    expect(semSegredos(`token ${chave}`)).toBe('token [chave omitida]');
  });
});
