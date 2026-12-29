import type { ModoDaIa } from '@pela-ordem/contracts/painel';
import type { ReactNode } from 'react';
import { classes } from '../lib/ui.tsx';

/** Rolagem discreta: são várias colunas rolando lado a lado. */
export const ROLAGEM = 'overflow-y-auto [scrollbar-color:#3a4250_transparent] [scrollbar-width:thin]';

export function Bloco({
  titulo,
  lado,
  className,
  children,
}: {
  titulo: string;
  /** À direita do título: um total, um botão. */
  lado?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={titulo}
      className={classes('flex min-h-0 flex-col rounded-xl border border-borda bg-painel', className)}
    >
      <header className="flex shrink-0 items-baseline justify-between gap-3 px-4 pt-3 pb-2">
        <h2 className="font-sans text-xs font-semibold tracking-wider text-suave uppercase">{titulo}</h2>
        {lado}
      </header>
      {children}
    </section>
  );
}

/** Quanto de um limite já foi. Só reforça: o número está sempre escrito ao lado. */
export function Medidor({ valor, limite }: { valor: number; limite: number }) {
  const parte = limite > 0 ? valor / limite : 1;
  const cor = parte >= 1 ? 'bg-alerta' : parte >= 0.75 ? 'bg-destaque' : 'bg-positivo';
  return (
    <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-linha">
      <div
        className={classes('h-full rounded-full', cor)}
        style={{ width: `${Math.min(100, Math.max(valor > 0 ? 1.5 : 0, parte * 100))}%` }}
      />
    </div>
  );
}

const OPCOES: { modo: ModoDaIa; nome: string }[] = [
  { modo: 'fake', nome: 'Gravada' },
  { modo: 'real', nome: 'Real' },
];

/** `mista`: nenhum dos dois fica marcado, e clicar em um põe todos os papéis nele. */
export function SeletorDeIa({
  rotulo,
  modo,
  impedido,
  grande = false,
  aoTrocar,
}: {
  rotulo: string;
  modo: ModoDaIa | 'mista';
  /** Por que a real não pode ser ligada. */
  impedido: string | null;
  grande?: boolean;
  aoTrocar: (modo: ModoDaIa) => void;
}) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: fieldset traria borda e legenda que não cabem numa linha.
    <div role="group" aria-label={rotulo} className="inline-flex shrink-0 rounded-lg bg-fundo p-0.5">
      {OPCOES.map((o) => {
        const ligado = o.modo === modo;
        const travado = o.modo === 'real' && impedido !== null;
        return (
          <button
            key={o.modo}
            type="button"
            aria-pressed={ligado}
            disabled={travado}
            title={travado ? impedido : undefined}
            onClick={() => ligado || aoTrocar(o.modo)}
            className={classes(
              'rounded-md font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40',
              grande ? 'px-3.5 py-1.5 text-sm' : 'px-2 py-0.5 text-xs',
              ligado
                ? o.modo === 'real'
                  ? 'bg-destaque text-tinta'
                  : 'bg-[#2a3140] text-texto'
                : 'text-suave enabled:hover:text-texto',
            )}
          >
            {o.nome}
          </button>
        );
      })}
    </div>
  );
}
