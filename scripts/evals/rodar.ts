import { relative } from 'node:path';
import { parseArgs } from 'node:util';
import { carregarAmbiente } from '../../apps/api/src/config/ambiente.ts';
import { ErroDeConfiguracao } from '../../apps/api/src/llm/fabrica.ts';
import { contasDoDia } from '../../apps/api/src/llm/historico.ts';
import { rodarBateria, validarConfiguracao } from './bateria.ts';
import { PAPEIS, type Papel, PERFIS_EVAL, type Sobrescritas, usd } from './comum.ts';

const AJUDA = `Uso: pnpm eval [--papel promotor|testemunha|juiz|jurados|avaliador|partida]
                 [--perfil papel=provedor:modelo]... [--limite-usd N] [--rotulo texto]
                 [--ia real|fake] [--sem-comparacao]

  --papel           Roda só um papel. Sem ele, roda tudo.
  --perfil          Troca o modelo de um perfil nesta execução (ex.: juiz=anthropic:claude-sonnet-5-5).
                    Perfis: ${Object.keys(PERFIS_EVAL).join(', ')}.
  --limite-usd      Teto de gasto da execução (padrão 2). Ao atingir, para e grava o relatório parcial.
  --rotulo          Entra no nome do relatório: resultados/AAAA-MM-DD-<rotulo>.md.
  --ia              real (padrão) usa a IA de LLM_PROVEDOR, em apps/api/.env (sem ele, anthropic);
                    fake prova que a bateria roda sem rede.
  --sem-comparacao  Não repete com o outro modelo o papel que não bater a meta.`;

function principalSync() {
  const { values } = parseArgs({
    options: {
      papel: { type: 'string' },
      perfil: { type: 'string', multiple: true },
      'limite-usd': { type: 'string', default: '2' },
      rotulo: { type: 'string' },
      ia: { type: 'string', default: 'real' },
      'sem-comparacao': { type: 'boolean', default: false },
      ajuda: { type: 'boolean', short: 'h' },
    },
  });
  if (values.ajuda) {
    console.log(AJUDA);
    process.exit(0);
  }
  if (values.ia !== 'real' && values.ia !== 'fake') throw new Error('--ia precisa ser real ou fake');
  if (values.papel && !PAPEIS.includes(values.papel as Papel)) {
    throw new Error(`--papel inválido: ${values.papel} (use ${PAPEIS.join(', ')})`);
  }
  const limiteUsd = Number(values['limite-usd']);
  if (!Number.isFinite(limiteUsd) || limiteUsd < 0)
    throw new Error('--limite-usd precisa ser um número não negativo');
  const sobrescritas: Sobrescritas = {};
  for (const p of values.perfil ?? []) {
    const m = p.match(/^([\w-]+)=(\w+:[\w.-]+)$/);
    if (!m?.[1] || !m[2]) throw new Error(`--perfil inválido: ${p} (use papel=provedor:modelo)`);
    if (!(m[1] in PERFIS_EVAL)) throw new Error(`--perfil: perfil desconhecido "${m[1]}"`);
    sobrescritas[m[1]] = m[2];
  }
  return {
    modo: values.ia,
    papeis: values.papel ? [values.papel as Papel] : [...PAPEIS],
    sobrescritas,
    limiteUsd,
    rotulo: values.rotulo ?? values.ia,
    comparar: !values['sem-comparacao'],
  } as const;
}

async function principal(): Promise<number> {
  const o = principalSync();
  carregarAmbiente();
  // Perfis, chave e preços conferidos antes de qualquer chamada.
  validarConfiguracao(o.modo, o.sobrescritas);
  const { registro } = contasDoDia({ origem: 'evals', limiteUsd: o.limiteUsd });
  const r = await rodarBateria({ ...o, gravar: true, registro, aoProgresso: (m) => console.log(m) });
  const passou = r.resultados.flatMap((x) => x.metas).filter((m) => m.passou !== null);
  console.log(
    `\nMetas: ${passou.filter((m) => m.passou).length} de ${passou.length} passaram. Gasto: ${usd(r.gastoUsd)} de ${usd(o.limiteUsd)}.`,
  );
  if (r.arquivos)
    console.log(
      `Relatório: ${relative(process.cwd(), r.arquivos.md)}\nBruto: ${relative(process.cwd(), r.arquivos.bruto)}`,
    );
  if (r.parcial) {
    console.error(`Relatório parcial: ${r.parcial}`);
    return 1;
  }
  return 0;
}

principal()
  .then((c) => {
    process.exitCode = c;
  })
  .catch((e: unknown) => {
    console.error(
      e instanceof ErroDeConfiguracao ? e.message : `Erro: ${e instanceof Error ? e.message : String(e)}`,
    );
    process.exitCode = 1;
  });
