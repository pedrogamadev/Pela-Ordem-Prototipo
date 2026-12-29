import type { Nivel } from '@pela-ordem/contracts';
import type { FilaPorModelo } from './fila.ts';
import { InterruptorDeIa } from './interruptor.ts';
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
  type OpcoesResolucao,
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

/** O que as duas montagens têm em comum: perfis, níveis e de onde sai o modelo de cada um. */
function preparar<P extends string>(o: OpcoesFabrica<P>) {
  const perfis = (o.perfis ?? PERFIS) as Record<P, ConfigPerfil>;
  const niveis = o.niveis ?? NIVEIS_DO_JOGO;
  const resolucao = (modo: ModoIa): OpcoesResolucao => ({
    modo,
    ambiente: o.ambiente ?? process.env,
    ...(o.sobrescritas ? { sobrescritas: o.sobrescritas } : {}),
  });
  return {
    papeis: Object.keys(perfis) as P[],
    resolver: (modo: ModoIa, perfil: P, nivel: Nivel) =>
      resolverModelo(perfis[perfil], perfil, nivel, resolucao(modo)),
    problemas: (modo: ModoIa) => validarPerfis(perfis, niveis, resolucao(modo)),
    modelos: (modo: ModoIa) => modelosEmUso(perfis, niveis, resolucao(modo)),
    perfis,
    niveis,
  };
}

/** Só os provedores que os perfis usam: nenhum outro precisa de chave. */
function criarProvedores<P extends string>(
  { papeis, niveis, resolver }: ReturnType<typeof preparar<P>>,
  modo: ModoIa,
): ProvedorLlm[] {
  const usados = new Set<string>();
  for (const perfil of papeis) {
    for (const nivel of niveis) {
      const r = resolver(modo, perfil, nivel);
      for (const m of [r.modelo, r.reserva]) if (m) usados.add(m.split(':')[0] ?? '');
    }
  }
  return [...usados].map((nome) => {
    const criar = CRIADORES[nome];
    if (!criar) throw new ErroDeConfiguracao([`provedor "${nome}" sem fábrica em llm/fabrica.ts`]);
    return criar();
  });
}

function montar<P extends string>(
  o: OpcoesFabrica<P>,
  perfis: Record<P, ConfigPerfil>,
  provedores: ProvedorLlm[],
  resolver: LlmMontado<P>['resolver'],
  modelos: string[],
): LlmMontado<P> {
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
  return { llm, registro, orcamento, resolver, modelos };
}

/**
 * Valida os perfis em todos os níveis (provedor registrado, chave, preço) antes de qualquer chamada e monta o
 * serviço. Com `modo: 'fake'`, todo perfil vira fake:<perfil>, sem chave e sem custo.
 */
export function criarLlm<P extends string = PerfilId>(o: OpcoesFabrica<P>): LlmMontado<P> {
  const base = preparar(o);
  const problemas = base.problemas(o.modo);
  if (problemas.length > 0) throw new ErroDeConfiguracao(problemas);
  return montar(
    o,
    base.perfis,
    o.provedores ?? criarProvedores(base, o.modo),
    (perfil, nivel) => base.resolver(o.modo, perfil, nivel),
    base.modelos(o.modo),
  );
}

export type LlmAlternavel<P extends string> = LlmMontado<P> & {
  interruptor: InterruptorDeIa<P>;
  /** O provedor das respostas gravadas, para simular falhas. */
  fake: ProvedorFake;
};

/**
 * As duas IAs prontas no mesmo serviço, com o mesmo registro e o mesmo orçamento: o interruptor diz qual delas
 * cada papel usa, e `modo` é só como ele começa. Se a real não puder ser usada, o jogo abre com a gravada e o
 * interruptor diz o que falta. Pedir para começar na real sem poder é erro. `provedores` são os da IA real.
 */
export function criarLlmAlternavel<P extends string = PerfilId>(
  o: OpcoesFabrica<P> & { fake?: ProvedorFake },
): LlmAlternavel<P> {
  const base = preparar(o);
  const problemas = base.problemas('real');
  if (o.modo === 'real' && problemas.length > 0) throw new ErroDeConfiguracao(problemas);
  const interruptor = new InterruptorDeIa<P>(base.papeis, o.modo, problemas);
  const fake = o.fake ?? new ProvedorFake();
  const reais = problemas.length > 0 ? [] : (o.provedores ?? criarProvedores(base, 'real'));
  const montado = montar(
    o,
    base.perfis,
    [...reais.filter((p) => p.id !== 'fake'), fake],
    (perfil, nivel) => base.resolver(interruptor.modoDe(perfil), perfil, nivel),
    base.modelos(o.modo),
  );
  return { ...montado, interruptor, fake };
}

/** Atalho do M3: serviço com o provedor fake. */
export function criarLlmFake(registro = new RegistroLlm()): {
  llm: LlmServico<PerfilId>;
  registro: RegistroLlm;
} {
  const { llm } = criarLlm<PerfilId>({ modo: 'fake', registro });
  return { llm, registro };
}
