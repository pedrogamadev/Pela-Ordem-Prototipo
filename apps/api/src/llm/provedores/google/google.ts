import {
  ApiError,
  FinishReason,
  type GenerateContentParameters,
  type GenerateContentResponse,
  type GenerateContentResponseUsageMetadata,
  GoogleGenAI,
  ThinkingLevel,
} from '@google/genai';
import type { UsoTokens } from '../../porta.ts';
import { type DetalhesDaFalha, ErroProvedor } from '../erros.ts';
import type {
  Capacidades,
  MotivoParada,
  PedacoStream,
  ProvedorLlm,
  RequisicaoNormalizada,
  RespostaBruta,
} from '../tipos.ts';
import { adaptarSchema } from './schema.ts';

/**
 * O jogo precisa de resposta rápida: o menor pensamento que cada modelo aceita. O 3.8 Flash recusa `minimal`,
 * e nenhum dos dois deixa desligar. Modelo fora da tabela: nada vai, e vale o padrão do modelo.
 */
const MENOS_PENSAMENTO: Record<string, ThinkingLevel> = {
  'gemini-3.8-flash': ThinkingLevel.LOW,
  'gemini-3.5-flash-lite': ThinkingLevel.MINIMAL,
};

/** No Gemini, o pensamento conta em maxOutputTokens. Sem folga, ele come a resposta curta da testemunha. */
const TOKENS_PARA_PENSAR = 4096;

const RECUSAS = new Set<FinishReason>([
  FinishReason.SAFETY,
  FinishReason.PROHIBITED_CONTENT,
  FinishReason.BLOCKLIST,
  FinishReason.SPII,
  FinishReason.RECITATION,
]);

export type OpcoesGoogle = {
  /** Sem chave explícita, usa GEMINI_API_KEY do ambiente. */
  apiKey?: string;
  /** Para testes: sem rede. */
  fetch?: typeof fetch;
};

/** O pensamento é cobrado como saída. A entrada informada inclui o que veio do cache automático. */
export function usoDe(u: GenerateContentResponseUsageMetadata): UsoTokens {
  const cacheLeitura = u.cachedContentTokenCount ?? 0;
  return {
    entrada: Math.max(0, (u.promptTokenCount ?? 0) - cacheLeitura),
    saida: (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0),
    cacheLeitura,
    cacheEscrita: 0,
  };
}

export function paradaDe(motivo: FinishReason | undefined): MotivoParada {
  if (motivo === FinishReason.STOP) return 'fim';
  if (motivo === FinishReason.MAX_TOKENS) return 'max_tokens';
  if (motivo === FinishReason.MALFORMED_RESPONSE) return 'schema';
  return 'outro';
}

/**
 * O SDK põe o corpo do erro, em JSON, dentro da mensagem. No stream ele vem embrulhado duas vezes. Aqui fica só
 * o texto que explica o problema.
 */
function textoDoErro(mensagem: string): string {
  try {
    const corpo = JSON.parse(mensagem.slice(mensagem.indexOf('{'))) as { error?: { message?: unknown } };
    if (typeof corpo.error?.message === 'string') return textoDoErro(corpo.error.message);
  } catch {
    // não era JSON: vale a mensagem como veio
  }
  return mensagem.trim().split('\n')[0] ?? '';
}

/** Sem a espera indicada pelo Google: duas destas cobrem o minuto inteiro do limite. */
const ESPERA_PADRAO_MS = 30_000;
const UM_MINUTO_MS = 60_000;
const ESPERA_SOBRECARGA_MS = 4_000;

/**
 * O 429 por minuto passa sozinho; o do dia, não. O corpo diz qual é, pelo código ou pelo nome da cota, e
 * quanto esperar. Espera de mais de um minuto não é limite por minuto.
 */
