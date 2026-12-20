import type { Nivel } from '@pela-ordem/contracts';
import { z } from 'zod';
import { ErroLlm } from './erros.ts';
import type { LlmPorta, PedidoLlm, PerfilId, RespostaLlm, UsoTokens } from './porta.ts';
import type { ProvedorLlm, RequisicaoNormalizada } from './provedores/tipos.ts';
import type { LlmCall, RegistroLlm } from './registro.ts';

export type ConfigDeChamada = { temperatura: number; maxTokens: number; timeoutMs: number };

export type OpcoesServico<P extends string> = {
  provedores: ProvedorLlm[];
  /** 'provedor:modelo' para o perfil e o nível. */
  resolverModelo: (perfil: P, nivel: Nivel) => string;
  configDoPerfil: (perfil: P) => ConfigDeChamada;
  registro: RegistroLlm;
  maxChamadasPorSessao?: number;
  agora?: () => number;
};

const USO_ZERO: UsoTokens = { entrada: 0, saida: 0, cacheLeitura: 0, cacheEscrita: 0 };

/** Tira cercas de código e lixo em volta do JSON. */
export function extrairJson(texto: string): unknown {
  const limpo = texto.replace(/```(?:json)?/gi, '').trim();
  const inicio = limpo.indexOf('{');
  const fim = limpo.lastIndexOf('}');
  if (inicio < 0 || fim < inicio) throw new SyntaxError('sem objeto JSON');
  return JSON.parse(limpo.slice(inicio, fim + 1));
}

export function separarModelo(completo: string): { provedor: string; modelo: string } {
  const i = completo.indexOf(':');
  if (i <= 0) throw new ErroLlm('PROVEDOR_DESCONHECIDO', `modelo sem provedor: ${completo}`);
  return { provedor: completo.slice(0, i), modelo: completo.slice(i + 1) };
}

/**
 * Implementa a LlmPorta: resolve o perfil, compensa o que o provedor não tem (saída estruturada),
 * valida com Zod, conta chamadas e registra cada LlmCall.
 */
export class LlmServico<P extends string = PerfilId> implements LlmPorta<P> {
  private readonly provedores: Map<string, ProvedorLlm>;
  private readonly chamadasPorSessao = new Map<string, number>();
  private readonly agora: () => number;
  private sequencia = 0;

  constructor(private readonly opcoes: OpcoesServico<P>) {
    this.provedores = new Map(opcoes.provedores.map((p) => [p.id, p]));
    this.agora = opcoes.agora ?? (() => performance.now());
  }

  anotar(correlacao: string, desvio: string): void {
    this.opcoes.registro.anotar(correlacao, desvio);
  }

  private contarChamada(sessaoId: string | undefined): void {
    if (!sessaoId) return;
    const max = this.opcoes.maxChamadasPorSessao ?? 60;
    const feitas = this.chamadasPorSessao.get(sessaoId) ?? 0;
    if (feitas >= max) {
      throw new ErroLlm('LIMITE_DE_CHAMADAS', `A partida atingiu o teto de ${max} chamadas de IA.`);
    }
    this.chamadasPorSessao.set(sessaoId, feitas + 1);
  }

  private provedor(nome: string): ProvedorLlm {
    const p = this.provedores.get(nome);
    if (!p) throw new ErroLlm('PROVEDOR_DESCONHECIDO', `provedor não registrado: ${nome}`);
    return p;
  }

  private requisicao<S extends z.ZodType>(
    p: PedidoLlm<S, P>,
    modelo: string,
    provedor: ProvedorLlm,
    modo: 'objeto' | 'segmentos',
  ): RequisicaoNormalizada {
    const cfg = this.opcoes.configDoPerfil(p.perfil);
    const req: RequisicaoNormalizada = {
      modelo,
      temperatura: cfg.temperatura,
      maxTokens: cfg.maxTokens,
      sistemaEstavel: p.sistemaEstavel,
      mensagens: p.mensagens,
      cache: provedor.capacidades.cacheExplicito,
      timeoutMs: cfg.timeoutMs,
    };
    const variavel: string[] = p.sistemaVariavel ? [p.sistemaVariavel] : [];
    if (modo === 'objeto') {
      const schema = z.toJSONSchema(p.saida) as Record<string, unknown>;
      if (provedor.capacidades.saidaEstruturada) {
        req.jsonSchema = schema;
      } else {
        variavel.push(
          `Responda só com um objeto JSON válido, sem texto antes ou depois, neste JSON Schema:\n${JSON.stringify(schema)}`,
        );
      }
    }
    if (variavel.length > 0) req.sistemaVariavel = variavel.join('\n\n');
    return req;
  }

  private novaChamada(p: PedidoLlm<z.ZodType, P>, completo: string, tentativa: number): LlmCall {
    const { provedor, modelo } = separarModelo(completo);
    return {
      id: `llm-${++this.sequencia}`,
      ...(p.sessaoId ? { sessaoId: p.sessaoId } : {}),
      perfil: p.perfil,
      provedor,
      modelo,
      promptVersao: p.promptVersao,
      tokensEntrada: 0,
      tokensSaida: 0,
      tokensCacheLeitura: 0,
      tokensCacheEscrita: 0,
      latenciaMs: 0,
      custoUsd: 0,
      sucesso: false,
      tentativa,
      desvios: [],
      ...(p.correlacao ? { correlacao: p.correlacao } : {}),
      criadoEm: Date.now(),
    };
  }

  async gerarObjeto<S extends z.ZodType>(p: PedidoLlm<S, P>): Promise<RespostaLlm<z.infer<S>>> {
    const completo = this.opcoes.resolverModelo(p.perfil, p.nivel);
    const { provedor: nomeProvedor, modelo } = separarModelo(completo);
    const provedor = this.provedor(nomeProvedor);
    // JSON inválido: 1 nova tentativa.
    for (let tentativa = 1; tentativa <= 2; tentativa++) {
      this.contarChamada(p.sessaoId);
      const call = this.novaChamada(p, completo, tentativa);
      const inicio = this.agora();
      try {
        const bruta = await provedor.gerar(this.requisicao(p, modelo, provedor, 'objeto'));
        call.latenciaMs = Math.round(this.agora() - inicio);
        Object.assign(call, {
          tokensEntrada: bruta.uso.entrada,
          tokensSaida: bruta.uso.saida,
          tokensCacheLeitura: bruta.uso.cacheLeitura,
          tokensCacheEscrita: bruta.uso.cacheEscrita,
        });
        const validado = p.saida.safeParse(extrairJsonSeguro(bruta.texto));
        if (!validado.success) {
          call.erro = `JSON inválido: ${validado.error.issues
            .slice(0, 3)
            .map((i) => `${i.path.join('.')}: ${i.message}`)
            .join('; ')}`;
          this.opcoes.registro.registrar(call);
          if (tentativa === 2) throw new ErroLlm('JSON_INVALIDO', `${p.perfil}: ${call.erro}`);
          continue;
        }
        call.sucesso = true;
        this.opcoes.registro.registrar(call);
        return {
          dado: validado.data,
          modelo: completo,
          uso: bruta.uso,
          latenciaMs: call.latenciaMs,
          custoUsd: call.custoUsd,
        };
      } catch (e) {
        if (e instanceof ErroLlm) throw e;
        call.latenciaMs = Math.round(this.agora() - inicio);
        call.erro = e instanceof Error ? e.message : String(e);
        this.opcoes.registro.registrar(call);
        throw new ErroLlm('PROVEDOR', `${p.perfil}: ${call.erro}`);
      }
    }
    throw new ErroLlm('JSON_INVALIDO', `${p.perfil}: sem resposta válida`);
  }

  async *gerarSegmentos<S extends z.ZodType>(p: PedidoLlm<S, P>): AsyncIterable<z.infer<S>> {
    const completo = this.opcoes.resolverModelo(p.perfil, p.nivel);
    const { provedor: nomeProvedor, modelo } = separarModelo(completo);
    const provedor = this.provedor(nomeProvedor);
    this.contarChamada(p.sessaoId);
    const call = this.novaChamada(p, completo, 1);
    const inicio = this.agora();
    let uso = USO_ZERO;
    let buffer = '';
    call.segmentosValidos = 0;
    call.linhasInvalidas = 0;
    const linha = (texto: string): z.infer<S> | null => {
      const t = texto.trim();
      if (!t || t.startsWith('```')) return null;
      try {
        const r = p.saida.safeParse(JSON.parse(t));
        if (r.success) return r.data;
      } catch {
        // linha quebrada: descarta e conta
      }
      call.linhasInvalidas = (call.linhasInvalidas ?? 0) + 1;
      return null;
    };
    try {
      for await (const pedaco of provedor.stream(this.requisicao(p, modelo, provedor, 'segmentos'))) {
        if (pedaco.tipo === 'fim') {
          uso = pedaco.uso;
          continue;
        }
        buffer += pedaco.texto;
        let quebra = buffer.indexOf('\n');
        while (quebra >= 0) {
          const seg = linha(buffer.slice(0, quebra));
          buffer = buffer.slice(quebra + 1);
          if (seg !== null) {
            call.segmentosValidos++;
            call.latenciaPrimeiroSegmentoMs ??= Math.round(this.agora() - inicio);
            yield seg;
          }
          quebra = buffer.indexOf('\n');
        }
      }
      const ultimo = linha(buffer);
      if (ultimo !== null) {
        call.segmentosValidos++;
        call.latenciaPrimeiroSegmentoMs ??= Math.round(this.agora() - inicio);
        yield ultimo;
      }
      call.sucesso = true;
    } catch (e) {
      call.erro = e instanceof Error ? e.message : String(e);
      throw new ErroLlm('PROVEDOR', `${p.perfil}: ${call.erro}`);
    } finally {
      call.latenciaMs = Math.round(this.agora() - inicio);
      Object.assign(call, {
        tokensEntrada: uso.entrada,
        tokensSaida: uso.saida,
        tokensCacheLeitura: uso.cacheLeitura,
        tokensCacheEscrita: uso.cacheEscrita,
      });
      this.opcoes.registro.registrar(call);
    }
  }
}

function extrairJsonSeguro(texto: string): unknown {
  try {
    return extrairJson(texto);
  } catch {
    return undefined;
  }
}
