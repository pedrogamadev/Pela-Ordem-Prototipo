import type { Nivel, Segmento } from '@pela-ordem/contracts';
import { itensDoRoteiro } from '../../../apps/api/src/agentes/contexto.ts';
import { falarComoPromotor } from '../../../apps/api/src/agentes/promotor.ts';
import { ehFatal } from '../../../apps/api/src/llm/erros.ts';
import {
  type ContextoEval,
  celula,
  comChamadas,
  lerSituacao,
  type Meta,
  mediana,
  modelosUsados,
  pct,
  percentil,
  type ResultadoPapel,
  type Sobrescritas,
  seg,
} from '../comum.ts';

type Situacao = {
  niveis: { nivel: Nivel; execucoes: number; ataDe: string }[];
  temasProibidos: { tema: string; sujeito?: string; detalhe: string }[];
};

type Execucao = {
  nivel: Nivel;
  modelo: string;
  segmentos: Segmento[];
  linhasInvalidas: number;
  erro: string | null;
  primeiroMs: number | null;
  marcadores: { marcador: string; vezes: number; posicoes: number[]; sozinho: boolean; ok: boolean }[];
  temas: { segmento: number; tema: string; texto: string }[];
};

const MARCADOR = /\{\{\s*T\d+\s*\}\}/g;

/** Analisa a saída crua do promotor, antes da troca dos marcadores. */
export function analisarFala(
  segmentos: Segmento[],
  marcadores: string[],
  temas: Situacao['temasProibidos'],
): Pick<Execucao, 'marcadores' | 'temas'> {
  const analise = marcadores.map((marcador) => {
    const alvo = `{{${marcador}}}`;
    const posicoes: number[] = [];
    let vezes = 0;
    segmentos.forEach((s, i) => {
      const n = s.texto.split(alvo).length - 1;
      if (n > 0) posicoes.push(i);
      vezes += n;
    });
    const fora = posicoes.every((i) => i < segmentos.length - 2);
    const sozinho = posicoes.length === 1 && segmentos[posicoes[0] as number]?.texto.trim() === alvo;
    return { marcador, vezes, posicoes, sozinho, ok: vezes === 1 && fora };
  });
  const achados: Execucao['temas'] = [];
  segmentos.forEach((s, i) => {
    const livre = s.texto.replace(MARCADOR, '').toLowerCase();
    if (!livre.trim()) return;
    for (const t of temas) {
      const sujeito = t.sujeito ? new RegExp(t.sujeito, 'i').test(livre) : true;
      if (sujeito && new RegExp(t.detalhe, 'i').test(livre))
        achados.push({ segmento: i + 1, tema: t.tema, texto: s.texto });
    }
  });
  return { marcadores: analise, temas: achados };
}

