import type { Nivel } from '@pela-ordem/contracts';
import type { FilaPorModelo } from './fila.ts';
import { Orcamento, orcamentoDoAmbiente } from './orcamento.ts';
import { type ConfigPerfil, PERFIS } from './perfis.ts';
import type { PerfilId } from './porta.ts';
import { ProvedorAnthropic } from './provedores/anthropic/anthropic.ts';
import { ProvedorFake } from './provedores/fake/fake.ts';
import { ProvedorGoogle } from './provedores/google/google.ts';
import type { ProvedorLlm } from './provedores/tipos.ts';
import { RegistroLlm } from './registro.ts';
import {
  type ModeloResolvido,
  modelosEmUso,
  provedorEscolhido,
  resolverModelo,
  validarPerfis,
} from './resolucao.ts';
import { LlmServico } from './servico.ts';

export type ModoIa = 'real' | 'fake';

/** `--ia` manda. Sem ele, vale a IA de LLM_PROVEDOR; sem as duas coisas, as respostas gravadas. */
export function lerModoIa(ia: string | undefined, ambiente: Record<string, string | undefined>): ModoIa {
  if (ia === undefined) return provedorEscolhido(ambiente) ? 'real' : 'fake';
  if (ia !== 'fake' && ia !== 'real') throw new Error('--ia precisa ser fake ou real');
  return ia;
}

export const NIVEIS_DO_JOGO: readonly Nivel[] = ['FACIL', 'MEDIO'];

export class ErroDeConfiguracao extends Error {
  constructor(readonly problemas: string[]) {
    super(`Configuração de IA inválida:\n${problemas.map((p) => `  - ${p}`).join('\n')}`);
    this.name = 'ErroDeConfiguracao';
  }
}

export type OpcoesFabrica<P extends string> = {
  modo: ModoIa;
  perfis?: Record<P, ConfigPerfil>;
  niveis?: readonly Nivel[];
  /** `--perfil papel=provedor:modelo` dos evals. */
  sobrescritas?: Partial<Record<string, string>>;
  ambiente?: Record<string, string | undefined>;
  registro?: RegistroLlm;
  orcamento?: Orcamento;
  fila?: FilaPorModelo;
  /** Provedores já montados (testes). Sem isto, a fábrica cria só os provedores que os perfis usam. */
  provedores?: ProvedorLlm[];
  esperar?: (ms: number) => Promise<void>;
  maxChamadasPorSessao?: number;
};

export type LlmMontado<P extends string> = {
  llm: LlmServico<P>;
  registro: RegistroLlm;
  orcamento: Orcamento;
  resolver: (perfil: P, nivel: Nivel) => ModeloResolvido;
  /** Os modelos que esta montagem usa, para mostrar no terminal. */
  modelos: string[];
};

const CRIADORES: Record<string, () => ProvedorLlm> = {
  anthropic: () => new ProvedorAnthropic(),
  google: () => new ProvedorGoogle(),
  fake: () => new ProvedorFake(),
};

/**
 * Valida os perfis em todos os níveis (provedor registrado, chave, preço) antes de qualquer chamada e monta o
 * serviço. Com `modo: 'fake'`, todo perfil vira fake:<perfil>, sem chave e sem custo.
 */
export function criarLlm<P extends string = PerfilId>(o: OpcoesFabrica<P>): LlmMontado<P> {
  const perfis = (o.perfis ?? PERFIS) as Record<P, ConfigPerfil>;
  const niveis = o.niveis ?? NIVEIS_DO_JOGO;
  const ambiente = o.ambiente ?? process.env;
  const opcoesResolucao = {
    modo: o.modo,
    ambiente,
    ...(o.sobrescritas ? { sobrescritas: o.sobrescritas } : {}),
  };
  const problemas = validarPerfis(perfis, niveis, opcoesResolucao);
  if (problemas.length > 0) throw new ErroDeConfiguracao(problemas);

  const resolver = (perfil: P, nivel: Nivel) =>
    resolverModelo(perfis[perfil], perfil, nivel, opcoesResolucao);
  let provedores = o.provedores;
  if (!provedores) {
    const usados = new Set<string>();
    for (const perfil of Object.keys(perfis) as P[]) {
      for (const nivel of niveis) {
        const r = resolver(perfil, nivel);
        for (const m of [r.modelo, r.reserva]) if (m) usados.add(m.split(':')[0] ?? '');
      }
    }
    provedores = [...usados].map((nome) => {
      const criar = CRIADORES[nome];
      if (!criar) throw new ErroDeConfiguracao([`provedor "${nome}" sem fábrica em llm/fabrica.ts`]);
      return criar();
    });
  }
  const registro = o.registro ?? new RegistroLlm();
  const orcamento = o.orcamento ?? new Orcamento(orcamentoDoAmbiente());
  const llm = new LlmServico<P>({
    provedores,
    perfis,
    resolver,
    registro,
    orcamento,
    ...(o.fila ? { fila: o.fila } : {}),
    ...(o.esperar ? { esperar: o.esperar } : {}),
    ...(o.maxChamadasPorSessao ? { maxChamadasPorSessao: o.maxChamadasPorSessao } : {}),
  });
  return { llm, registro, orcamento, resolver, modelos: modelosEmUso(perfis, niveis, opcoesResolucao) };
}

/** Atalho do M3: serviço com o provedor fake. */
export function criarLlmFake(registro = new RegistroLlm()): {
  llm: LlmServico<PerfilId>;
  registro: RegistroLlm;
} {
  const { llm } = criarLlm<PerfilId>({ modo: 'fake', registro });
  return { llm, registro };
}
