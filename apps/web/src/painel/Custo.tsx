import type { ChamadaDoPainel, GastoDoDia, RetratoDoPainel } from '@pela-ordem/contracts/painel';
import { custoTotal, META_POR_PARTIDA_USD, milhar, usd } from './derivar.ts';
import { Bloco, Medidor } from './pecas.tsx';

/** Validadas no fundo do painel: separam bem também para quem não distingue cores. */
const COR = { jogo: 'bg-[#c98a3a]', evals: 'bg-[#4f8fd6]' } as const;

export function Custo({ retrato }: { retrato: RetratoDoPainel }) {
  const { partida, custo, ia } = retrato;
  const chamadas = partida?.chamadas ?? [];
  const daPartida = custoTotal(chamadas);
  const hoje = custo.dias.at(-1);
  const deHoje = hoje ? hoje.jogoUsd + hoje.evalsUsd : 0;
  const comGoogle =
    ia.papeis.some((p) => p.modelo.startsWith('google:')) ||
    chamadas.some((c) => c.modelo.startsWith('google:'));
  const feitas = chamadas.length + (partida?.emAndamento.filter((a) => a.situacao === 'RODANDO').length ?? 0);
  return (
    <Bloco titulo="Custo da IA" className="shrink-0">
      <div className="flex flex-col gap-3.5 px-4 pb-4">
        <div>
          <p className="text-[2rem] leading-tight font-semibold">{usd(daPartida)}</p>
          <p className="mb-1.5 text-sm text-suave">{resumoDaPartida(chamadas, daPartida)}</p>
          <Medidor valor={daPartida} limite={META_POR_PARTIDA_USD} />
        </div>
        <div>
          <p className="mb-1.5 flex justify-between gap-2 text-sm">
            <span className="text-suave">Hoje</span>
            <span className="tabular-nums">
              {usd(deHoje, 2)} de {usd(custo.limiteDoDiaUsd, 2)}
            </span>
          </p>
          <Medidor valor={deHoje} limite={custo.limiteDoDiaUsd} />
        </div>
        {partida && (
          <div>
            <p className="mb-1.5 flex justify-between gap-2 text-sm">
              <span className="text-suave">Chamadas na partida</span>
              <span className="tabular-nums">
                {feitas} de {partida.maxChamadas}
              </span>
            </p>
            <Medidor valor={feitas} limite={partida.maxChamadas} />
          </div>
        )}
        <UltimosDias dias={custo.dias} />
        {comGoogle && (
          <p className="text-xs text-suave">
            Valores do Gemini pela tabela da camada paga. Na gratuita nada é cobrado.
          </p>
        )}
      </div>
    </Bloco>
  );
}

function resumoDaPartida(chamadas: readonly ChamadaDoPainel[], custo: number): string {
  if (chamadas.length === 0) return 'nesta partida, sem chamadas ainda';
  if (custo === 0) return 'nesta partida: só IA gravada, sem custo';
  return `nesta partida: ${Math.round((custo / META_POR_PARTIDA_USD) * 100)}% da meta de ${usd(META_POR_PARTIDA_USD, 2)}`;
}

/** Barra por dia, com o valor sempre escrito: o gráfico já é a tabela. */
export function UltimosDias({ dias }: { dias: readonly GastoDoDia[] }) {
  const maior = Math.max(...dias.map((d) => d.jogoUsd + d.evalsUsd));
  if (maior === 0) return <p className="text-sm text-suave">Nenhum gasto com IA real nos últimos 7 dias.</p>;
  const largura = (v: number) => `${(v / maior) * 100}%`;
  return (
    <figure>
      <figcaption className="mb-1.5 flex items-center justify-between gap-2 text-sm text-suave">
        Últimos 7 dias
        <span className="flex gap-3 text-xs">
          {(['jogo', 'evals'] as const).map((s) => (
            <span key={s} className="flex items-center gap-1.5">
              <span aria-hidden className={`size-2 rounded-[2px] ${COR[s]}`} />
              {s}
            </span>
          ))}
        </span>
      </figcaption>
      <ul className="flex flex-col">
        {[...dias].reverse().map((d) => (
          <li
            key={d.dia}
            title={`jogo ${usd(d.jogoUsd)} · evals ${usd(d.evalsUsd)} · ${milhar(d.chamadas)} chamada(s)`}
            className="grid grid-cols-[2.75rem_minmax(0,1fr)_4.25rem] items-center gap-2 rounded py-0.5 text-xs tabular-nums hover:bg-linha"
          >
            <span className="text-suave">{d.dia.slice(5).split('-').reverse().join('/')}</span>
            <span className="flex h-2.5 gap-0.5">
              {(['jogo', 'evals'] as const).map((s) => {
                const v = s === 'jogo' ? d.jogoUsd : d.evalsUsd;
                return v > 0 ? (
                  <span
                    key={s}
                    className={`min-w-0.5 last:rounded-r ${COR[s]}`}
                    style={{ width: largura(v) }}
                  />
                ) : null;
              })}
            </span>
            <span className="text-right">{usd(d.jogoUsd + d.evalsUsd, 2)}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}