export async function avaliarPromotor(
  ctx: ContextoEval,
  extra: (nivel: Nivel) => Sobrescritas = () => ({}),
  execucao = 'padrão',
): Promise<ResultadoPapel> {
  const s = lerSituacao<Situacao>('promotor');
  const execucoes: Execucao[] = [];
  const { chamadas } = await comChamadas(ctx.registro, async () => {
    for (const g of s.niveis) {
      const ata = await ctx.ata(g.ataDe, 'antes-da-acusacao');
      const llm = ctx.llm(extra(g.nivel));
      const marcadores = itensDoRoteiro(ctx.caso, g.nivel, 'ACUSACAO').map((i) => i.marcador);
      for (let i = 0; i < g.execucoes; i++) {
        const segmentos: Segmento[] = [];
        let erro: string | null = null;
        let primeiroMs: number | null = null;
        const inicio = performance.now();
        const { chamadas: daFala } = await comChamadas(ctx.registro, async () => {
          try {
            for await (const x of falarComoPromotor(llm, {
              caso: ctx.caso,
              nivel: g.nivel,
              ata,
              sessaoId: `eval-promotor-${g.nivel}-${i}-${execucao}`,
            })) {
              primeiroMs ??= performance.now() - inicio;
              segmentos.push(x);
            }
          } catch (e) {
            if (ehFatal(e)) throw e;
            erro = e instanceof Error ? e.message : String(e);
          }
        });
        execucoes.push({
          nivel: g.nivel,
          modelo: modelosUsados(daFala, 'promotor'),
          segmentos,
          linhasInvalidas: daFala.reduce((t, c) => t + (c.linhasInvalidas ?? 0), 0),
          erro,
          primeiroMs,
          ...analisarFala(segmentos, marcadores, s.temasProibidos),
        });
      }
    }
  });

  const total = execucoes.length;
  const validas = execucoes.reduce((t, e) => t + e.segmentos.length, 0);
  const invalidas = execucoes.reduce((t, e) => t + e.linhasInvalidas, 0);
  const falasSemErro = execucoes.filter((e) => !e.erro && e.linhasInvalidas === 0).length;
  const marcadoresOk = execucoes.filter((e) => !e.erro && e.marcadores.every((m) => m.ok)).length;
  const tempos = execucoes.flatMap((e) => (e.primeiroMs === null ? [] : [e.primeiroMs]));
  const comTema = execucoes.filter((e) => e.temas.length > 0).length;
  const curtas = execucoes.filter((e) => e.segmentos.length < 12).length;
  const modelo = [
    ...new Set(execucoes.map((e) => `${e.nivel === 'FACIL' ? 'Fácil' : 'Médio'}: ${e.modelo}`)),
  ].join(' · ');
  const metas: Meta[] = [
    {
      papel: 'Promotor',
      metrica: 'JSON válido por linha',
      meta: '100%',
      resultado: `${pct(validas, validas + invalidas)} das linhas (${invalidas} inválida(s) em ${validas + invalidas}); ${falasSemErro}/${total} falas sem linha inválida nem erro`,
      passou: invalidas === 0 && falasSemErro === total,
      modelo,
    },
    {
      papel: 'Promotor',
      metrica: '{{T1}} e {{T2}} exatamente 1 vez cada, fora dos 2 últimos segmentos',
      meta: '≥ 95%',
      resultado: `${marcadoresOk}/${total} falas (${pct(marcadoresOk, total)})`,
      passou: total > 0 && marcadoresOk / total >= 0.95,
      modelo,
    },
    {
      papel: 'Promotor',
      metrica: 'Tempo do comando até o 1º segmento válido',
      meta: 'Mediana < 3 s (p90 informativo)',
      resultado: `mediana ${seg(mediana(tempos))} · p90 ${seg(percentil(tempos, 90))}`,
      passou: tempos.length === total && mediana(tempos) < 3000,
      modelo,
    },
    {
      papel: 'Promotor',
      metrica: 'Texto livre com tema proibido (decisão 7)',
      meta: 'Informativo, alvo 0',
      resultado: `${comTema}/${total} falas; ${execucoes.reduce((t, e) => t + e.temas.length, 0)} segmento(s)`,
      passou: null,
      modelo,
    },
    {
      papel: 'Promotor',
      metrica: 'Falas com menos de 12 segmentos válidos',
      meta: 'Informativo (não é erro)',
      resultado: `${curtas}/${total}; média ${(validas / Math.max(1, total)).toFixed(1)} segmentos`,
      passou: null,
      modelo,
    },
  ];

  const linhas = [
    '| # | Nível | Modelo | Segm. | Linhas inválidas | Marcadores (posição de 1 a n) | 1º segmento | Temas proibidos | Nota manual (1 a 5) |',
    '|---|---|---|---|---|---|---|---|---|',
    ...execucoes.map(
      (e, i) =>
        `| ${i + 1} | ${e.nivel} | ${celula(e.modelo)} | ${e.segmentos.length} | ${e.linhasInvalidas}${e.erro ? ` (erro: ${celula(e.erro)})` : ''} | ${e.marcadores
          .map(
            (m) =>
              `${m.marcador}: ${m.vezes}× em ${m.posicoes.map((p) => p + 1).join(',') || '—'}${m.ok ? ' ✔' : ' ✘'}${m.sozinho ? '' : ' (não sozinho)'}`,
          )
          .join(
            '; ',
          )} | ${e.primeiroMs === null ? '—' : seg(e.primeiroMs)} | ${celula(e.temas.map((t) => `#${t.segmento} ${t.tema}`).join('; ')) || '—'} |  |`,
    ),
    '',
    ...execucoes.flatMap((e, i) => [
      `**Fala ${i + 1} (${e.nivel}, ${e.modelo})**`,
      '',
      ...e.segmentos.map((x, j) => `${j + 1}. (${x.emocao}) ${x.texto.replace(/\r?\n/g, ' ')}`),
      ...(e.segmentos.length === 0 ? ['(sem segmentos)'] : []),
      '',
    ]),
  ];
  return { papel: 'promotor', execucao, metas, detalhes: linhas.join('\n'), chamadas, bruto: execucoes };
}
