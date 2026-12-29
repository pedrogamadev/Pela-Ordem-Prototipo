import type { Nivel } from '@pela-ordem/contracts';
import { z } from 'zod';
import { ErroLlm } from './erros.ts';
import { FilaPorModelo } from './fila.ts';
import { Orcamento } from './orcamento.ts';
import type { ConfigPerfil } from './perfis.ts';
import type { LlmPorta, PedidoLlm, PerfilId, RespostaLlm, UsoTokens } from './porta.ts';
import { custoUsd, entradaTotal, LIMITE_DA_FAIXA_DE_PRECO, precoDe } from './precos.ts';
import { ErroProvedor } from './provedores/erros.ts';
import type { ProvedorLlm, RequisicaoNormalizada } from './provedores/tipos.ts';
import { type AndamentoLlm, foiCortada, type LlmCall, type RegistroLlm } from './registro.ts';
import type { ModeloResolvido } from './resolucao.ts';

export type OpcoesServico<P extends string> = {
  provedores: ProvedorLlm[];
  perfis: Record<P, ConfigPerfil>;
  /** Modelo e reserva de cada perfil em cada nível (resolucao.ts). */
  resolver: (perfil: P, nivel: Nivel) => ModeloResolvido;
  registro: RegistroLlm;
  orcamento?: Orcamento;
  /** Limite de pedidos por minuto de cada modelo. */
  fila?: FilaPorModelo;
  maxChamadasPorSessao?: number;
  /** Retentativas de rede (429, 5xx, timeout) antes de ir para a reserva. */
  retentativas?: number;
  /** Espera da 1ª retentativa; dobra a cada nova. */
  esperaBaseMs?: number;
  /** Injetável nos testes. */
  esperar?: (ms: number) => Promise<void>;
  agora?: () => number;
};

/** Conta por baixo de caracteres por token em português: a estimativa sai para mais, nunca para menos. */
const CARACTERES_POR_TOKEN = 3;

const USO_ZERO: UsoTokens = { entrada: 0, saida: 0, cacheLeitura: 0, cacheEscrita: 0 };

