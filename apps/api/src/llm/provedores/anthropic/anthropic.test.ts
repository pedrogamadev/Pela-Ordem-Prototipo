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
import type { RequisicaoNormalizada } from '../tipos.ts';
import { ProvedorAnthropic } from './anthropic.ts';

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
    });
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
