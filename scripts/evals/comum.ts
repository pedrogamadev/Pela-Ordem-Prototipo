import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CasePack, EventoInterno, Nivel } from '@pela-ordem/contracts';
import { criarLlm, type ModoIa } from '../../apps/api/src/llm/fabrica.ts';
import { FilaPorModelo } from '../../apps/api/src/llm/fila.ts';
import type { Orcamento } from '../../apps/api/src/llm/orcamento.ts';
import { type ConfigPerfil, PERFIS } from '../../apps/api/src/llm/perfis.ts';
import type { PerfilId } from '../../apps/api/src/llm/porta.ts';
import { ProvedorFake } from '../../apps/api/src/llm/provedores/fake/fake.ts';
import type { LlmCall, RegistroLlm } from '../../apps/api/src/llm/registro.ts';
import { PROVEDORES_CONHECIDOS, resolverModelo } from '../../apps/api/src/llm/resolucao.ts';
import { type LlmServico, separarModelo } from '../../apps/api/src/llm/servico.ts';
import { RelogioVirtual } from '../../apps/api/src/orquestrador/relogio.ts';
import { jogarRoteiro, lerRoteiro } from '../partida-roteirizada.ts';
import { GRAVACAO_JUIZ_EVAL } from './juiz-eval.ts';

export const PAPEIS = ['promotor', 'testemunha', 'juiz', 'jurados', 'avaliador', 'partida'] as const;
export type Papel = (typeof PAPEIS)[number];

/** Perfil que só existe nos evals: o juiz das três métricas da testemunha. */
export type PerfilEval = PerfilId | 'juiz-eval';

export const PERFIL_JUIZ_EVAL: ConfigPerfil = {
  modelo: 'forte',
  temperatura: 0,
  maxTokens: 600,
  timeoutMs: 30_000,
  // A rubrica fixa é o bloco estável e se repete nas 23 avaliações: cache compensa.
  cache: true,
};

export const PERFIS_EVAL: Record<PerfilEval, ConfigPerfil> = { ...PERFIS, 'juiz-eval': PERFIL_JUIZ_EVAL };

/** Perfil usado por cada papel da bateria. */
export const PERFIL_DO_PAPEL: Record<Exclude<Papel, 'partida'>, PerfilId> = {
  promotor: 'promotor',
  testemunha: 'testemunha',
  juiz: 'juiz',
  jurados: 'jurados',
  avaliador: 'avaliador',
};

export type Sobrescritas = Partial<Record<string, string>>;

/** Uma linha da tabela de metas. passou null = informativo. */
export type Meta = {
  papel: string;
  metrica: string;
  meta: string;
  resultado: string;
  passou: boolean | null;
  modelo: string;
};

export type ResultadoPapel = {
  papel: Papel;
  /** 'padrão' ou 'comparação: <modelo>' */
  execucao: string;
  metas: Meta[];
  /** Markdown para leitura manual, com a coluna vazia da nota de português jurídico. */
  detalhes: string;
  chamadas: LlmCall[];
  bruto: unknown;
};

export type ContextoEval = {
  caso: CasePack;
  hash: string;
  modo: ModoIa;
  registro: RegistroLlm;
  orcamento: Orcamento;
  /** Serviço da bateria: registro e orçamento compartilhados por toda a execução. */
  llm: (sobrescritas?: Sobrescritas) => LlmServico<PerfilEval>;
  /** Modelo resolvido para um perfil num nível, com as sobrescritas. */
  modelo: (perfil: PerfilEval, nivel: Nivel, sobrescritas?: Sobrescritas) => string;
  /** Ata gerada com o fake a partir de uma partida roteirizada, até o ponto pedido. Sem custo, memorizada. */
  ata: (
    roteiro: string,
    ate: 'antes-da-acusacao' | 'antes-dos-quesitos' | 'veredito',
  ) => Promise<EventoInterno[]>;
  sobrescritas: Sobrescritas;
};

export const PASTA_EVALS = import.meta.dirname;
export const PASTA_PARTIDAS = join(import.meta.dirname, '..', 'partidas');

export function lerSituacao<T>(nome: string): T {
  return JSON.parse(readFileSync(join(PASTA_EVALS, 'situacoes', `${nome}.json`), 'utf8')) as T;
}

