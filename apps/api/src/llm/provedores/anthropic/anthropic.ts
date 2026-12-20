import Anthropic from '@anthropic-ai/sdk';
import type { UsoTokens } from '../../porta.ts';
import { ErroProvedor } from '../erros.ts';
import type {
  Capacidades,
  PedacoStream,
  ProvedorLlm,
  RequisicaoNormalizada,
  RespostaBruta,
} from '../tipos.ts';
import { PALAVRAS_NAO_ACEITAS, palavraRecusada, removerPalavras } from './schema.ts';

type Corpo = Anthropic.MessageCreateParamsNonStreaming;

/**
 * Pensamento estendido desligado: o jogo precisa de resposta rápida e barata. Cada modelo tem a sua forma
 * de desligar (Haiku 5.5 aceita `disabled` no esforço padrão; Sonnet 5.5 recusa `disabled` e usa `between_tools`).
 * Modelo fora da tabela: o parâmetro não vai, e vale o padrão do modelo.
 */
const SEM_PENSAMENTO: Record<string, Anthropic.ThinkingConfigParam> = {
  'claude-haiku-5-5': { type: 'disabled' },
  'claude-sonnet-5-5': { type: 'between_tools' },
};

export type OpcoesAnthropic = {
  /** Sem chave explícita, usa ANTHROPIC_API_KEY do ambiente. */
  apiKey?: string;
  /** Para testes: um cliente já montado. */
  cliente?: Anthropic;
};

export function usoDe(u: {
  input_tokens: number | null;
  output_tokens: number;
  cache_read_input_tokens: number | null;
  cache_creation_input_tokens: number | null;
}): UsoTokens {
  return {
    entrada: u.input_tokens ?? 0,
    saida: u.output_tokens,
    cacheLeitura: u.cache_read_input_tokens ?? 0,
    cacheEscrita: u.cache_creation_input_tokens ?? 0,
  };
}

/** Traduz os erros tipados do SDK para o formato do serviço. Nenhuma mensagem leva a chave. */
export function normalizar(e: unknown, schema?: Record<string, unknown>): ErroProvedor {
  if (e instanceof ErroProvedor) return e;
  if (e instanceof Anthropic.APIConnectionTimeoutError)
    return new ErroProvedor('timeout', 'tempo esgotado na chamada');
  if (e instanceof Anthropic.APIUserAbortError) return new ErroProvedor('timeout', 'chamada cancelada');
  if (e instanceof Anthropic.APIConnectionError)
    return new ErroProvedor('conexao', `falha de conexão: ${e.message}`);
  if (e instanceof Anthropic.RateLimitError)
    return new ErroProvedor('limite', 'limite de requisições (429)', 429);
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) {
    return new ErroProvedor('autenticacao', `credencial recusada (${e.status})`, e.status);
  }
  if (e instanceof Anthropic.InternalServerError) {
    return new ErroProvedor('servidor', `erro do servidor (${e.status})`, e.status);
  }
  if (e instanceof Anthropic.RequestTimeoutError)
    return new ErroProvedor('timeout', 'tempo esgotado (408)', 408);
  if (e instanceof Anthropic.APIError) {
    const palavra = schema && e.status === 400 ? palavraRecusada(e.message, schema) : undefined;
    if (palavra) return new ErroProvedor('schema', e.message, 400, palavra);
    return new ErroProvedor('requisicao', e.message, e.status);
  }
  return new ErroProvedor('conexao', e instanceof Error ? e.message : String(e));
}

export class ProvedorAnthropic implements ProvedorLlm {
  readonly id = 'anthropic' as const;
  readonly capacidades: Capacidades = { saidaEstruturada: true, cacheExplicito: true, streaming: true };
  private readonly cliente: Anthropic;
  /** Palavras-chave que esta API já recusou neste processo: saem de todo schema seguinte. */
  private readonly recusadas = new Set<string>(PALAVRAS_NAO_ACEITAS);

  constructor(opcoes: OpcoesAnthropic = {}) {
    // As retentativas e a reserva são do LlmServico: o SDK não repete por conta própria.
    this.cliente =
      opcoes.cliente ?? new Anthropic({ ...(opcoes.apiKey ? { apiKey: opcoes.apiKey } : {}), maxRetries: 0 });
  }

  private corpo(req: RequisicaoNormalizada, schema?: Record<string, unknown>): Corpo {
    const system: Anthropic.TextBlockParam[] = [
      {
        type: 'text',
        text: req.sistemaEstavel,
        ...(req.cache ? { cache_control: { type: 'ephemeral' as const } } : {}),
      },
    ];
    if (req.sistemaVariavel) system.push({ type: 'text', text: req.sistemaVariavel });
    const pensamento = SEM_PENSAMENTO[req.modelo];
    // temperatura: a API 2026-10-21 (a que o SDK 1.x usa) não aceita mais temperature/top_p/top_k.
    return {
      model: req.modelo,
      max_tokens: req.maxTokens,
      system,
      messages: req.mensagens.map((m) => ({
        role: m.papel === 'usuario' ? 'user' : 'assistant',
        content: m.texto,
      })),
      ...(pensamento ? { thinking: pensamento } : {}),
      ...(schema ? { output_config: { format: { type: 'json_schema', schema } } } : {}),
    };
  }

  async gerar(req: RequisicaoNormalizada): Promise<RespostaBruta> {
    // Se a API recusar uma palavra-chave que ainda não estava na lista, tira só ela e tenta de novo.
    for (let tentativa = 0; tentativa < 4; tentativa++) {
      const schema = req.jsonSchema
        ? (removerPalavras(req.jsonSchema, this.recusadas) as Record<string, unknown>)
        : undefined;
      try {
        const r = await this.cliente.messages.create(this.corpo(req, schema), {
          timeout: req.timeoutMs,
          maxRetries: 0,
        });
        if (r.stop_reason === 'refusal')
          throw new ErroProvedor(
            'recusa',
            `o modelo recusou responder (${r.stop_details?.category ?? 'sem categoria'})`,
          );
        const texto = r.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
        return { texto, uso: usoDe(r.usage) };
      } catch (e) {
        const erro = normalizar(e, schema);
        if (erro.tipo === 'schema' && erro.palavraChave && !this.recusadas.has(erro.palavraChave)) {
          this.recusadas.add(erro.palavraChave);
          continue;
        }
        throw erro;
      }
    }
    throw new ErroProvedor('requisicao', 'schema recusado depois de remover as palavras-chave');
  }

  async *stream(req: RequisicaoNormalizada): AsyncIterable<PedacoStream> {
    const stream = this.cliente.messages.stream(this.corpo(req), { timeout: req.timeoutMs, maxRetries: 0 });
    let terminou = false;
    try {
      for await (const ev of stream) {
        if (ev.type === 'content_block_delta' && ev.delta.type === 'text_delta') {
          yield { tipo: 'texto', texto: ev.delta.text };
        }
      }
      const final = await stream.finalMessage();
      terminou = true;
      if (final.stop_reason === 'refusal') throw new ErroProvedor('recusa', 'o modelo recusou continuar');
      yield { tipo: 'fim', uso: usoDe(final.usage) };
    } catch (e) {
      throw normalizar(e);
    } finally {
      // Quem consome parou antes do fim (prazo vencido, por exemplo): não paga pelo resto.
      if (!terminou) stream.abort();
    }
  }
}
