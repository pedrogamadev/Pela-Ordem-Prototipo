import { appendFileSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { z } from 'zod';
import { OrcamentoDiario } from './orcamento.ts';
import { type LlmCall, type OpcoesDoRegistro, RegistroLlm } from './registro.ts';

/** Fora do git. Uma linha JSON por chamada, até a tabela LlmCall do M5 existir. */
export const CAMINHO_DO_HISTORICO = join(
  import.meta.dirname,
  '..',
  '..',
  '..',
  '..',
  '.dados',
  'custos-da-ia.jsonl',
);

/** Quem gastou: uma partida (na tela ou no terminal) ou a bateria de evals. */
export type OrigemDoCusto = 'jogo' | 'evals';

const LinhaSchema = z.object({
  em: z.number(),
  origem: z.enum(['jogo', 'evals']),
  perfil: z.string(),
  modelo: z.string(),
  entrada: z.number(),
  saida: z.number(),
  cacheLeitura: z.number(),
  cacheEscrita: z.number(),
  custoUsd: z.number(),
  sucesso: z.boolean(),
});
type Linha = z.infer<typeof LinhaSchema>;

export type GastoDoDia = { dia: string; jogoUsd: number; evalsUsd: number; chamadas: number };

/** AAAA-MM-DD no fuso da máquina: o dia de quem está jogando. */
export function diaLocal(ms: number): string {
  const d = new Date(ms);
  const dois = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
}

/**
 * O gasto da IA real por dia, num arquivo local. O arquivo é a verdade: ele é relido quando muda de tamanho, e
 * assim uma bateria de evals rodando ao lado também conta. Guarda só números, nunca o texto das chamadas.
 */
export class HistoricoDeCusto {
  private linhas: Linha[] = [];
  private tamanhoLido = -1;
  /** O que não deu para gravar continua valendo para o orçamento, enquanto o processo viver. */
  private readonly naoGravadas: Linha[] = [];

  constructor(
    private readonly caminho = CAMINHO_DO_HISTORICO,
    private readonly aoFalhar: (mensagem: string) => void = (m) => console.error(`Aviso: ${m}`),
    private readonly agora: () => number = Date.now,
  ) {}

  registrar(c: LlmCall, origem: OrigemDoCusto): void {
    if (c.provedor === 'fake') return;
    const linha: Linha = {
      em: c.criadoEm,
      origem,
      perfil: c.perfil,
      modelo: `${c.provedor}:${c.modelo}`,
      entrada: c.tokensEntrada,
      saida: c.tokensSaida,
      cacheLeitura: c.tokensCacheLeitura,
      cacheEscrita: c.tokensCacheEscrita,
      custoUsd: c.custoUsd,
      sucesso: c.sucesso,
    };
    try {
      mkdirSync(dirname(this.caminho), { recursive: true });
      appendFileSync(this.caminho, `${JSON.stringify(linha)}\n`);
    } catch (e) {
      if (this.naoGravadas.length === 0)
        this.aoFalhar(`o histórico de custo não foi gravado: ${(e as Error).message}`);
      this.naoGravadas.push(linha);
    }
  }

  /** Os últimos `quantos` dias, do mais antigo para hoje. Dia sem gasto também aparece. */
  porDia(quantos: number): GastoDoDia[] {
    this.reler();
    const dias = new Map<string, GastoDoDia>();
    const hoje = new Date(this.agora());
    for (let i = quantos - 1; i >= 0; i--) {
      const dia = diaLocal(new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - i).getTime());
      dias.set(dia, { dia, jogoUsd: 0, evalsUsd: 0, chamadas: 0 });
    }
    for (const l of [...this.linhas, ...this.naoGravadas]) {
      const d = dias.get(diaLocal(l.em));
      if (!d) continue;
      d.chamadas++;
      if (l.origem === 'jogo') d.jogoUsd += l.custoUsd;
      else d.evalsUsd += l.custoUsd;
    }
    return [...dias.values()];
  }

  gastoDeHoje(): number {
    const [hoje] = this.porDia(1);
    return hoje ? hoje.jogoUsd + hoje.evalsUsd : 0;
  }

  private reler(): void {
    const tamanho = statSync(this.caminho, { throwIfNoEntry: false })?.size ?? 0;
    if (tamanho === this.tamanhoLido) return;
    this.tamanhoLido = tamanho;
    this.linhas = tamanho === 0 ? [] : readFileSync(this.caminho, 'utf8').split('\n').flatMap(lerLinha);
  }
}

/** Linha cortada por uma queda no meio da escrita, ou editada à mão, não derruba o resto. */
function lerLinha(texto: string): Linha[] {
  if (!texto.trim()) return [];
  try {
    const r = LinhaSchema.safeParse(JSON.parse(texto));
    return r.success ? [r.data] : [];
  } catch {
    return [];
  }
}

/** Registro que grava cada chamada real no histórico, e o orçamento do dia que sai dele. */
export function contasDoDia(o: {
  origem: OrigemDoCusto;
  limiteUsd: number;
  historico?: HistoricoDeCusto;
  registro?: Omit<OpcoesDoRegistro, 'aoRegistrar'>;
}): { registro: RegistroLlm; orcamento: OrcamentoDiario; historico: HistoricoDeCusto } {
  const historico = o.historico ?? new HistoricoDeCusto();
  return {
    historico,
    registro: new RegistroLlm({ ...o.registro, aoRegistrar: (c) => historico.registrar(c, o.origem) }),
    orcamento: new OrcamentoDiario(o.limiteUsd, () => historico.gastoDeHoje()),
  };
}
