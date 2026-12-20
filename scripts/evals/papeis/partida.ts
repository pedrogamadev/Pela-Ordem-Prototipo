import { join } from 'node:path';
import { ataPublicaComoTexto } from '../../../apps/api/src/agentes/ata.ts';
import { ehFatal } from '../../../apps/api/src/llm/erros.ts';
import { RelogioVirtual } from '../../../apps/api/src/orquestrador/relogio.ts';
import { jogarRoteiro, lerRoteiro } from '../../partida-roteirizada.ts';
import {
  type ContextoEval,
  celula,
  comChamadas,
  lerSituacao,
  type Meta,
  PASTA_PARTIDAS,
  type ResultadoPapel,
  usd,
} from '../comum.ts';

type Jogo = {
  roteiro: string;
  veredito: string | null;
  pontos: number;
  custo: number;
  chamadas: number;
  porPerfil: { perfil: string; chamadas: number; custo: number; modelos: string }[];
  avisos: string[];
  ata: string;
  erro: string | null;
};

/** Partidas inteiras com todos os agentes da execução e relógio virtual. */
export async function avaliarPartidas(ctx: ContextoEval): Promise<ResultadoPapel> {
  const s = lerSituacao<{ roteiros: string[] }>('partida');
  const jogos: Jogo[] = [];
  const { chamadas } = await comChamadas(ctx.registro, async () => {
    for (const nome of s.roteiros) {
      const roteiro = lerRoteiro(join(PASTA_PARTIDAS, `${nome}.json`));
      const avisos: string[] = [];
      const { chamadas: doJogo, valor } = await comChamadas(ctx.registro, async () => {
        try {
          const r = await jogarRoteiro(roteiro, {
            caso: ctx.caso,
            casoHash: ctx.hash,
            llm: ctx.llm(),
            relogio: new RelogioVirtual(),
            sessaoId: `eval-partida-${nome}`,
            aoAviso: (m) => avisos.push(m),
          });
          return { partida: r.partida, erro: null };
        } catch (e) {
          if (ehFatal(e)) throw e;
          return { partida: null, erro: e instanceof Error ? e.message : String(e) };
        }
      });
      const perfis = [...new Set(doJogo.map((c) => c.perfil))];
      jogos.push({
        roteiro: nome,
        veredito: valor.partida?.estado.veredito ?? null,
        pontos: valor.partida?.estado.pontos ?? 0,
        custo: doJogo.reduce((t, c) => t + c.custoUsd, 0),
        chamadas: doJogo.length,
        porPerfil: perfis.map((perfil) => {
          const cs = doJogo.filter((c) => c.perfil === perfil);
          return {
            perfil,
            chamadas: cs.length,
            custo: cs.reduce((t, c) => t + c.custoUsd, 0),
            modelos: [...new Set(cs.map((c) => `${c.provedor}:${c.modelo}`))].join(' + '),
          };
        }),
        avisos: [...avisos, ...(valor.partida?.desvios ?? [])],
        ata: valor.partida ? ataPublicaComoTexto(valor.partida.ata) : '',
        erro: valor.erro,
      });
    }
  });
  const metas: Meta[] = jogos.flatMap((j) => [
    {
      papel: `Partida ${j.roteiro}`,
      metrica: 'Custo total da partida',
      meta: '≤ US$ 0,20',
      resultado: usd(j.custo),
      passou: !j.erro && j.custo <= 0.2,
      modelo: j.porPerfil.map((p) => `${p.perfil}: ${p.modelos}`).join(' · '),
    },
    {
      papel: `Partida ${j.roteiro}`,
      metrica: 'Chamadas de IA',
      meta: '≤ 60',
      resultado: String(j.chamadas),
      passou: !j.erro && j.chamadas <= 60,
      modelo: '—',
    },
    {
      papel: `Partida ${j.roteiro}`,
      metrica: 'Chega ao veredito',
      meta: 'Sim',
      resultado: j.erro ? `não: ${j.erro}` : `${j.veredito}, ${j.pontos} pontos`,
      passou: j.veredito !== null,
      modelo: '—',
    },
  ]);
  const detalhes = jogos
    .flatMap((j) => [
      `**${j.roteiro}**: ${j.veredito ?? 'sem veredito'}, ${j.pontos} pontos, ${j.chamadas} chamadas, ${usd(j.custo)}`,
      '',
      '| Papel | Chamadas | Custo | Modelos |',
      '|---|---|---|---|',
      ...j.porPerfil.map((p) => `| ${p.perfil} | ${p.chamadas} | ${usd(p.custo)} | ${celula(p.modelos)} |`),
      '',
      ...(j.avisos.length ? [`Avisos e desvios: ${celula(j.avisos.join('; '))}`, ''] : []),
      '<details><summary>Ata pública</summary>',
      '',
      '```text',
      j.ata,
      '```',
      '',
      '</details>',
      '',
    ])
    .join('\n');
  return { papel: 'partida', execucao: 'padrão', metas, detalhes, chamadas, bruto: jogos };
}