/** Tira cercas de código e lixo em volta do JSON. */
export function extrairJson(texto: string): unknown {
  const limpo = texto.replace(/```(?:json)?/gi, '').trim();
  const inicio = limpo.indexOf('{');
  const fim = limpo.lastIndexOf('}');
  if (inicio < 0 || fim < inicio) throw new SyntaxError('sem objeto JSON');
  return JSON.parse(limpo.slice(inicio, fim + 1));
}

function extrairJsonSeguro(texto: string): unknown {
  try {
    return extrairJson(texto);
  } catch {
    return undefined;
  }
}

export function separarModelo(completo: string): { provedor: string; modelo: string } {
  const i = completo.indexOf(':');
  if (i <= 0) throw new ErroLlm('PROVEDOR_DESCONHECIDO', `modelo sem provedor: ${completo}`);
  return { provedor: completo.slice(0, i), modelo: completo.slice(i + 1) };
}

const mensagemDe = (e: unknown) => (e instanceof Error ? e.message : String(e));

function anotarFalha(call: LlmCall, e: unknown): void {
  call.erro = mensagemDe(e);
  if (e instanceof ErroProvedor && e.detalhes.bloqueio) call.bloqueio = e.detalhes.bloqueio;
}

/**
 * Implementa a LlmPorta: resolve o perfil, compensa o que o provedor não tem (saída estruturada), valida com
 * Zod, repete o que vale repetir, cai para a reserva, controla teto de chamadas e orçamento, calcula o custo e
 * registra cada LlmCall. Os agentes não sabem nada disso.
 */
export class LlmServico<P extends string = PerfilId> implements LlmPorta<P> {
  private readonly provedores: Map<string, ProvedorLlm>;
  private readonly chamadasPorSessao = new Map<string, number>();
  private readonly encerradas = new Set<string>();
  private readonly agora: () => number;
  private readonly esperar: (ms: number) => Promise<void>;
  readonly orcamento: Orcamento;
  readonly maxChamadasPorSessao: number;
  private readonly fila: FilaPorModelo;
  private sequencia = 0;
  private esperas = 0;

  constructor(private readonly opcoes: OpcoesServico<P>) {
    this.provedores = new Map(opcoes.provedores.map((p) => [p.id, p]));
    this.agora = opcoes.agora ?? (() => performance.now());
    this.esperar = opcoes.esperar ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.orcamento = opcoes.orcamento ?? new Orcamento(5);
    this.maxChamadasPorSessao = opcoes.maxChamadasPorSessao ?? 60;
    this.fila = opcoes.fila ?? new FilaPorModelo();
  }

  anotar(correlacao: string, desvio: string): void {
    this.opcoes.registro.anotar(correlacao, desvio);
  }

  /** A partida acabou antes da hora: nenhuma chamada nova sai para ela, nem as retentativas em curso. */
  encerrarSessao(sessaoId: string): void {
    this.encerradas.add(sessaoId);
  }

  private config(perfil: P): ConfigPerfil {
    const cfg = this.opcoes.perfis[perfil];
    if (!cfg) throw new ErroLlm('PERFIL_DESCONHECIDO', `perfil não configurado: ${perfil}`);
    return cfg;
  }

  private provedor(nome: string): ProvedorLlm {
    const p = this.provedores.get(nome);
    if (!p) throw new ErroLlm('PROVEDOR_DESCONHECIDO', `provedor não registrado: ${nome}`);
    return p;
  }

  /** Espera a vez do modelo na fila. Cada tentativa ocupa uma vaga, porque o provedor conta todas. */
  private async esperarVez(p: PedidoLlm<z.ZodType, P>, completo: string): Promise<void> {
    const espera = this.fila.reservar(completo, this.agora());
    if (espera > 0) await this.aguardar(p, completo, 'NA_FILA', espera);
  }

  /** Espera à vista de quem acompanha: a fila do Gemini gratuito pode passar de um minuto. */
  private async aguardar(
    p: PedidoLlm<z.ZodType, P>,
    completo: string,
    situacao: AndamentoLlm['situacao'],
    ms: number,
  ): Promise<void> {
    const terminar = this.opcoes.registro.comecar({
      ...this.andamento(p, completo, `espera-${++this.esperas}`, situacao),
      ate: Date.now() + ms,
    });
    try {
      await this.esperar(ms);
    } finally {
      terminar();
    }
  }

  private andamento(
    p: PedidoLlm<z.ZodType, P>,
    modelo: string,
    id: string,
    situacao: AndamentoLlm['situacao'],
  ): AndamentoLlm {
    return {
      id,
      situacao,
      ...(p.sessaoId ? { sessaoId: p.sessaoId } : {}),
      perfil: p.perfil,
      modelo,
      desde: Date.now(),
    };
  }

  /** Teto de chamadas por partida e orçamento do processo, conferidos antes de cada chamada. */
  private autorizar(
    p: PedidoLlm<z.ZodType, P>,
    completo: string,
    req: RequisicaoNormalizada,
    provedor: ProvedorLlm,
  ): void {
    if (p.sessaoId) {
      if (this.encerradas.has(p.sessaoId)) throw new ErroLlm('SESSAO_ENCERRADA', 'A partida foi encerrada.');
      const max = this.maxChamadasPorSessao;
      const feitas = this.chamadasPorSessao.get(p.sessaoId) ?? 0;
      if (feitas >= max) {
        throw new ErroLlm('LIMITE_DE_CHAMADAS', `A partida atingiu o teto de ${max} chamadas de IA.`);
      }
      this.chamadasPorSessao.set(p.sessaoId, feitas + 1);
    }
    const preco = precoDe(completo);
    if (!preco) throw new ErroLlm('PROVEDOR_DESCONHECIDO', `modelo sem preço cadastrado: ${completo}`);
    const caracteres = [
      req.sistemaEstavel,
      req.sistemaVariavel ?? '',
      ...req.mensagens.map((m) => m.texto),
    ].join('').length;
    const entrada = Math.ceil(caracteres / CARACTERES_POR_TOKEN);
    const estimado = custoUsd(preco, {
      entrada: req.cache ? 0 : entrada,
      cacheEscrita: req.cache ? entrada : 0,
      cacheLeitura: 0,
      saida: req.maxTokens + (provedor.capacidades.tokensParaPensar ?? 0),
    });
    if (!this.orcamento.cabe(estimado)) {
      throw new ErroLlm(
        'ORCAMENTO_ESGOTADO',
        `Orçamento de IA esgotado: gasto US$ ${this.orcamento.gastoUsd.toFixed(4)} de US$ ${this.orcamento.limiteUsd.toFixed(2)} (a próxima chamada estimava US$ ${estimado.toFixed(4)}).`,
      );
    }
  }

  private requisicao(
    p: PedidoLlm<z.ZodType, P>,
    modelo: string,
    provedor: ProvedorLlm,
    modo: 'objeto' | 'segmentos',
  ): RequisicaoNormalizada {
    const cfg = this.config(p.perfil);
    const req: RequisicaoNormalizada = {
      modelo,
      temperatura: cfg.temperatura,
      maxTokens: cfg.maxTokens,
      sistemaEstavel: p.sistemaEstavel,
      mensagens: p.mensagens,
      cache: cfg.cache && provedor.capacidades.cacheExplicito,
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

  /** Abre o LlmCall. Quem chama sempre o entrega ao registro, com ou sem sucesso. */
  private novaChamada(
    p: PedidoLlm<z.ZodType, P>,
    completo: string,
    tentativa: number,
    reserva: boolean,
    req: RequisicaoNormalizada,
  ): LlmCall {
    const { provedor, modelo } = separarModelo(completo);
    const call: LlmCall = {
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
      reserva,
      desvios: [],
      ...(p.correlacao ? { correlacao: p.correlacao } : {}),
      criadoEm: Date.now(),
    };
    this.opcoes.registro.guardarPedido(call.id, req);
    this.opcoes.registro.comecar(this.andamento(p, completo, call.id, 'RODANDO'));
    return call;
  }

  /** Grava tokens e custo na chamada e soma no orçamento. Entrada acima da faixa de preço vira erro registrado. */
  private contabilizar(call: LlmCall, completo: string, uso: UsoTokens): void {
    call.tokensEntrada = uso.entrada;
    call.tokensSaida = uso.saida;
    call.tokensCacheLeitura = uso.cacheLeitura;
    call.tokensCacheEscrita = uso.cacheEscrita;
    const preco = precoDe(completo);
    call.custoUsd = preco ? custoUsd(preco, uso) : 0;
    this.orcamento.somar(call.custoUsd);
    if (entradaTotal(uso) > LIMITE_DA_FAIXA_DE_PRECO) {
      call.erro = `entrada de ${entradaTotal(uso)} tokens, acima de ${LIMITE_DA_FAIXA_DE_PRECO}: o custo registrado usa a faixa de preço errada`;
    }
  }

  private candidatos(p: PedidoLlm<z.ZodType, P>): { completo: string; reserva: boolean }[] {
    const r = this.opcoes.resolver(p.perfil, p.nivel);
    return [
      { completo: r.modelo, reserva: false },
      ...(r.reserva ? [{ completo: r.reserva, reserva: true }] : []),
    ];
  }

  private erroDeCorte(perfil: P): string {
    return `resposta cortada por max_tokens (${this.config(perfil).maxTokens})`;
  }

  /**
   * 429, 5xx ou timeout: mais `retentativas` com espera crescente (ou a que o provedor pedir), depois a
   * reserva. Recusa do modelo ou cota do dia esgotada: direto para a reserva. Erro de requisição: falha na
   * hora. JSON inválido ou resposta cortada: 1 nova tentativa no mesmo modelo.
   */
  async gerarObjeto<S extends z.ZodType>(p: PedidoLlm<S, P>): Promise<RespostaLlm<z.infer<S>>> {
    const retentativas = this.opcoes.retentativas ?? 2;
    const base = this.opcoes.esperaBaseMs ?? 500;
    let ultimoErro = '';
    let jsonInvalido = 0;
    for (const { completo, reserva } of this.candidatos(p)) {
      const { provedor: nomeProvedor, modelo } = separarModelo(completo);
      const provedor = this.provedor(nomeProvedor);
      let falhasDeRede = 0;
      let tentativa = 0;
      for (;;) {
        tentativa++;
        const req = this.requisicao(p, modelo, provedor, 'objeto');
        await this.esperarVez(p, completo);
        this.autorizar(p, completo, req, provedor);
        const call = this.novaChamada(p, completo, tentativa, reserva, req);
        const inicio = this.agora();
        try {
          const bruta = await provedor.gerar(req);
          call.latenciaMs = Math.round(this.agora() - inicio);
          call.motivoParada = bruta.parada;
          this.opcoes.registro.guardarResposta(call.id, bruta.texto);
          this.contabilizar(call, completo, bruta.uso);
          if (call.erro) {
            this.opcoes.registro.registrar(call);
            throw new ErroLlm('ENTRADA_ACIMA_DA_FAIXA', `${p.perfil}: ${call.erro}`);
          }
          const validado = p.saida.safeParse(extrairJsonSeguro(bruta.texto));
          if (!validado.success || bruta.parada === 'schema') {
            const problemas = (validado.error?.issues ?? [])
              .slice(0, 3)
              .map((i) => `${i.path.join('.') || '(raiz)'}: ${i.message}`);
            if (bruta.parada === 'schema') problemas.unshift('a API parou sem cumprir o schema');
            call.erro =
              bruta.parada === 'max_tokens'
                ? this.erroDeCorte(p.perfil)
                : `JSON inválido: ${problemas.join('; ')}`;
            this.opcoes.registro.registrar(call);
            jsonInvalido++;
            if (jsonInvalido >= 2) throw new ErroLlm('JSON_INVALIDO', `${p.perfil}: ${call.erro}`);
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
          anotarFalha(call, e);
          this.opcoes.registro.registrar(call);
          ultimoErro = mensagemDe(e);
          if (!(e instanceof ErroProvedor)) throw new ErroLlm('PROVEDOR', `${p.perfil}: ${call.erro}`);
          if (e.repetivel && falhasDeRede < retentativas) {
            const espera = e.detalhes.esperaMs ?? base * 2 ** falhasDeRede;
            await this.aguardar(p, completo, 'NOVA_TENTATIVA', espera);
            falhasDeRede++;
            continue;
          }
          if (e.repetivel || e.pedeReserva) break; // próxima: a reserva
          throw new ErroLlm('PROVEDOR', `${p.perfil}: ${call.erro}`);
        }
      }
    }
    throw new ErroLlm('PROVEDOR', `${p.perfil}: falhou no modelo principal e na reserva (${ultimoErro})`);
  }

  /**
   * Stream em NDJSON: cada linha que fecha é validada com Zod e liberada na hora; linha inválida é descartada
   * e contada. Erro antes do 1º segmento válido: mais 1 tentativa no mesmo modelo (2, se o provedor disser quanto
   * esperar), depois a reserva. Cota do dia esgotada: direto para a reserva. Erro depois de segmentos liberados:
   * não repete (a ata não volta atrás) e sobe STREAM_INTERROMPIDO para o orquestrador. Corte por max_tokens segue
   * a mesma regra: a fala ficou sem o fim. Stream que cai ou é cancelado entra no custo com o uso que o provedor
   * já tinha informado.
   */
  async *gerarSegmentos<S extends z.ZodType>(p: PedidoLlm<S, P>): AsyncIterable<z.infer<S>> {
    const base = this.opcoes.esperaBaseMs ?? 500;
    let ultimoErro = '';
    for (const { completo, reserva } of this.candidatos(p)) {
      const { provedor: nomeProvedor, modelo } = separarModelo(completo);
      const provedor = this.provedor(nomeProvedor);
      let tentativas = 2;
      for (let tentativa = 1; tentativa <= tentativas; tentativa++) {
        const req = this.requisicao(p, modelo, provedor, 'segmentos');
        await this.esperarVez(p, completo);
        this.autorizar(p, completo, req, provedor);
        const call = this.novaChamada(p, completo, tentativa, reserva, req);
        call.segmentosValidos = 0;
        call.linhasInvalidas = 0;
        const inicio = this.agora();
        let uso = USO_ZERO;
        let usoFinal = false;
        /** Caracteres recebidos depois do último uso informado: a saída que o provedor ainda não contou. */
        let semConta = 0;
        let recebido = '';
        let buffer = '';
        let falha: unknown = null;
        let liberados = 0;
        const linha = (texto: string, contar = true): z.infer<S> | null => {
          const t = texto.trim();
          if (!t || t.startsWith('```')) return null;
          try {
            const r = p.saida.safeParse(JSON.parse(t));
            if (r.success) return r.data;
          } catch {
            // linha quebrada: descarta e conta
          }
          if (contar) call.linhasInvalidas = (call.linhasInvalidas ?? 0) + 1;
          return null;
        };
        const liberar = (seg: z.infer<S>) => {
          call.segmentosValidos = (call.segmentosValidos ?? 0) + 1;
          call.latenciaPrimeiroSegmentoMs ??= Math.round(this.agora() - inicio);
          liberados++;
          return seg;
        };
        try {
          for await (const pedaco of provedor.stream(req)) {
            if (pedaco.tipo !== 'texto') {
              uso = pedaco.uso;
              semConta = 0;
              if (pedaco.tipo === 'fim') {
                usoFinal = true;
                call.motivoParada = pedaco.parada;
              }
              continue;
            }
            call.latenciaPrimeiroTokenMs ??= Math.round(this.agora() - inicio);
            semConta += pedaco.texto.length;
            recebido += pedaco.texto;
            buffer += pedaco.texto;
            let quebra = buffer.indexOf('\n');
            while (quebra >= 0) {
              const seg = linha(buffer.slice(0, quebra));
              buffer = buffer.slice(quebra + 1);
              if (seg !== null) yield liberar(seg);
              quebra = buffer.indexOf('\n');
            }
          }
          const cortada = foiCortada(call);
          const ultimo = linha(buffer, !cortada);
          if (ultimo !== null) yield liberar(ultimo);
          if (cortada) throw new Error(this.erroDeCorte(p.perfil));
          call.sucesso = true;
        } catch (e) {
          falha = e;
          anotarFalha(call, e);
        } finally {
          if (!call.sucesso && !falha) {
            // Quem consome parou antes do fim (prazo vencido): não é falha do provedor.
            call.sucesso = true;
            call.desvios.push('consumo encerrado antes do fim do stream');
          }
          call.latenciaMs = Math.round(this.agora() - inicio);
          if (!usoFinal && entradaTotal(uso) > 0) {
            call.usoParcial = true;
            uso = { ...uso, saida: uso.saida + Math.ceil(semConta / CARACTERES_POR_TOKEN) };
          }
          this.contabilizar(call, completo, uso);
          this.opcoes.registro.guardarResposta(call.id, recebido);
          this.opcoes.registro.registrar(call);
        }
        if (!falha) return;
        ultimoErro = call.erro ?? '';
        if (liberados > 0) {
          throw new ErroLlm(
            'STREAM_INTERROMPIDO',
            `${p.perfil}: o stream parou depois de ${liberados} segmento(s): ${ultimoErro}`,
            liberados,
          );
        }
        const doProvedor = falha instanceof ErroProvedor ? falha : null;
        if (doProvedor && !doProvedor.repetivel && !doProvedor.pedeReserva) {
          throw new ErroLlm('PROVEDOR', `${p.perfil}: ${ultimoErro}`);
        }
        if (doProvedor?.tipo === 'cota') break;
        const pedida = doProvedor?.detalhes.esperaMs;
        if (pedida !== undefined) tentativas = 3;
        if (tentativa < tentativas) await this.aguardar(p, completo, 'NOVA_TENTATIVA', pedida ?? base);
      }
    }
    throw new ErroLlm(
      'PROVEDOR',
      `${p.perfil}: o stream falhou no modelo principal e na reserva (${ultimoErro})`,
    );
  }
}
