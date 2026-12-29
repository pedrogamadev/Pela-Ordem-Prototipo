import type {
  AndamentoDoPainel,
  ChamadaDoPainel,
  PartidaNoPainel,
  Problema,
} from '@pela-ordem/contracts/painel';
import { classes, Etiqueta, type Tom } from '../lib/ui.tsx';
import { milhar, nomeDoPapel, segundos, usd } from './derivar.ts';
import { Bloco, ROLAGEM } from './pecas.tsx';
import { horaDoServidor, type RetratoRecebido, useAgora } from './usar-painel.ts';

const horario = (em: number) => new Date(em).toLocaleTimeString('pt-BR');

export function Chamadas({
  partida,
  retrato,
  aoAbrir,
}: {
  partida: PartidaNoPainel | null;
  retrato: RetratoRecebido;
  aoAbrir: (chamada: ChamadaDoPainel) => void;
}) {
  const { emAndamento = [], chamadas = [] } = partida ?? {};
  return (
    <Bloco
      titulo="Chamadas de IA"
      className="min-h-64 flex-1"
      lado={<span className="text-xs text-suave">clique para ver o prompt e a resposta</span>}
    >
      <div className={classes('min-h-0 flex-1 border-t border-borda', ROLAGEM)}>
        {emAndamento.map((a) => (
          <Andamento key={a.id} andamento={a} retrato={retrato} />
        ))}
        {emAndamento.length === 0 && chamadas.length === 0 && (
          <p className="px-4 py-6 text-sm text-suave">
            {partida
              ? 'A IA ainda não foi chamada nesta partida.'
              : 'As chamadas aparecem aqui quando a partida começa.'}
          </p>
        )}
        <ul>
          {[...chamadas].reverse().map((c) => (
            <Chamada key={c.id} chamada={c} aoAbrir={() => aoAbrir(c)} />
          ))}
        </ul>
      </div>
    </Bloco>
  );
}

const SITUACAO_DO_ANDAMENTO: Record<AndamentoDoPainel['situacao'], string> = {
  RODANDO: 'gerando',
  NA_FILA: 'na fila do modelo',
  NOVA_TENTATIVA: 'espera para tentar de novo',
};

function Andamento({ andamento: a, retrato }: { andamento: AndamentoDoPainel; retrato: RetratoRecebido }) {
  const agora = horaDoServidor(retrato, useAgora());
  return (
    <div className="flex items-center gap-3 border-b border-borda-quente bg-faixa px-4 py-2.5 text-sm">
      <span aria-hidden className="size-2 shrink-0 rounded-full bg-destaque motion-safe:animate-pulsar" />
      <span className="font-semibold">{nomeDoPapel(a.papel)}</span>
      <span className="min-w-0 truncate text-suave">{a.modelo}</span>
      <span className="ml-auto shrink-0 tabular-nums">
        {SITUACAO_DO_ANDAMENTO[a.situacao]}{' '}
        {a.ate === undefined
          ? `há ${segundos(Math.max(0, agora - a.desde))}`
          : `· faltam ${segundos(Math.max(0, a.ate - agora))}`}
      </span>
    </div>
  );
}

const SITUACAO: Record<ChamadaDoPainel['situacao'], { texto: string; tom: Tom }> = {
  OK: { texto: '✓ ok', tom: 'verde' },
  CORTADA: { texto: '✂ cortada', tom: 'amarelo' },
  FALHOU: { texto: '✕ falhou', tom: 'vermelho' },
};

export function Chamada({ chamada: c, aoAbrir }: { chamada: ChamadaDoPainel; aoAbrir: () => void }) {
  const notas = [
    c.tentativa > 1 && `${c.tentativa}ª tentativa`,
    c.reserva && 'modelo reserva',
    c.linhas && `${c.linhas.validas} linhas`,
    c.linhas && c.linhas.invalidas > 0 && `${c.linhas.invalidas} descartada(s)`,
    c.usoParcial && 'saída estimada',
  ].filter(Boolean);
  const entrada = c.tokens.entrada + c.tokens.cacheLeitura + c.tokens.cacheEscrita;
  return (
    <li className="border-b border-borda">
      <button
        type="button"
        onClick={aoAbrir}
        className="flex w-full flex-col gap-0.5 px-4 py-2 text-left text-sm hover:bg-linha"
      >
        <span className="flex w-full items-center gap-2.5">
          <Etiqueta tom={SITUACAO[c.situacao].tom}>{SITUACAO[c.situacao].texto}</Etiqueta>
          <span className="font-semibold">{nomeDoPapel(c.papel)}</span>
          <span className="min-w-0 truncate text-xs text-suave">{c.modelo}</span>
          <span className="ml-auto shrink-0 tabular-nums">{segundos(c.latenciaMs)}</span>
          <span className="w-24 shrink-0 text-right font-medium tabular-nums">{usd(c.custoUsd)}</span>
        </span>
        <span className="text-xs text-suave tabular-nums">
          {horario(c.criadoEm)} · {milhar(entrada)} → {milhar(c.tokens.saida)} tokens
          {c.tokens.cacheLeitura > 0 && ` · ${milhar(c.tokens.cacheLeitura)} lidos do cache`}
          {c.tokens.cacheEscrita > 0 && ` · ${milhar(c.tokens.cacheEscrita)} gravados no cache`}
          {c.primeiroTextoMs !== undefined && ` · 1º texto em ${segundos(c.primeiroTextoMs)}`}
          {notas.length > 0 && ` · ${notas.join(' · ')}`}
        </span>
        {c.erro && <span className="text-xs text-alerta">{c.erro}</span>}
        {c.desvios.map((d) => (
          <span key={d} className="text-xs text-[#ead98c]">
            desvio: {d}
          </span>
        ))}
      </button>
    </li>
  );
}

const PROBLEMA: Record<Problema['tipo'], { texto: string; tom: Tom }> = {
  AVISO: { texto: 'aviso', tom: 'amarelo' },
  RECUSA: { texto: 'recusado', tom: 'neutro' },
  INTERRUPCAO: { texto: 'interrompeu', tom: 'vermelho' },
};

export function Problemas({ problemas }: { problemas: readonly Problema[] }) {
  return (
    <Bloco
      titulo="Problemas"
      className={classes('shrink-0', problemas.length > 0 && 'max-h-[35%]')}
      lado={
        problemas.length > 0 && <span className="text-xs text-suave tabular-nums">{problemas.length}</span>
      }
    >
      {problemas.length === 0 ? (
        <p className="px-4 pb-3 text-sm text-suave">Nenhum aviso, recusa ou queda nesta partida.</p>
      ) : (
        <ul className={classes('min-h-0 border-t border-borda', ROLAGEM)}>
          {problemas.toReversed().map((p, i) => (
            <li
              // biome-ignore lint/suspicious/noArrayIndexKey: a lista só cresce, e este número não muda.
              key={problemas.length - i}
              className="flex items-baseline gap-2.5 border-b border-borda px-4 py-1.5 text-sm"
            >
              <span className="shrink-0 text-xs text-suave tabular-nums">{horario(p.em)}</span>
              <Etiqueta tom={PROBLEMA[p.tipo].tom}>{PROBLEMA[p.tipo].texto}</Etiqueta>
              <span className="min-w-0 break-words">{p.texto}</span>
            </li>
          ))}
        </ul>
      )}
    </Bloco>
  );
}