function limiteOuCota(e: ApiError, texto: string): ErroProvedor {
  const espera = e.message.match(/"retryDelay":\s*"([\d.]+)s"/)?.[1];
  const esperaMs = espera ? Math.ceil(Number(espera) * 1000) : ESPERA_PADRAO_MS;
  if (/quota_exceeded|per_?day/i.test(e.message) || esperaMs > UM_MINUTO_MS)
    return new ErroProvedor('cota', `cota diária do Gemini esgotada (429): ${texto}`, 429);
  return new ErroProvedor('limite', `limite por minuto do Gemini (429): ${texto}`, 429, undefined, {
    esperaMs,
  });
}

function normalizar(e: unknown): ErroProvedor {
  if (e instanceof ErroProvedor) return e;
  const texto = textoDoErro(e instanceof Error ? e.message : String(e));
  if (!(e instanceof ApiError)) return new ErroProvedor('conexao', `falha de conexão: ${texto}`);
  const { status } = e;
  if (status === 429) return limiteOuCota(e, texto);
  if (status === 408 || status === 504)
    return new ErroProvedor('timeout', `tempo esgotado (${status})`, status);
  // Chave inválida já veio como 400, 401 e 403, conforme a versão da API.
  if (status === 401 || status === 403 || (status === 400 && /api.?key/i.test(texto)))
    return new ErroProvedor('autenticacao', `credencial recusada (${status}): ${texto}`, status);
  // "Alta demanda", comum na camada gratuita: some em alguns segundos, não em meio.
  if (status === 503)
    return new ErroProvedor('servidor', `Gemini sobrecarregado (503): ${texto}`, status, undefined, {
      esperaMs: ESPERA_SOBRECARGA_MS,
    });
  if (status >= 500) return new ErroProvedor('servidor', `erro do servidor (${status}): ${texto}`, status);
  return new ErroProvedor('requisicao', texto, status);
}

function recusa(texto: string, bloqueio: string): ErroProvedor {
  const detalhes: DetalhesDaFalha = { bloqueio };
  return new ErroProvedor('recusa', `${texto} (${bloqueio})`, undefined, undefined, detalhes);
}

/** Lança recusa quando o Gemini bloqueou o pedido ou parou a resposta pelas regras de conteúdo dele. */
function conferirRecusa(r: GenerateContentResponse): void {
  const bloqueio = r.promptFeedback?.blockReason;
  if (bloqueio) throw recusa('o modelo recusou o pedido', bloqueio);
  const motivo = r.candidates?.[0]?.finishReason;
  if (motivo && RECUSAS.has(motivo)) throw recusa('o modelo recusou responder', motivo);
}

const textoDe = (r: GenerateContentResponse) =>
  (r.candidates?.[0]?.content?.parts ?? []).map((p) => (p.thought ? '' : (p.text ?? ''))).join('');

/**
 * Prazo de cada espera pela rede. Não usa o `timeout` do SDK: ele também vai para o servidor num cabeçalho, e
 * no stream contaria o tempo total, não o silêncio.
 */
class Prazo {
  private readonly controle = new AbortController();
  venceu = false;

  constructor(private readonly ms: number) {}

  get sinal(): AbortSignal {
    return this.controle.signal;
  }

  async esperar<T>(passo: Promise<T>): Promise<T> {
    const relogio = setTimeout(() => {
      this.venceu = true;
      this.controle.abort();
    }, this.ms);
    try {
      return await passo;
    } finally {
      clearTimeout(relogio);
    }
  }

  cancelar(): void {
    this.controle.abort();
  }
}

export class ProvedorGoogle implements ProvedorLlm {
  readonly id = 'google' as const;
  /** O cache do Gemini é automático: não há o que marcar, e a leitura aparece no uso. */
  readonly capacidades: Capacidades = {
    saidaEstruturada: true,
    cacheExplicito: false,
    streaming: true,
    tokensParaPensar: TOKENS_PARA_PENSAR,
  };
  private readonly cliente: GoogleGenAI;
  private readonly chave: string;

