import { join } from 'node:path';
import type { AvaliacaoSaida, Nivel } from '@pela-ordem/contracts';
import { avaliarPartida } from '../../../apps/api/src/agentes/avaliador.ts';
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
  type ResultadoPapel,
  type Sobrescritas,
} from '../comum.ts';

type Avaliacao = {
  roteiro: string;
  avaliacao: AvaliacaoSaida | null;
  primeiraValida: boolean;
  descartados: number;
  erro: string | null;
};

export async function avaliarAvaliador(
  ctx: ContextoEval,
  extra: (nivel: Nivel) => Sobrescritas = () => ({}),
  execucao = 'padrão',
): Promise<ResultadoPapel> {
  const s = lerSituacao<{ roteiros: string[] }>('avaliador');
  const avaliacoes: Avaliacao[] = [];
  const { chamadas } = await comChamadas(ctx.registro, async () => {
    for (const roteiro of s.roteiros) {
      const nivel = lerRoteiro(join(PASTA_PARTIDAS, `${roteiro}.json`)).nivel;
      const ata = await ctx.ata(roteiro, 'veredito');
      const llm = ctx.llm(extra(nivel));
      const { chamadas: daAvaliacao, valor } = await comChamadas(ctx.registro, async () => {
        try {
          const r = await avaliarPartida(llm, {
            caso: ctx.caso,
            nivel,
            ata,
            sessaoId: `eval-avaliador-${roteiro}-${execucao}`,
          });
          return { avaliacao: r.dado, descartados: r.comentariosDescartados, erro: null };
        } catch (e) {
          if (ehFatal(e)) throw e;
          return { avaliacao: null, descartados: 0, erro: e instanceof Error ? e.message : String(e) };
        }
      });
      const primeira = daAvaliacao.find((c) => c.perfil === 'avaliador');
      avaliacoes.push({ roteiro, ...valor, primeiraValida: Boolean(primeira?.sucesso) });
    }
  });
  const validas = avaliacoes.filter((a) => a.avaliacao).length;
  const primeiras = avaliacoes.filter((a) => a.primeiraValida).length;
  const comentarios = avaliacoes.reduce((t, a) => t + (a.avaliacao?.comentarios.length ?? 0), 0);
  const descartados = avaliacoes.reduce((t, a) => t + a.descartados, 0);
  const modelo = modelosUsados(chamadas, 'avaliador');
  const metas: Meta[] = [
    {
      papel: 'Avaliador',
      metrica: 'JSON válido',
      meta: '100%',
      resultado: `${validas}/${avaliacoes.length} avaliações (${primeiras}/${avaliacoes.length} na 1ª tentativa)`,
      passou: validas === avaliacoes.length,
      modelo,
    },
    {
      papel: 'Avaliador',
      metrica: 'Comentários ligados a linhas que existem',
      meta: 'Informativo',
      resultado: `${comentarios} mantidos, ${descartados} descartados por linha inexistente`,
      passou: null,
      modelo,
    },
  ];
  const detalhes = avaliacoes
    .flatMap((a) => {
      if (!a.avaliacao) return [`**${a.roteiro}**: erro: ${a.erro}`, ''];
      const r = a.avaliacao.rubrica;
      return [
        `**${a.roteiro}**`,
        '',
        '| Critério | Nota | Comentário |',
        '|---|---|---|',
        ...(
          [
            ['Argumentação', r.argumentacao],
            ['Uso das provas', r.usoDasProvas],
            ['Clareza e tempo', r.clarezaETempo],
            ['Intervenções', r.intervencoes],
          ] as const
        ).map(([n, x]) => `| ${n} | ${x.nota ?? 'não avaliado'} | ${celula(x.comentario)} |`),
        '',
        '| Linha | Tipo | Título | Texto | Nota manual (1 a 5) |',
        '|---|---|---|---|---|',
        ...a.avaliacao.comentarios.map(
          (c) => `| ${c.seq} | ${c.tipo} | ${celula(c.titulo)} | ${celula(c.texto)} |  |`,
        ),
        '',
        `Resumo: ${a.avaliacao.resumo.replace(/\r?\n/g, ' ')}`,
        '',
      ];
    })
    .join('\n');
  return { papel: 'avaliador', execucao, metas, detalhes, chamadas, bruto: avaliacoes };
}
