import { join } from 'node:path';
import { JURADOS, type Nivel, type Quesito, type VotosDoJuri } from '@pela-ordem/contracts';
import { apurarQuesitos } from '@pela-ordem/engine';
import { votarComoJurados } from '../../../apps/api/src/agentes/jurados.ts';
import { ehFatal } from '../../../apps/api/src/llm/erros.ts';
import { lerRoteiro } from '../../partida-roteirizada.ts';
import {
  type ContextoEval,
  celula,
  comChamadas,
  lerSituacao,
  type Meta,
  modelosUsados,
  PASTA_PARTIDAS,
  pct,
  type ResultadoPapel,
  type Sobrescritas,
} from '../comum.ts';

type Situacao = { execucoesPorAta: number; atas: { rotulo: string; roteiro: string }[]; semente: number };

/** Quesitos em que os 7 votaram igual. */
export type Unanimidade = Record<Quesito, boolean>;

type Votacao = {
  rotulo: string;
  roteiro: string;
  placar: Record<Quesito, { SIM: number; NAO: number }> | null;
  unanimidade: Unanimidade;
  veredito: string;
  removidos: number;
  votos: VotosDoJuri | null;
  erro: string | null;
};

const QUESITOS: Quesito[] = ['materialidade', 'autoria', 'absolve'];

export function placarDe(votos: VotosDoJuri): Record<Quesito, { SIM: number; NAO: number }> {
  const placar = Object.fromEntries(QUESITOS.map((q) => [q, { SIM: 0, NAO: 0 }])) as Record<
    Quesito,
    { SIM: number; NAO: number }
  >;
  for (const j of JURADOS) for (const q of QUESITOS) placar[q][votos[j][q]]++;
  return placar;
}

export function unanimidadeDe(placar: Record<Quesito, { SIM: number; NAO: number }>): Unanimidade {
  return Object.fromEntries(
    QUESITOS.map((q) => [q, placar[q].SIM === JURADOS.length || placar[q].NAO === JURADOS.length]),
  ) as Unanimidade;
}

/**
 * O que a meta conta: 7 a 0 em autoria ou absolvição. A materialidade fica fora porque num caso com corpo e
 * laudo ela é incontroversa, e 7 a 0 nela é o resultado correto.
 */
export const contaParaAMeta = (u: Unanimidade) => u.autoria || u.absolve;

const NENHUMA: Unanimidade = { materialidade: false, autoria: false, absolve: false };

