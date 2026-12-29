import type { MotivoParada, RequisicaoNormalizada } from './provedores/tipos.ts';

/** Uma chamada de IA. Espelha a tabela LlmCall (ARQUITETURA.md, seção 12) e soma métricas do stream. */
export type LlmCall = {
  id: string;
  sessaoId?: string;
  perfil: string;
  provedor: string;
  modelo: string;
  promptVersao: string;
  tokensEntrada: number;
  tokensSaida: number;
  tokensCacheLeitura: number;
  tokensCacheEscrita: number;
  latenciaMs: number;
  /** Só no stream: do comando ao 1º texto recebido. */
  latenciaPrimeiroTokenMs?: number;
  /** Só no stream: do comando ao 1º segmento válido. */
  latenciaPrimeiroSegmentoMs?: number;
  custoUsd: number;
  sucesso: boolean;
  erro?: string;
  /** O motivo que o provedor deu para recusar o pedido ou a resposta. */
  bloqueio?: string;
  /** Por que o modelo parou. Ausente quando a resposta não chegou ao fim. `max_tokens` = resposta cortada. */
  motivoParada?: MotivoParada;
  /** O stream caiu ou foi cancelado: entrada informada pelo provedor, saída estimada pelo texto recebido. */
  usoParcial?: boolean;
  /** 1 = primeira tentativa no modelo. */
  tentativa: number;
  /** A chamada foi para o modelo reserva do perfil. */
  reserva?: boolean;
  /** Só no stream. */
  segmentosValidos?: number;
  linhasInvalidas?: number;
  desvios: string[];
  correlacao?: string;
  criadoEm: number;
};

export const foiCortada = (c: LlmCall) => c.motivoParada === 'max_tokens';

/** O que a IA está fazendo agora: a chamada em curso, ou a espera antes dela. */
export type AndamentoLlm = {
  /** O id do LlmCall, se a chamada já saiu. */
  id: string;
  situacao: 'RODANDO' | 'NA_FILA' | 'NOVA_TENTATIVA';
  sessaoId?: string;
  perfil: string;
  /** provedor:modelo */
  modelo: string;
  /** Hora de parede. */
  desde: number;
  /** Nas esperas: quando termina. */
  ate?: number;
};

/** O que foi enviado ao provedor e o que ele devolveu, sem nenhum tratamento. */
export type ConteudoLlm = { pedido: RequisicaoNormalizada; resposta: string | null };

export type OpcoesDoRegistro = {
  /** Guarda o texto das últimas chamadas, só na memória, para o painel técnico. */
  guardarConteudo?: boolean;
  /** Chamado a cada chamada terminada. */
  aoRegistrar?: (c: LlmCall) => void;
};

const CONTEUDOS_GUARDADOS = 200;

/** Registro em memória. Na API (M5) vira a tabela LlmCall. */
export class RegistroLlm {
  readonly chamadas: LlmCall[] = [];
  readonly emAndamento = new Map<string, AndamentoLlm>();
  private readonly conteudos = new Map<string, ConteudoLlm>();
  /** Quem acompanha ao vivo (o painel técnico) troca esta função. */
  aoMudar: () => void = () => {};

  constructor(private readonly opcoes: OpcoesDoRegistro = {}) {}

  /** Devolve como terminar. `registrar` também termina a chamada de mesmo id. */
  comecar(a: AndamentoLlm): () => void {
    this.emAndamento.set(a.id, a);
    this.aoMudar();
    return () => {
      if (this.emAndamento.delete(a.id)) this.aoMudar();
    };
  }

  registrar(c: LlmCall): void {
    this.emAndamento.delete(c.id);
    this.chamadas.push(c);
    this.opcoes.aoRegistrar?.(c);
    this.aoMudar();
  }

  anotar(correlacao: string, desvio: string): void {
    const alvo = [...this.chamadas].reverse().find((c) => c.correlacao === correlacao);
    if (!alvo) return;
    alvo.desvios.push(desvio);
    this.aoMudar();
  }

  guardarPedido(id: string, pedido: RequisicaoNormalizada): void {
    if (!this.opcoes.guardarConteudo) return;
    this.conteudos.set(id, { pedido, resposta: null });
    const [maisAntigo] = this.conteudos.keys();
    if (this.conteudos.size > CONTEUDOS_GUARDADOS && maisAntigo) this.conteudos.delete(maisAntigo);
  }

  guardarResposta(id: string, resposta: string): void {
    const conteudo = this.conteudos.get(id);
    if (conteudo) conteudo.resposta = resposta;
  }

  conteudoDe(id: string): ConteudoLlm | undefined {
    return this.conteudos.get(id);
  }

  daSessao(sessaoId: string): LlmCall[] {
    return this.chamadas.filter((c) => c.sessaoId === sessaoId);
  }

  custoTotal(filtro: (c: LlmCall) => boolean = () => true): number {
    return this.chamadas.filter(filtro).reduce((s, c) => s + c.custoUsd, 0);
  }
}
