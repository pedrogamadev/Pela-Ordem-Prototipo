import type { UsoTokens } from '../../porta.ts';
import { ErroProvedor } from '../erros.ts';
import type {
  Capacidades,
  PedacoStream,
  ProvedorLlm,
  RequisicaoNormalizada,
  RespostaBruta,
} from '../tipos.ts';
import { GRAVACOES, type Gravacao } from './respostas.ts';

export type OpcoesFake = {
  /** Gravações extras ou substitutas, por modelo ('promotor', 'juiz'...). */
  gravacoes?: Record<string, Gravacao>;
  /** Tamanho dos pedaços do stream: pequeno de propósito, para cortar linhas no meio. */
  pedaco?: number;
  /** Atraso simulado por modelo, em ms. Acima do timeout da requisição, vira erro de timeout. */
  atrasoMs?: Record<string, number>;
  /** Falhas programadas, consumidas em ordem a cada chamada (para testar retentativa e reserva). */
  falhas?: FalhaProgramada[];
};

export type FalhaProgramada = {
  /** Só vale para este modelo. Sem modelo, vale para a próxima chamada de qualquer um. */
  modelo?: string;
  tipo:
    | 'limite'
    | 'servidor'
    | 'timeout'
    | 'recusa'
    | 'json_invalido'
    | 'linha_quebrada'
    | 'queda_antes'
    | 'queda_depois'
    /** Resposta cortada por max_tokens no meio do JSON. */
    | 'corte';
  /** Não se gasta: todas as chamadas do modelo falham até `limparFalhas`. */
  fixa?: boolean;
};

function estimarTokens(texto: string): number {
  return Math.ceil(texto.length / 4);
}

export function usoEstimado(req: RequisicaoNormalizada, saida: string): UsoTokens {
  const entrada = [req.sistemaEstavel, req.sistemaVariavel ?? '', ...req.mensagens.map((m) => m.texto)].join(
    '\n',
  );
  return { entrada: estimarTokens(entrada), saida: estimarTokens(saida), cacheLeitura: 0, cacheEscrita: 0 };
}

/** Provedor sem rede, com respostas gravadas. Roda no CI, nos testes e no `pnpm jogar --ia fake`. */
export class ProvedorFake implements ProvedorLlm {
  readonly id = 'fake' as const;
  readonly capacidades: Capacidades = { saidaEstruturada: false, cacheExplicito: false, streaming: true };
  private readonly gravacoes: Record<string, Gravacao>;

  readonly chamadas: string[] = [];
  private falhas: FalhaProgramada[];

  constructor(private readonly opcoes: OpcoesFake = {}) {
    this.gravacoes = { ...GRAVACOES, ...(opcoes.gravacoes ?? {}) };
    this.falhas = [...(opcoes.falhas ?? [])];
  }

  /** As que ainda vão acontecer. */
  get falhasProgramadas(): readonly FalhaProgramada[] {
    return this.falhas;
  }

  programarFalha(f: FalhaProgramada): void {
    this.falhas.push(f);
  }

  limparFalhas(modelo: string): void {
    this.falhas = this.falhas.filter((f) => f.modelo !== modelo);
  }

  /** A próxima falha programada que vale para este modelo. Sai da fila, a não ser que seja fixa. */
  private proximaFalha(modelo: string): FalhaProgramada['tipo'] | null {
    const i = this.falhas.findIndex((f) => !f.modelo || f.modelo === modelo);
    const f = this.falhas[i];
    if (!f) return null;
    if (!f.fixa) this.falhas.splice(i, 1);
    return f.tipo;
  }

  private lancar(tipo: FalhaProgramada['tipo']): void {
    if (tipo === 'limite') throw new ErroProvedor('limite', 'fake: limite de requisições (429)', 429);
    if (tipo === 'servidor') throw new ErroProvedor('servidor', 'fake: erro do servidor (529)', 529);
    if (tipo === 'timeout') throw new ErroProvedor('timeout', 'fake: tempo esgotado');
    if (tipo === 'recusa') throw new ErroProvedor('recusa', 'fake: o modelo recusou responder');
    if (tipo === 'queda_antes') throw new ErroProvedor('conexao', 'fake: conexão caiu antes do 1º segmento');
  }

  protected async responder(req: RequisicaoNormalizada): Promise<string> {
    const gravacao = this.gravacoes[req.modelo];
    if (!gravacao) throw new ErroProvedor('requisicao', `fake: modelo inexistente "${req.modelo}"`, 404);
    const atraso = this.opcoes.atrasoMs?.[req.modelo] ?? 0;
    if (atraso > 0) {
      await new Promise((r) => setTimeout(r, Math.min(atraso, req.timeoutMs)));
      if (atraso > req.timeoutMs) throw new ErroProvedor('timeout', 'fake: tempo esgotado na chamada');
    }
    return gravacao(req);
  }

  async gerar(req: RequisicaoNormalizada): Promise<RespostaBruta> {
    this.chamadas.push(req.modelo);
    const falha = this.proximaFalha(req.modelo);
    if (falha) this.lancar(falha);
    let texto =
      falha === 'json_invalido' ? 'Claro! Aqui está a resposta: {"incompleto": ' : await this.responder(req);
    if (falha === 'corte') texto = texto.slice(0, Math.floor(texto.length / 2));
    return { texto, uso: usoEstimado(req, texto), parada: falha === 'corte' ? 'max_tokens' : 'fim' };
  }

  async *stream(req: RequisicaoNormalizada): AsyncIterable<PedacoStream> {
    this.chamadas.push(req.modelo);
    const falha = this.proximaFalha(req.modelo);
    if (falha) this.lancar(falha);
    let texto = await this.responder(req);
    let corteEm = Number.POSITIVE_INFINITY;
    if (falha === 'linha_quebrada') {
      const linhas = texto.split('\n');
      linhas.splice(1, 0, '{"texto": "linha quebrada no mei');
      texto = linhas.join('\n');
    }
    if (falha === 'queda_depois') {
      // Cai depois de liberar as 3 primeiras linhas inteiras.
      const linhas = texto.split('\n');
      corteEm = linhas.slice(0, 3).join('\n').length + 1;
    }
    if (falha === 'corte') {
      // Para no meio da 4ª linha (ou da última, se a resposta for menor).
      const linhas = texto.split('\n').slice(0, 4);
      const ultima = linhas.pop() ?? '';
      texto = [...linhas, ultima.slice(0, Math.floor(ultima.length / 2))].join('\n');
    }
    yield { tipo: 'uso', uso: usoEstimado(req, '') };
    const tamanho = this.opcoes.pedaco ?? 23;
    for (let i = 0; i < texto.length; i += tamanho) {
      if (i >= corteEm) throw new ErroProvedor('conexao', 'fake: conexão caiu no meio do stream');
      await Promise.resolve();
      yield { tipo: 'texto', texto: texto.slice(i, Math.min(i + tamanho, corteEm)) };
    }
    yield { tipo: 'fim', uso: usoEstimado(req, texto), parada: falha === 'corte' ? 'max_tokens' : 'fim' };
  }
}
