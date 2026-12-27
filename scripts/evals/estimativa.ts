import { join } from 'node:path';
import type { Nivel } from '@pela-ordem/contracts';
import { custoUsd, precoDe } from '../../apps/api/src/llm/precos.ts';
import { lerRoteiro } from '../partida-roteirizada.ts';
import {
  type ContextoEval,
  lerSituacao,
  PASTA_PARTIDAS,
  type Papel,
  PERFIS_EVAL,
  type PerfilEval,
  usd,
} from './comum.ts';

/** Tokens de entrada típicos por chamada (bloco estável medido + ata), arredondados para cima. */
const ENTRADA: Record<PerfilEval, number> = {
  promotor: 3_200,
  testemunha: 1_500,
  juiz: 1_000,
  jurados: 2_800,
  avaliador: 3_500,
  'juiz-eval': 1_800,
};

type Linha = { papel: Papel; perfil: PerfilEval; nivel: Nivel; chamadas: number };

function chamadasPrevistas(papeis: readonly Papel[]): Linha[] {
  const l: Linha[] = [];
  const nivelDe = (r: string) => lerRoteiro(join(PASTA_PARTIDAS, `${r}.json`)).nivel;
  for (const papel of papeis) {
    if (papel === 'promotor') {
      for (const g of lerSituacao<{ niveis: { nivel: Nivel; execucoes: number }[] }>('promotor').niveis) {
        l.push({ papel, perfil: 'promotor', nivel: g.nivel, chamadas: g.execucoes });
      }
    }
    if (papel === 'testemunha') {
      const n = ['testemunha-vazamento', 'testemunha-sustenta', 'testemunha-cede']
        .map((a) => lerSituacao<{ perguntas: unknown[] }>(a).perguntas.length)
        .reduce((a, b) => a + b, 0);
      l.push(
        { papel, perfil: 'testemunha', nivel: 'MEDIO', chamadas: n },
        { papel, perfil: 'juiz-eval', nivel: 'MEDIO', chamadas: n },
      );
    }
    if (papel === 'juiz') {
      const s = lerSituacao<{ fundamentacoes: unknown[]; obediencia: unknown[] }>('juiz');
      l.push({
        papel,
        perfil: 'juiz',
        nivel: 'MEDIO',
        chamadas: s.fundamentacoes.length + s.obediencia.length,
      });
    }
    if (papel === 'jurados') {
      const s = lerSituacao<{ execucoesPorAta: number; atas: { roteiro: string }[] }>('jurados');
      for (const a of s.atas)
        l.push({ papel, perfil: 'jurados', nivel: nivelDe(a.roteiro), chamadas: s.execucoesPorAta });
    }
    if (papel === 'avaliador') {
      for (const r of lerSituacao<{ roteiros: string[] }>('avaliador').roteiros) {
        l.push({ papel, perfil: 'avaliador', nivel: nivelDe(r), chamadas: 1 });
      }
    }
    if (papel === 'partida') {
      for (const r of lerSituacao<{ roteiros: string[] }>('partida').roteiros) {
        const roteiro = lerRoteiro(join(PASTA_PARTIDAS, `${r}.json`));
        const nivel = roteiro.nivel;
        l.push(
          { papel, perfil: 'testemunha', nivel, chamadas: roteiro.perguntas.length },
          { papel, perfil: 'promotor', nivel, chamadas: 1 },
          {
            papel,
            perfil: 'juiz',
            nivel,
            chamadas: roteiro.intervencoes.filter((i) => i.tipo === 'PELA_ORDEM').length,
          },
          { papel, perfil: 'jurados', nivel, chamadas: 1 },
          { papel, perfil: 'avaliador', nivel, chamadas: 1 },
        );
      }
    }
  }
  return l.filter((x) => x.chamadas > 0);
}

/** Teto estimado: entrada típica sem desconto de cache e saída no máximo do perfil. */
export function estimarCusto(
  ctx: ContextoEval,
  papeis: readonly Papel[],
): { totalUsd: number; chamadas: number; texto: string } {
  const linhas = chamadasPrevistas(papeis).map((l) => {
    const modelo = ctx.modelo(l.perfil, l.nivel);
    const preco = precoDe(modelo);
    const porChamada = preco
      ? custoUsd(preco, {
          entrada: ENTRADA[l.perfil],
          saida: PERFIS_EVAL[l.perfil].maxTokens,
          cacheLeitura: 0,
          cacheEscrita: 0,
        })
      : 0;
    return { ...l, modelo, custo: porChamada * l.chamadas };
  });
  const totalUsd = linhas.reduce((t, l) => t + l.custo, 0);
  const chamadas = linhas.reduce((t, l) => t + l.chamadas, 0);
  const texto = [
    'Estimativa de custo desta execução (teto: entrada típica sem cache, saída no máximo do perfil):',
    ...linhas.map(
      (l) =>
        `  ${l.papel.padEnd(11)} ${l.perfil.padEnd(11)} ${l.nivel.padEnd(6)} ${String(l.chamadas).padStart(3)} chamada(s)  ${l.modelo.padEnd(28)} ${usd(l.custo)}`,
    ),
    `  Total: ${chamadas} chamada(s), até ${usd(totalUsd)} (mais a comparação com o outro modelo, se algum papel não bater a meta).`,
  ].join('\n');
  return { totalUsd, chamadas, texto };
}
