import type { UsoTokens } from '../../porta.ts';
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

  constructor(private readonly opcoes: OpcoesFake = {}) {
    this.gravacoes = { ...GRAVACOES, ...(opcoes.gravacoes ?? {}) };
  }

  protected responder(req: RequisicaoNormalizada): string {
    const gravacao = this.gravacoes[req.modelo];
    if (!gravacao) throw new Error(`fake: sem gravação para o modelo "${req.modelo}"`);
    return gravacao(req);
  }

  async gerar(req: RequisicaoNormalizada): Promise<RespostaBruta> {
    const texto = this.responder(req);
    return { texto, uso: usoEstimado(req, texto) };
  }

  async *stream(req: RequisicaoNormalizada): AsyncIterable<PedacoStream> {
    const texto = this.responder(req);
    const tamanho = this.opcoes.pedaco ?? 23;
    for (let i = 0; i < texto.length; i += tamanho) {
      await Promise.resolve();
      yield { tipo: 'texto', texto: texto.slice(i, i + tamanho) };
    }
    yield { tipo: 'fim', uso: usoEstimado(req, texto) };
  }
}