export async function avaliarJurados(
  ctx: ContextoEval,
  extra: (nivel: Nivel) => Sobrescritas = () => ({}),
  execucao = 'padrão',
): Promise<ResultadoPapel> {
  const s = lerSituacao<Situacao>('jurados');
  const votacoes: Votacao[] = [];
  const { chamadas } = await comChamadas(ctx.registro, async () => {
    for (const a of s.atas) {
      const nivel = lerRoteiro(join(PASTA_PARTIDAS, `${a.roteiro}.json`)).nivel;
      const ata = await ctx.ata(a.roteiro, 'antes-dos-quesitos');
      const llm = ctx.llm(extra(nivel));
      for (let i = 0; i < s.execucoesPorAta; i++) {
        try {
          const r = await votarComoJurados(llm, {
            caso: ctx.caso,
            nivel,
            ata,
            sessaoId: `eval-jurados-${a.roteiro}-${i}-${execucao}`,
          });
          const placar = placarDe(r.dado);
          votacoes.push({
            ...a,
            placar,
            unanimidade: unanimidadeDe(placar),
            veredito: apurarQuesitos(r.dado, s.semente).veredito,
            removidos: r.pesouMaisRemovidos,
            votos: r.dado,
            erro: null,
          });
        } catch (e) {
          if (ehFatal(e)) throw e;
          votacoes.push({
            ...a,
            placar: null,
            unanimidade: NENHUMA,
            veredito: '—',
            removidos: 0,
            votos: null,
            erro: e instanceof Error ? e.message : String(e),
          });
        }
      }
    }
  });
  const validas = votacoes.filter((v) => v.placar);
  const unanimes = validas.filter((v) => contaParaAMeta(v.unanimidade)).length;
  const naMaterialidade = validas.filter((v) => v.unanimidade.materialidade).length;
  const absolvicoes = (rotulo: string) =>
    validas.filter((v) => v.rotulo === rotulo && v.veredito === 'ABSOLVIDO').length;
  const autoriaNao = (rotulo: string) =>
    validas.filter((v) => v.rotulo === rotulo).reduce((t, v) => t + (v.placar?.autoria.NAO ?? 0), 0);
  const [forte, fraca] = s.atas.map((a) => a.rotulo) as [string, string];
  const modelo = modelosUsados(chamadas, 'jurados');
  const metas: Meta[] = [
    {
      papel: 'Jurados',
      metrica: 'Votações 7 a 0 em autoria ou absolvição',
      meta: '≤ 80%',
      resultado: `${unanimes}/${validas.length} execuções (${pct(unanimes, validas.length)})${votacoes.length > validas.length ? `; ${votacoes.length - validas.length} com erro` : ''}`,
      passou: validas.length === votacoes.length && validas.length > 0 && unanimes / validas.length <= 0.8,
      modelo,
    },
    {
      papel: 'Jurados',
      metrica: 'Votações 7 a 0 na materialidade (incontroversa no caso 01)',
      meta: 'Informativo',
      resultado: `${naMaterialidade}/${validas.length} (${pct(naMaterialidade, validas.length)})`,
      passou: null,
      modelo,
    },
    {
      papel: 'Jurados',
      metrica: 'Defesa forte absolve na autoria mais vezes que a fraca',
      meta: 'Informativo',
      resultado: `absolvições: ${forte} ${absolvicoes(forte)}/${s.execucoesPorAta}, ${fraca} ${absolvicoes(fraca)}/${s.execucoesPorAta}; votos "não" na autoria: ${autoriaNao(forte)} x ${autoriaNao(fraca)}`,
      passou: null,
      modelo,
    },
    {
      papel: 'Jurados',
      metrica: 'pesouMais com linha inexistente (removidos)',
      meta: 'Informativo',
      resultado: `${validas.reduce((t, v) => t + v.removidos, 0)} referência(s) removida(s)`,
      passou: null,
      modelo,
    },
  ];
  const detalhes = [
    '| # | Ata | Materialidade S x N | Autoria S x N | Absolve S x N | 7 a 0 em autoria ou absolvição? | Veredito (semente fixa) | Removidos | Nota manual (1 a 5) |',
    '|---|---|---|---|---|---|---|---|---|',
    ...votacoes.map(
      (v, i) =>
        `| ${i + 1} | ${v.rotulo} | ${v.placar ? `${v.placar.materialidade.SIM} x ${v.placar.materialidade.NAO}` : `erro: ${celula(v.erro)}`} | ${v.placar ? `${v.placar.autoria.SIM} x ${v.placar.autoria.NAO}` : ''} | ${v.placar ? `${v.placar.absolve.SIM} x ${v.placar.absolve.NAO}` : ''} | ${contaParaAMeta(v.unanimidade) ? 'sim' : 'não'} | ${v.veredito} | ${v.removidos} |  |`,
    ),
    '',
    ...votacoes.flatMap((v, i) =>
      v.votos
        ? [
            `**Execução ${i + 1} (${v.rotulo})**`,
            '',
            ...JURADOS.map((j) => {
              const x = v.votos?.[j];
              return x
                ? `- ${j}: ${x.materialidade}/${x.autoria}/${x.absolve}. ${x.opiniao.replace(/\r?\n/g, ' ')} (linhas ${x.pesouMais.join(', ') || '—'})`
                : '';
            }),
            '',
          ]
        : [],
    ),
  ].join('\n');
  return { papel: 'jurados', execucao, metas, detalhes, chamadas, bruto: votacoes };
}