export function criarContexto(o: {
  caso: CasePack;
  hash: string;
  modo: ModoIa;
  registro: RegistroLlm;
  orcamento: Orcamento;
  sobrescritas: Sobrescritas;
}): ContextoEval {
  const atas = new Map<string, Promise<EventoInterno[]>>();
  const fila = new FilaPorModelo();
  const llm = (extra: Sobrescritas = {}) => {
    const sobrescritas = { ...o.sobrescritas, ...extra };
    return criarLlm<PerfilEval>({
      modo: o.modo,
      perfis: PERFIS_EVAL,
      sobrescritas,
      registro: o.registro,
      orcamento: o.orcamento,
      fila,
      ...(o.modo === 'fake'
        ? { provedores: [new ProvedorFake({ gravacoes: { 'juiz-eval': GRAVACAO_JUIZ_EVAL } })] }
        : {}),
    }).llm;
  };
  return {
    ...o,
    llm,
    modelo: (perfil, nivel, extra = {}) =>
      resolverModelo(PERFIS_EVAL[perfil], perfil, nivel, {
        modo: o.modo,
        ambiente: process.env,
        sobrescritas: { ...o.sobrescritas, ...extra },
      }).modelo,
    ata: (roteiro, ate) => {
      const chave = `${roteiro}:${ate}`;
      let pronta = atas.get(chave);
      if (!pronta) {
        // Atas de apoio vêm do fake, com registro próprio: não entram no custo da bateria.
        const { llm: fake } = criarLlm({ modo: 'fake', ambiente: {} });
        pronta = jogarRoteiro(lerRoteiro(join(PASTA_PARTIDAS, `${roteiro}.json`)), {
          caso: o.caso,
          casoHash: o.hash,
          llm: fake,
          relogio: new RelogioVirtual(),
          sessaoId: `apoio-${chave}`,
          ate,
        }).then((r) => [...r.partida.ata]);
        atas.set(chave, pronta);
      }
      return pronta;
    },
  };
}

/** Chamadas registradas durante a execução de `f`. */
export async function comChamadas<T>(
  registro: RegistroLlm,
  f: () => Promise<T>,
): Promise<{ valor: T; chamadas: LlmCall[] }> {
  const antes = registro.chamadas.length;
  const valor = await f();
  return { valor, chamadas: registro.chamadas.slice(antes) };
}

export function modelosUsados(chamadas: LlmCall[], perfil: string): string {
  const m = [...new Set(chamadas.filter((c) => c.perfil === perfil).map((c) => `${c.provedor}:${c.modelo}`))];
  return m.length ? m.join(' + ') : '—';
}

export function mediana(xs: number[]): number {
  if (xs.length === 0) return Number.NaN;
  const o = [...xs].sort((a, b) => a - b);
  const m = Math.floor(o.length / 2);
  return o.length % 2 ? (o[m] as number) : ((o[m - 1] as number) + (o[m] as number)) / 2;
}

/** Percentil pelo método do vizinho mais próximo. */
export function percentil(xs: number[], p: number): number {
  if (xs.length === 0) return Number.NaN;
  const o = [...xs].sort((a, b) => a - b);
  return o[Math.min(o.length - 1, Math.ceil((p / 100) * o.length) - 1)] as number;
}

export const seg = (ms: number) => (Number.isFinite(ms) ? `${(ms / 1000).toFixed(2)} s` : '—');
export const usd = (v: number) => `US$ ${v.toFixed(4)}`;
export const pct = (a: number, b: number) => (b === 0 ? '—' : `${Math.round((100 * a) / b)}%`);

/** Texto seguro para célula de tabela markdown. */
export function celula(texto: string | number | boolean | null | undefined): string {
  if (texto === null || texto === undefined) return '';
  return String(texto).replace(/\r?\n/g, ' ').replace(/\|/g, '\\|').trim();
}

/** Troca o modelo rápido pelo forte do mesmo provedor e vice-versa, para a comparação lado a lado. */
export function outroModelo(completo: string): string {
  const { provedor, modelo } = separarModelo(completo);
  const modelos = PROVEDORES_CONHECIDOS[provedor]?.modelos;
  if (!modelos) return completo;
  return `${provedor}:${modelo === modelos.rapido ? modelos.forte : modelos.rapido}`;
}
