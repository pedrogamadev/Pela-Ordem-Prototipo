import type { Nivel } from '@pela-ordem/contracts';
import { type ConfigPerfil, variavelDoPerfil } from './perfis.ts';
import { precoDe } from './precos.ts';

export type ModeloResolvido = { modelo: string; reserva?: string };

export type OpcoesResolucao = {
  /** 'fake': tudo resolve para fake:<perfil>, como no M3. */
  modo: 'real' | 'fake';
  ambiente?: Record<string, string | undefined>;
  /** `--perfil papel=provedor:modelo` dos evals. Vale para todos os níveis. */
  sobrescritas?: Partial<Record<string, string>>;
};

export type InfoProvedor = { precisaDeChave: boolean; variavelDaChave?: string };

/** Provedores que existem no código. Um provedor novo entra aqui e em fabrica.ts. */
export const PROVEDORES_CONHECIDOS: Record<string, InfoProvedor> = {
  anthropic: { precisaDeChave: true, variavelDaChave: 'ANTHROPIC_API_KEY' },
  fake: { precisaDeChave: false },
};

/** Sobrescrita do eval → LLM_<PERFIL> → porNivel → modelo. A reserva vem do perfil. */
export function resolverModelo(
  cfg: ConfigPerfil,
  perfil: string,
  nivel: Nivel,
  o: OpcoesResolucao,
): ModeloResolvido {
  if (o.modo === 'fake') return { modelo: `fake:${perfil}` };
  const doAmbiente = o.ambiente?.[variavelDoPerfil(perfil)]?.trim();
  const modelo = o.sobrescritas?.[perfil] ?? (doAmbiente || undefined) ?? cfg.porNivel?.[nivel] ?? cfg.modelo;
  return cfg.reserva && cfg.reserva !== modelo ? { modelo, reserva: cfg.reserva } : { modelo };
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
