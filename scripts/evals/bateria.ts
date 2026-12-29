import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Nivel } from '@pela-ordem/contracts';
import { carregarCaso } from '../../apps/api/src/casos/carregar.ts';
import { type ErroLlm, ehFatal } from '../../apps/api/src/llm/erros.ts';
import { criarLlm, type ModoIa, NIVEIS_DO_JOGO } from '../../apps/api/src/llm/fabrica.ts';
import { Orcamento } from '../../apps/api/src/llm/orcamento.ts';
import { RegistroLlm } from '../../apps/api/src/llm/registro.ts';
import { resolverModelo } from '../../apps/api/src/llm/resolucao.ts';
import {
  type ContextoEval,
  criarContexto,
  outroModelo,
  PAPEIS,
  PASTA_EVALS,
  type Papel,
  PERFIL_DO_PAPEL,
  PERFIS_EVAL,
  type PerfilEval,
  type ResultadoPapel,
  type Sobrescritas,
  usd,
} from './comum.ts';
import { estimarCusto } from './estimativa.ts';
import { avaliarAvaliador } from './papeis/avaliador.ts';
import { avaliarJuiz } from './papeis/juiz.ts';
import { avaliarJurados } from './papeis/jurados.ts';
import { avaliarPartidas } from './papeis/partida.ts';
import { avaliarPromotor } from './papeis/promotor.ts';
import { avaliarTestemunha } from './papeis/testemunha.ts';
import { montarRelatorio } from './relatorio.ts';

export type OpcoesBateria = {
  modo: ModoIa;
  papeis: readonly Papel[];
  sobrescritas: Sobrescritas;
  limiteUsd: number;
  rotulo: string;
  /** Roda de novo, com o outro modelo, o papel que não bater a meta (só com IA real). */
  comparar: boolean;
  /** Grava o .md em resultados/ e o bruto em resultados/bruto/. */
  gravar: boolean;
  /** Para guardar o custo no histórico do dia. O teto desta execução continua sendo `limiteUsd`. */
  registro?: RegistroLlm;
  aoProgresso?: (m: string) => void;
};

export type ResultadoBateria = {
  resultados: ResultadoPapel[];
  parcial: string | null;
  gastoUsd: number;
  estimativa: string;
  relatorio: string;
  arquivos: { md: string; bruto: string } | null;
};

type Executor = (
  ctx: ContextoEval,
  extra?: (nivel: Nivel) => Sobrescritas,
  execucao?: string,
) => Promise<ResultadoPapel>;

const EXECUTORES: Record<Papel, Executor> = {
  promotor: avaliarPromotor,
  testemunha: avaliarTestemunha,
  juiz: avaliarJuiz,
  jurados: avaliarJurados,
  avaliador: avaliarAvaliador,
  partida: (ctx) => avaliarPartidas(ctx),
};

/** Commit em que a bateria rodou. Avisa quando a árvore tinha alterações fora do commit. */
function commitAtual(): string {
  try {
    const hash = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
    const sujo = execFileSync('git', ['status', '--porcelain', '--untracked-files=no'], {
      encoding: 'utf8',
    }).trim();
    return sujo ? `${hash} (com alterações não commitadas)` : hash;
  } catch {
    return 'desconhecido';
  }
}

/** Valida os perfis da bateria (jogo + juiz-eval) antes de qualquer chamada. Lança ErroDeConfiguracao. */
export function validarConfiguracao(modo: ModoIa, sobrescritas: Sobrescritas): void {
  criarLlm<PerfilEval>({ modo, perfis: PERFIS_EVAL, sobrescritas, provedores: [] });
}

