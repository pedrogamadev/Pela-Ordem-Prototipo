import { foiCortada, type LlmCall } from '../../apps/api/src/llm/registro.ts';
import { celula, type Meta, mediana, percentil, type ResultadoPapel, seg, usd } from './comum.ts';

export type DadosRelatorio = {
  data: string;
  rotulo: string;
  modo: 'real' | 'fake';
  commit: string;
  limiteUsd: number;
  gastoUsd: number;
  estimativa: string;
  sobrescritas: Record<string, string | undefined>;
  modelosPadrao: string[];
  resultados: ResultadoPapel[];
  parcial: string | null;
  observacoes: string[];
};

const marca = (m: Meta) => (m.passou === null ? 'informativo' : m.passou ? '✔ passou' : '✘ não passou');

function custoPorPapel(chamadas: LlmCall[]): string[] {
  const perfis = [...new Set(chamadas.map((c) => c.perfil))];
  return perfis.map((perfil) => {
    const cs = chamadas.filter((c) => c.perfil === perfil);
    const lat = cs.map((c) => c.latenciaMs);
    const soma = (f: (c: LlmCall) => number) => cs.reduce((t, c) => t + f(c), 0);
    return `| ${perfil} | ${celula([...new Set(cs.map((c) => `${c.provedor}:${c.modelo}`))].join(' + '))} | ${cs.length} | ${cs.filter((c) => !c.sucesso).length} | ${cs.filter(foiCortada).length} | ${usd(soma((c) => c.custoUsd))} | ${soma((c) => c.tokensEntrada)} | ${soma((c) => c.tokensSaida)} | ${soma((c) => c.tokensCacheLeitura)} | ${soma((c) => c.tokensCacheEscrita)} | ${seg(mediana(lat))} | ${seg(percentil(lat, 90))} |`;
  });
}

export function montarRelatorio(d: DadosRelatorio): string {
  const todas = d.resultados.flatMap((r) => r.chamadas);
  const metas = d.resultados.flatMap((r) => r.metas.map((m) => ({ ...m, execucao: r.execucao })));
  const linhas: string[] = [
    `# Bateria de evals · ${d.data} · ${d.rotulo}`,
    '',
    ...(d.modo === 'fake'
      ? [
          '> [!WARNING]',
          '> Execução com o provedor **fake** (respostas gravadas, sem rede). Prova que a bateria funciona de ponta a ponta. Os números abaixo **não medem modelo nenhum** e não servem para escolher Haiku ou Sonnet.',
          '',
        ]
      : []),
    ...(d.parcial ? ['> [!CAUTION]', `> Relatório **parcial**: ${d.parcial}`, ''] : []),
    '| Item | Valor |',
    '|---|---|',
    `| IA | ${d.modo} |`,
    `| Commit | ${d.commit} |`,
    `| Teto de gasto (--limite-usd) | ${usd(d.limiteUsd)} |`,
    `| Gasto total desta execução | ${usd(d.gastoUsd)} |`,
    `| Chamadas | ${todas.length} (${todas.filter((c) => !c.sucesso).length} com erro) |`,
    `| Respostas cortadas por max_tokens | ${todas.filter(foiCortada).length} |`,
    `| Streams interrompidos (entrada real, saída estimada) | ${todas.filter((c) => c.usoParcial).length} |`,
    `| Sobrescritas (--perfil) | ${
      celula(
        Object.entries(d.sobrescritas)
          .map(([k, v]) => `${k}=${v}`)
          .join(', '),
      ) || 'nenhuma'
    } |`,
    `| Versões de prompt | ${celula([...new Set(todas.map((c) => c.promptVersao))].join(', '))} |`,
    '',
    '## Modelos padrão (perfis.ts)',
    '',
    ...d.modelosPadrao.map((m) => `- ${m}`),
    '',
    '## Metas',
    '',
    '| Papel | Execução | Métrica | Meta | Resultado | Situação | Modelo |',
    '|---|---|---|---|---|---|---|',
    ...metas.map(
      (m) =>
        `| ${celula(m.papel)} | ${celula(m.execucao)} | ${celula(m.metrica)} | ${celula(m.meta)} | ${celula(m.resultado)} | ${marca(m)} | ${celula(m.modelo)} |`,
    ),
    '',
    '## Custo, latência e cache por papel',
    '',
    ...d.resultados.flatMap((r) => [
      `**${r.papel} (${r.execucao})**: ${usd(r.chamadas.reduce((t, c) => t + c.custoUsd, 0))} em ${r.chamadas.length} chamada(s)`,
      '',
      '| Perfil | Modelo | Chamadas | Com erro | Cortadas | Custo | Entrada | Saída | Cache lido | Cache escrito | Latência mediana | Latência p90 |',
      '|---|---|---|---|---|---|---|---|---|---|---|---|',
      ...custoPorPapel(r.chamadas),
      '',
    ]),
    '## Observações',
    '',
    ...d.observacoes.map((o) => `- ${o}`),
    '',
    '## Estimativa feita antes da 1ª chamada',
    '',
    '```text',
    d.estimativa,
    '```',
    '',
    '## Respostas para leitura manual',
    '',
    'A coluna "Nota manual" fica vazia: é para a nota de português jurídico (1 a 5), dada por quem lê.',
    '',
    ...d.resultados.flatMap((r) => [`### ${r.papel} (${r.execucao})`, '', r.detalhes, '']),
  ];
  return linhas.join('\n');
}
