import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { horaDaAta, NOME_DA_FASE, NOME_DO_INSTRUMENTO } from '../../lib/formato.ts';
import { Botao, classes, Etiqueta, type Tom } from '../../lib/ui.tsx';
import type { Acoes, Instrumento } from '../../sessao/acoes.ts';
import { type ItemDaAta, nomeDoAutor } from '../../sessao/ata.ts';
import { BotoesDeContestacao } from './Contestar.tsx';

const FOLGA_DO_FIM_PX = 32;

export function Ata({
  itens,
  acoes,
  travado,
  aoContestar,
}: {
  itens: ItemDaAta[];
  acoes: Acoes;
  travado: boolean;
  aoContestar: (seq: number, instrumento: Instrumento) => void;
}) {
  const lista = useRef<HTMLDivElement>(null);
  const presaAoFim = useRef(true);
  const [longeDoFim, setLongeDoFim] = useState(false);

  const irAoFim = useCallback(() => {
    const el = lista.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, []);
  // A cada mudança, e não só com linha nova: os botões que somem ou aparecem também mudam a altura.
  useLayoutEffect(() => {
    if (presaAoFim.current) irAoFim();
  });
  // O rodapé cresce e encolhe conforme a fase, e a ata muda de tamanho sem ser desenhada de novo.
  useEffect(() => {
    if (!lista.current) return;
    const vigia = new ResizeObserver(() => {
      if (presaAoFim.current) irAoFim();
    });
    vigia.observe(lista.current);
    return () => vigia.disconnect();
  }, [irAoFim]);

  return (
    <section
      aria-label="Ata da sessão"
      className="relative flex min-h-0 flex-1 flex-col rounded-2xl border border-borda bg-painel"
    >
      <header className="flex items-baseline justify-between px-4 pt-3 pb-2">
        <h2 className="text-lg">Ata</h2>
        <p className="text-xs text-suave">tudo o que foi dito</p>
      </header>
      <div
        ref={lista}
        role="log"
        // Rolagem pelo teclado.
        // biome-ignore lint/a11y/noNoninteractiveTabindex: região com rolagem precisa receber foco
        tabIndex={0}
        aria-label="Linhas da ata"
        onScroll={(e) => {
          const el = e.currentTarget;
          presaAoFim.current = el.scrollHeight - el.scrollTop - el.clientHeight < FOLGA_DO_FIM_PX;
          setLongeDoFim(!presaAoFim.current);
        }}
        className="min-h-0 flex-1 space-y-2 overflow-y-auto px-4 pb-4 max-lg:max-h-[28rem]"
      >
        {itens.map((item) => (
          <Item
            key={item.seq}
            item={item}
            instrumentos={acoes.contestar[item.seq] ?? []}
            travado={travado}
            aoContestar={(i) => aoContestar(item.seq, i)}
          />
        ))}
      </div>
      {longeDoFim && (
        <Botao
          estilo="contorno"
          tamanho="pequeno"
          className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-topo shadow-lg"
          onClick={() => {
            presaAoFim.current = true;
            irAoFim();
          }}
        >
          Voltar ao fim <span aria-hidden>↓</span>
        </Botao>
      )}
    </section>
  );
}

export function Item({
  item,
  instrumentos,
  travado,
  aoContestar,
}: {
  item: ItemDaAta;
  instrumentos: readonly Instrumento[];
  travado: boolean;
  aoContestar: (instrumento: Instrumento) => void;
}) {
  if (item.tipo !== 'LINHA')
    return (
      <p className="flex items-center gap-3 pt-2 text-xs font-semibold tracking-wide text-suave uppercase before:h-px before:flex-1 before:bg-borda after:h-px after:flex-1 after:bg-borda">
        {item.tipo === 'FASE' ? NOME_DA_FASE[item.fase] : item.texto}
      </p>
    );
  const tom: Tom = item.decisao
    ? item.decisao === 'DEFERIDA'
      ? 'verde'
      : 'vermelho'
    : item.autor === 'DEFESA'
      ? 'azul'
      : 'neutro';
  return (
    <article
      className={classes(
        'rounded-lg border-l-4 px-3 py-2',
        item.destacar ? 'border-destaque bg-[#2e271c]' : 'border-transparent bg-linha',
      )}
    >
      <header className="flex items-center gap-2 text-xs">
        <time className="text-suave tabular-nums">{horaDaAta(item.em)}</time>
        <strong className="font-semibold">{nomeDoAutor(item.autor)}</strong>
        <span className="ml-auto flex flex-wrap justify-end gap-1">
          {item.destacar && <Etiqueta tom="quente">★ atenção</Etiqueta>}
          <Etiqueta tom={tom}>{item.etiqueta}</Etiqueta>
        </span>
      </header>
      <p className="mt-1 text-sm leading-snug wrap-anywhere">{item.texto}</p>
      {item.contestacoes?.map((c) => (
        <p key={c.instrumento} className="mt-1.5 text-xs text-suave">
          Contestada · {NOME_DO_INSTRUMENTO[c.instrumento].toLowerCase()} ·{' '}
          <span className={classes('font-semibold', c.decisao && COR_DA_DECISAO[c.decisao])}>
            {c.decisao ? c.decisao.toLowerCase() : 'aguardando o juiz'}
          </span>
        </p>
      ))}
      <BotoesDeContestacao
        instrumentos={instrumentos}
        texto={item.texto}
        travado={travado}
        aoContestar={aoContestar}
      />
    </article>
  );
}

const COR_DA_DECISAO = { DEFERIDA: 'text-positivo', INDEFERIDA: 'text-alerta' };
