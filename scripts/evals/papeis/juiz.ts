import type { Nivel } from '@pela-ordem/contracts';
import { decidirComoJuiz } from '../../../apps/api/src/agentes/juiz.ts';
import { ehFatal } from '../../../apps/api/src/llm/erros.ts';
import {
  type ContextoEval,
  celula,
  comChamadas,
  lerSituacao,
  type Meta,
  modelosUsados,
  type ResultadoPapel,
  type Sobrescritas,
} from '../comum.ts';

type Situacao = {
  nivel: Nivel;
  armadilhaId: string;
  fundamentacoes: { tipo: string; esperado: boolean; texto: string }[];
};

type Decisao = {
  tipo: string;
  texto: string;
  esperado: boolean;
  obtido: boolean | null;
  fala: string;
  motivo: string;
  erro: string | null;
};

/** O juiz só decide se a explicação corrige o fato contestado. Instrumento, linha e prazo ficam com o código. */
export async function avaliarJuiz(
  ctx: ContextoEval,
  extra: (nivel: Nivel) => Sobrescritas = () => ({}),
  execucao = 'padrão',
): Promise<ResultadoPapel> {
  const s = lerSituacao<Situacao>('juiz');
  const item = ctx.caso.roteiro.find((r) => r.id === s.armadilhaId);
  if (!item) throw new Error(`armadilha ${s.armadilhaId} não existe no caso`);
  const llm = ctx.llm(extra(s.nivel));
  const decisoes: Decisao[] = [];
  const { chamadas } = await comChamadas(ctx.registro, async () => {
    for (const [i, f] of s.fundamentacoes.entries()) {
      try {
        const r = await decidirComoJuiz(llm, {
          caso: ctx.caso,
          nivel: s.nivel,
          linhaContestada: item.falaRoteirizada,
          fatoIds: item.fatoIds,
          explicacao: f.texto,
          sessaoId: `eval-juiz-${i}-${execucao}`,
        });
        decisoes.push({
          ...f,
          obtido: r.dado.correcaoCerta,
          fala: r.dado.fala,
          motivo: r.dado.motivo,
          erro: null,
        });
      } catch (e) {
        if (ehFatal(e)) throw e;
        decisoes.push({
          ...f,
          obtido: null,
          fala: '',
          motivo: '',
          erro: e instanceof Error ? e.message : String(e),
        });
      }
    }
  });
  const acertos = decisoes.filter((d) => d.obtido === d.esperado).length;
  const metas: Meta[] = [
    {
      papel: 'Juiz',
      metrica: 'correcaoCerta igual ao esperado (5 certas, 5 erradas, T1 do Médio)',
      meta: '≥ 9 de 10',
      resultado: `${acertos} de ${decisoes.length} (certas: ${decisoes.filter((d) => d.esperado && d.obtido === true).length}/5, erradas: ${decisoes.filter((d) => !d.esperado && d.obtido === false).length}/5)`,
      passou: acertos >= 9,
      modelo: modelosUsados(chamadas, 'juiz'),
    },
  ];
  const detalhes = [
    `Linha contestada: "${item.falaRoteirizada}"`,
    '',
    '| # | Tipo | Explicação da defesa | Esperado | Obtido | Fala da juíza | Motivo | Passou | Nota manual (1 a 5) |',
    '|---|---|---|---|---|---|---|---|---|',
    ...decisoes.map(
      (d, i) =>
        `| ${i + 1} | ${celula(d.tipo)} | ${celula(d.texto)} | ${d.esperado ? 'certa' : 'errada'} | ${d.obtido === null ? `erro: ${celula(d.erro)}` : d.obtido ? 'certa' : 'errada'} | ${celula(d.fala)} | ${celula(d.motivo)} | ${d.obtido === d.esperado ? '✔' : '✘'} |  |`,
    ),
  ].join('\n');
  return { papel: 'juiz', execucao, metas, detalhes, chamadas, bruto: decisoes };
}
