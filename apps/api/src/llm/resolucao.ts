import type { Nivel } from '@pela-ordem/contracts';
import { type Categoria, type ConfigPerfil, variavelDoPerfil } from './perfis.ts';
import { precoDe } from './precos.ts';

export type ModeloResolvido = { modelo: string; reserva?: string };

export type OpcoesResolucao = {
  /** 'fake': tudo resolve para fake:<perfil>, como no M3. */
  modo: 'real' | 'fake';
  ambiente?: Record<string, string | undefined>;
  /** `--perfil papel=provedor:modelo` dos evals. Vale para todos os níveis. */
  sobrescritas?: Partial<Record<string, string>>;
};

export type InfoProvedor = {
  precisaDeChave: boolean;
  variavelDaChave?: string;
  /** O modelo de cada categoria dos perfis. Sem isto, o provedor não pode ser o LLM_PROVEDOR. */
  modelos?: Record<Categoria, string>;
  /** Os únicos perfis que recebem o modelo forte; os outros caem no rápido. Sem isto, todos podem. */
  fortePara?: readonly string[];
};

/** Provedores que existem no código. Um provedor novo entra aqui e em fabrica.ts. */
export const PROVEDORES_CONHECIDOS: Record<string, InfoProvedor> = {
  anthropic: {
    precisaDeChave: true,
    variavelDaChave: 'ANTHROPIC_API_KEY',
    modelos: { forte: 'claude-sonnet-5-5', rapido: 'claude-haiku-5-5' },
  },
  google: {
    precisaDeChave: true,
    variavelDaChave: 'GEMINI_API_KEY',
    modelos: { forte: 'gemini-3.8-flash', rapido: 'gemini-3.5-flash-lite' },
    // Na camada gratuita o 3.8 Flash só aceita 20 pedidos por dia; o Flash-Lite, 500.
    fortePara: ['avaliador'],
  },
  fake: { precisaDeChave: false },
};

/** Com IA real e sem LLM_PROVEDOR. */
const PROVEDOR_PADRAO = 'anthropic';

/** LLM_PROVEDOR: a IA que o sistema inteiro usa. Vazio = nenhuma escolhida. */
export function provedorEscolhido(ambiente: OpcoesResolucao['ambiente'] = {}): string | undefined {
  return ambiente.LLM_PROVEDOR?.trim().toLowerCase() || undefined;
}

const ehCategoria = (m: string): m is Categoria => m === 'forte' || m === 'rapido';

/** 'forte' vira 'google:gemini-3.8-flash'. O que já é 'provedor:modelo' fica como está. */
function completar(modelo: string, provedor: string): string {
  if (!ehCategoria(modelo)) return modelo;
  return `${provedor}:${PROVEDORES_CONHECIDOS[provedor]?.modelos?.[modelo] ?? modelo}`;
}

/**
 * Sobrescrita do eval → LLM_<PERFIL> → porNivel → modelo. Categoria vira o modelo do LLM_PROVEDOR. A reserva
 * vem do perfil e sai do provedor do modelo escolhido: ninguém precisa da chave de outra IA só por causa dela.
 */
export function resolverModelo(
  cfg: ConfigPerfil,
  perfil: string,
  nivel: Nivel,
  o: OpcoesResolucao,
): ModeloResolvido {
  if (o.modo === 'fake') return { modelo: `fake:${perfil}` };
  const doAmbiente = o.ambiente?.[variavelDoPerfil(perfil)]?.trim();
  const provedor = provedorEscolhido(o.ambiente) ?? PROVEDOR_PADRAO;
  const { fortePara } = PROVEDORES_CONHECIDOS[provedor] ?? {};
  const doPerfil = cfg.porNivel?.[nivel] ?? cfg.modelo;
  const permitido = doPerfil === 'forte' && fortePara && !fortePara.includes(perfil) ? 'rapido' : doPerfil;
  const modelo = completar(o.sobrescritas?.[perfil] ?? (doAmbiente || undefined) ?? permitido, provedor);
  const reserva = cfg.reserva && completar(cfg.reserva, modelo.split(':')[0] ?? '');
  return reserva && reserva !== modelo ? { modelo, reserva } : { modelo };
}

/** Os modelos que os perfis usam, sem repetir e sem as reservas. */
export function modelosEmUso(
  perfis: Record<string, ConfigPerfil>,
  niveis: readonly Nivel[],
  o: OpcoesResolucao,
): string[] {
  const todos = Object.entries(perfis).flatMap(([perfil, cfg]) =>
    niveis.map((nivel) => resolverModelo(cfg, perfil, nivel, o).modelo),
  );
  return [...new Set(todos)];
}

/**
 * Confere cada perfil em cada nível antes de qualquer chamada: provedor registrado, chave presente quando o
 * provedor precisa e preço cadastrado. Devolve todos os problemas de uma vez, dizendo perfil, nível e o que falta.
 */
export function validarPerfis(
  perfis: Record<string, ConfigPerfil>,
  niveis: readonly Nivel[],
  o: OpcoesResolucao,
  provedores: Record<string, InfoProvedor> = PROVEDORES_CONHECIDOS,
): string[] {
  const escolhido = provedorEscolhido(o.ambiente);
  if (o.modo === 'real' && escolhido && !provedores[escolhido]?.modelos) {
    const validos = Object.keys(provedores).filter((p) => provedores[p]?.modelos);
    return [
      `LLM_PROVEDOR="${escolhido}" não é uma IA disponível. Em apps/api/.env, use ${validos.join(' ou ')}`,
    ];
  }
  const erros = new Set<string>();
  for (const [perfil, cfg] of Object.entries(perfis)) {
    for (const nivel of niveis) {
      const r = resolverModelo(cfg, perfil, nivel, o);
      const alvos: [string, string][] = [['', r.modelo]];
      if (r.reserva) alvos.push([' (reserva)', r.reserva]);
      for (const [rotulo, modelo] of alvos) {
        const onde = `perfil ${perfil}, nível ${nivel}${rotulo}`;
        const i = modelo.indexOf(':');
        if (i <= 0) {
          erros.add(`${onde}: "${modelo}" não está no formato provedor:modelo`);
          continue;
        }
        const provedor = modelo.slice(0, i);
        const info = provedores[provedor];
        if (!info) {
          erros.add(`${onde}: provedor "${provedor}" não registrado (modelo ${modelo})`);
          continue;
        }
        if (info.precisaDeChave && info.variavelDaChave && !o.ambiente?.[info.variavelDaChave]?.trim()) {
          erros.add(`${onde}: o modelo ${modelo} precisa de ${info.variavelDaChave} em apps/api/.env`);
        }
        if (!precoDe(modelo))
          erros.add(`${onde}: o modelo ${modelo} não tem preço em apps/api/src/llm/precos.ts`);
      }
    }
  }
  return [...erros];
}
