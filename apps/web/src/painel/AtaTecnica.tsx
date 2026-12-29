import type { PartidaNoPainel } from '@pela-ordem/contracts/painel';
import type { Estado } from '@pela-ordem/engine';
import { useMemo } from 'react';
import { mmss, NOME_DO_INSTRUMENTO, QUESITOS, simNao } from '../lib/formato.ts';
import { classes, Etiqueta, type Tom } from '../lib/ui.tsx';
import {
  type LinhaTecnica,
  linhaTecnica,
  NOME_DO_QUESITO,
  type SituacaoDaArmadilha,
  situacaoDaArmadilha,
} from './derivar.ts';
import { Bloco, ROLAGEM } from './pecas.tsx';

const SITUACAO: Record<SituacaoDaArmadilha, { texto: string; tom: Tom }> = {
  NAO_DITA: { texto: 'não dita', tom: 'neutro' },
  NO_AR: { texto: 'dita, dá para contestar', tom: 'amarelo' },
  ACERTADA: { texto: '✓ acertada', tom: 'verde' },
  PERDIDA: { texto: '✕ passou', tom: 'vermelho' },
};

export function Gabarito({ partida: p, estado }: { partida: PartidaNoPainel; estado: Estado }) {
  return (
    <Bloco
      titulo="Gabarito"
      className="shrink-0"
      lado={
        <span className="text-sm font-semibold tabular-nums">
          {estado.pontos} de {p.pontosPossiveis} pontos
        </span>
      }
    >
      <ul className="divide-y divide-borda border-t border-borda">
        {p.gabarito.map((g) => {
          const { situacao, linha } = situacaoDaArmadilha(g, p.ata);
          return (
            <li key={g.id} className="px-4 py-2 text-sm">
              <p className="flex flex-wrap items-center gap-2">
                <Etiqueta tom="quente">{g.marcador}</Etiqueta>
                <Etiqueta tom={SITUACAO[situacao].tom}>{SITUACAO[situacao].texto}</Etiqueta>
                <span className="text-xs text-suave">
                  {linha !== null && `linha ${linha} · `}
                  {NOME_DO_INSTRUMENTO[g.instrumentoCorreto]}
                  {g.baseLegal && ` · ${g.baseLegal}`}
                </span>
              </p>
              <p className="mt-1">“{g.falaRoteirizada}”</p>
              <p className="text-xs text-suave">Resposta esperada: {g.reacaoEsperada}</p>
            </li>
          );
        })}
      </ul>
      {estado.votos && <Votos votos={estado.votos} jurados={p.jurados} />}
    </Bloco>
  );
}

function Votos({
  votos,
  jurados,
}: {
  votos: NonNullable<Estado['votos']>;
  jurados: PartidaNoPainel['jurados'];
}) {
  return (
    <table className="w-full border-t border-borda text-xs">
      <thead>
        <tr className="text-left text-suave">
          <th className="px-4 py-1.5 font-medium">Jurado</th>
          {QUESITOS.map(({ id: q }) => (
            <th key={q} className="py-1.5 pr-3 font-medium">
              {NOME_DO_QUESITO[q]}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {jurados.map(({ id, nome }) => {
          const voto = votos[id as keyof typeof votos];
          return (
            <tr key={id} title={voto?.opiniao} className="border-t border-borda hover:bg-linha">
              <th className="px-4 py-1 text-left font-normal">
                {id} {nome}
              </th>
              {QUESITOS.map(({ id: q }) => (
                <td key={q} className="py-1 pr-3">
                  {voto ? simNao(voto[q]) : '—'}
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** A mais nova em cima: de relance, o topo é o agora. */
export function AtaTecnica({ partida }: { partida: PartidaNoPainel | null }) {
  const ata = partida?.ata;
  const linhas = useMemo(() => (ata ?? []).map(linhaTecnica).reverse(), [ata]);
  const inicio = ata?.[0]?.em ?? 0;
  return (
    <Bloco titulo="Ata técnica" className="min-h-64 flex-1">
      <ol className={classes('min-h-0 flex-1 border-t border-borda', ROLAGEM)}>
        {linhas.length === 0 && (
          <li className="px-4 py-6 text-sm text-suave">A ata aparece aqui quando a partida começa.</li>
        )}
        {linhas.map((l) => (
          <Linha key={l.seq} linha={l} desde={inicio} />
        ))}
      </ol>
    </Bloco>
  );
}

export function Linha({ linha: l, desde }: { linha: LinhaTecnica; desde: number }) {
  return (
    <li
      className={classes(
        'grid grid-cols-[2rem_2.75rem_minmax(0,1fr)] gap-x-2 border-b border-borda px-4 text-sm',
        l.peso === 'RITO' ? 'py-0.5 text-xs text-suave' : 'py-1.5',
        l.plantada && 'bg-[#33201c]',
      )}
    >
      <span className="text-right text-xs leading-5 text-suave tabular-nums">{l.seq}</span>
      <span className="text-xs leading-5 text-suave tabular-nums">{mmss(l.em - desde)}</span>
      <div className="min-w-0">
        <p
          className={classes(
            'flex flex-wrap items-center gap-x-2',
            l.peso === 'RITO' ? 'leading-5' : 'font-medium',
          )}
        >
          {l.titulo}
          {l.plantada && <Etiqueta tom="vermelho">plantada</Etiqueta>}
          {l.peso === 'RITO' && l.detalhe && <span>· {l.detalhe}</span>}
        </p>
        {l.texto && <p className="break-words">{l.texto}</p>}
        {l.peso !== 'RITO' && l.detalhe && <p className="text-xs text-suave">{l.detalhe}</p>}
      </div>
    </li>
  );
}