export async function rodarBateria(o: OpcoesBateria): Promise<ResultadoBateria> {
  const progresso = o.aoProgresso ?? (() => {});
  const { caso, hash } = carregarCaso('01-bar-da-esquina');
  const registro = o.registro ?? new RegistroLlm();
  const orcamento = new Orcamento(o.limiteUsd);
  const ctx = criarContexto({ caso, hash, modo: o.modo, registro, orcamento, sobrescritas: o.sobrescritas });
  const estimativa = estimarCusto(ctx, o.papeis);
  progresso(estimativa.texto);

  const resultados: ResultadoPapel[] = [];
  const observacoes: string[] = [];
  let parcial: string | null = null;
  for (const papel of PAPEIS.filter((p) => o.papeis.includes(p))) {
    try {
      progresso(`\n▶ ${papel}`);
      const r = await EXECUTORES[papel](ctx);
      resultados.push(r);
      progresso(
        `  ${r.metas.map((m) => `${m.metrica}: ${m.resultado}`).join('\n  ')}\n  gasto acumulado: ${usd(orcamento.gastoUsd)}`,
      );
      const falhou = r.metas.some((m) => m.passou === false);
      if (falhou && papel !== 'partida') {
        if (!o.comparar) continue;
        if (o.modo !== 'real') {
          observacoes.push(`${papel}: não bateu a meta, mas com IA fake não há outro modelo para comparar.`);
          continue;
        }
        const perfil: PerfilEval = PERFIL_DO_PAPEL[papel];
        const extra = (nivel: Nivel) => ({ [perfil]: outroModelo(ctx.modelo(perfil, nivel)) });
        const rotulo = `comparação: ${[...new Set(NIVEIS_DO_JOGO.map((n) => extra(n)[perfil]))].join(' / ')}`;
        progresso(`\n▶ ${papel} (${rotulo})`);
        const r2 = await EXECUTORES[papel](ctx, extra, rotulo);
        resultados.push(r2);
        progresso(
          `  ${r2.metas.map((m) => `${m.metrica}: ${m.resultado}`).join('\n  ')}\n  gasto acumulado: ${usd(orcamento.gastoUsd)}`,
        );
      }
    } catch (e) {
      if (ehFatal(e)) {
        parcial = `a execução parou em "${papel}": ${(e as ErroLlm).message}`;
        progresso(`\n✘ ${parcial}`);
        break;
      }
      throw e;
    }
  }

  // Observações automáticas, para o relatório não esconder nada.
  if (o.modo === 'fake')
    observacoes.push('IA fake: números só provam que a bateria roda. A bateria real não foi executada.');
  const todas = resultados.flatMap((r) => r.chamadas);
  for (const perfil of ['testemunha', 'juiz', 'juiz-eval']) {
    const cs = todas.filter((c) => c.perfil === perfil && c.sucesso);
    if (o.modo === 'real' && cs.length > 1 && cs.every((c) => c.tokensCacheLeitura === 0)) {
      observacoes.push(
        `${perfil}: leitura de cache zerada em ${cs.length} chamadas com cache ligado. O bloco estável pode estar abaixo do mínimo de cache do modelo, ou o cache expirou entre chamadas. O bloco não foi enchido para alcançar o mínimo.`,
      );
    }
  }
  if (o.papeis.includes('jurados')) {
    observacoes.push(
      'Jurados: a meta de 7 a 0 conta só autoria e absolvição. No caso 01 a materialidade é incontroversa (há corpo e laudo), então 7 a 0 nela é o resultado correto e aparece só como informação. Relatórios anteriores ao M4.1 contavam os três quesitos.',
    );
  }
  observacoes.push(
    'Temperatura: os adaptadores anthropic e google não enviam temperature, que as duas APIs descontinuaram. A temperatura 0 do juiz-eval só vale para provedores que a aceitam; a estabilidade do juiz-eval vem da rubrica fixa.',
  );

  const data = new Date().toISOString().slice(0, 10);
  // Sempre o que está em perfis.ts com o LLM_PROVEDOR, sem outra sobrescrita, mesmo numa execução com o fake.
  const ambiente = { LLM_PROVEDOR: process.env.LLM_PROVEDOR };
  const modelosPadrao = (Object.keys(PERFIS_EVAL) as PerfilEval[]).map((p) => {
    const porNivel = NIVEIS_DO_JOGO.map((n) => ({
      nivel: n,
      ...resolverModelo(PERFIS_EVAL[p], p, n, { modo: 'real', ambiente }),
    }));
    const reserva = porNivel.find((r) => r.reserva)?.reserva;
    return `${p}: ${porNivel.map((r) => `${r.nivel} ${r.modelo}`).join(' · ')}${reserva ? ` (reserva ${reserva})` : ''}${PERFIS_EVAL[p].cache ? ', cache ligado' : ''}`;
  });
  const relatorio = montarRelatorio({
    data,
    rotulo: o.rotulo,
    modo: o.modo,
    commit: commitAtual(),
    limiteUsd: o.limiteUsd,
    gastoUsd: orcamento.gastoUsd,
    estimativa: estimativa.texto,
    sobrescritas: o.sobrescritas,
    modelosPadrao,
    resultados,
    parcial,
    observacoes,
  });

  let arquivos: ResultadoBateria['arquivos'] = null;
  if (o.gravar) {
    const pasta = join(PASTA_EVALS, 'resultados');
    mkdirSync(join(pasta, 'bruto'), { recursive: true });
    const base = `${data}-${o.rotulo.replace(/[^\w.-]+/g, '-')}`;
    arquivos = { md: join(pasta, `${base}.md`), bruto: join(pasta, 'bruto', `${base}.json`) };
    // .md do repositório em CRLF.
    writeFileSync(arquivos.md, `${relatorio.replace(/\r?\n/g, '\r\n')}\r\n`);
    writeFileSync(
      arquivos.bruto,
      JSON.stringify(
        { opcoes: { ...o, aoProgresso: undefined }, resultados, chamadas: registro.chamadas },
        null,
        2,
      ),
    );
  }
  return {
    resultados,
    parcial,
    gastoUsd: orcamento.gastoUsd,
    estimativa: estimativa.texto,
    relatorio,
    arquivos,
  };
}