  constructor(opcoes: OpcoesGoogle = {}) {
    this.chave = opcoes.apiKey ?? process.env.GEMINI_API_KEY?.trim() ?? '';
    // Sem `retryOptions` o SDK não repete: as retentativas e a reserva são do LlmServico.
    this.cliente = new GoogleGenAI({
      apiKey: this.chave,
      vertexai: false,
      ...(opcoes.fetch ? { httpOptions: { fetch: opcoes.fetch } } : {}),
    });
  }

  private corpo(req: RequisicaoNormalizada, sinal: AbortSignal): GenerateContentParameters {
    const nivel = MENOS_PENSAMENTO[req.modelo];
    // temperatura: descontinuada nos modelos 3.5 em diante, que a ignoram ou recusam.
    return {
      model: req.modelo,
      contents: req.mensagens.map((m) => ({
        role: m.papel === 'usuario' ? 'user' : 'model',
        parts: [{ text: m.texto }],
      })),
      config: {
        abortSignal: sinal,
        systemInstruction: {
          parts: [req.sistemaEstavel, req.sistemaVariavel].flatMap((text) => (text ? [{ text }] : [])),
        },
        maxOutputTokens: req.maxTokens + TOKENS_PARA_PENSAR,
        ...(nivel ? { thinkingConfig: { thinkingLevel: nivel } } : {}),
        ...(req.jsonSchema
          ? { responseMimeType: 'application/json', responseJsonSchema: adaptarSchema(req.jsonSchema) }
          : {}),
      },
    };
  }

  private erro(e: unknown, prazo: Prazo): ErroProvedor {
    if (prazo.venceu) return new ErroProvedor('timeout', 'tempo esgotado na chamada');
    const erro = normalizar(e);
    if (!this.chave || !erro.message.includes(this.chave)) return erro;
    return new ErroProvedor(
      erro.tipo,
      erro.message.replaceAll(this.chave, '[chave omitida]'),
      erro.status,
      erro.palavraChave,
      erro.detalhes,
    );
  }

  async gerar(req: RequisicaoNormalizada): Promise<RespostaBruta> {
    const prazo = new Prazo(req.timeoutMs);
    try {
      const r = await prazo.esperar(this.cliente.models.generateContent(this.corpo(req, prazo.sinal)));
      conferirRecusa(r);
      return {
        texto: textoDe(r),
        uso: usoDe(r.usageMetadata ?? {}),
        parada: paradaDe(r.candidates?.[0]?.finishReason),
      };
    } catch (e) {
      throw this.erro(e, prazo);
    }
  }

  async *stream(req: RequisicaoNormalizada): AsyncIterable<PedacoStream> {
    const prazo = new Prazo(req.timeoutMs);
    let uso: UsoTokens = { entrada: 0, saida: 0, cacheLeitura: 0, cacheEscrita: 0 };
    let motivo: FinishReason | undefined;
    try {
      const pedacos = await prazo.esperar(
        this.cliente.models.generateContentStream(this.corpo(req, prazo.sinal)),
      );
      for (;;) {
        const { done, value } = await prazo.esperar(pedacos.next());
        if (done) break;
        if (value.usageMetadata) {
          uso = usoDe(value.usageMetadata);
          yield { tipo: 'uso', uso };
        }
        conferirRecusa(value);
        const texto = textoDe(value);
        if (texto) yield { tipo: 'texto', texto };
        motivo = value.candidates?.[0]?.finishReason ?? motivo;
      }
      // O SDK encerra em silêncio quando a conexão fecha entre dois pedaços.
      if (!motivo) throw new ErroProvedor('conexao', 'o stream acabou sem dizer o motivo');
      yield { tipo: 'fim', uso, parada: paradaDe(motivo) };
    } catch (e) {
      throw this.erro(e, prazo);
    } finally {
      // Quem consome pode parar antes do fim (prazo vencido, por exemplo): fecha a conexão.
      prazo.cancelar();
    }
  }
}
