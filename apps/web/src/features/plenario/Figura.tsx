import type { ReactNode } from 'react';
import { classes, Etiqueta, type Tom } from '../../lib/ui.tsx';

/** Uma pessoa em silhueta: cabeça e ombros. */
export function Silhueta({
  pele,
  roupa,
  toga = false,
  className,
}: {
  pele: string;
  roupa: string;
  toga?: boolean;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 80 88" aria-hidden="true" className={className}>
      <circle cx="40" cy="22" r="19" fill={pele} />
      <path d="M4 88c0-24 16-38 36-38s36 14 36 38z" fill={roupa} />
      {toga && <path d="M32 50h16l-8 13z" fill="#ece7dd" />}
    </svg>
  );
}

export type EtiquetaDaFigura = { texto: string; tom: Tom };

/** Personagem da cena, com nome e etiqueta. Quem fala ganha o anel de destaque. */
export function Figura({
  nome,
  pele,
  roupa,
  falando,
  etiqueta,
}: {
  nome: ReactNode;
  pele: string;
  roupa: string;
  falando: boolean;
  etiqueta?: EtiquetaDaFigura | undefined;
}) {
  return (
    <div className="flex w-[7.25rem] shrink-0 flex-col items-center gap-1 text-center">
      <div
        className={classes(
          'rounded-[2rem] border-[3px] px-2.5 pt-2',
          falando ? 'border-destaque' : 'border-transparent',
        )}
      >
        <Silhueta pele={pele} roupa={roupa} className="h-[clamp(3.25rem,10.5vh,5.25rem)]" />
      </div>
      <p className="text-sm leading-tight font-semibold">{nome}</p>
      {/* Altura reservada: a cena não pula quando a etiqueta aparece. */}
      <p className="flex h-5 items-center">
        {etiqueta && <Etiqueta tom={etiqueta.tom}>{etiqueta.texto}</Etiqueta>}
      </p>
    </div>
  );
}
