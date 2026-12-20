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
    const texto = await this.responder(req);
    return { texto, uso: usoEstimado(req, texto) };
  }

  async *stream(req: RequisicaoNormalizada): AsyncIterable<PedacoStream> {
    const texto = await this.responder(req);
    const tamanho = this.opcoes.pedaco ?? 23;
    for (let i = 0; i < texto.length; i += tamanho) {
      await Promise.resolve();
      yield { tipo: 'texto', texto: texto.slice(i, i + tamanho) };
    }
    yield { tipo: 'fim', uso: usoEstimado(req, texto) };
  }
}
