import type { ComponentProps, ReactNode } from 'react';

export const classes = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

const ESTILO = {
  primario: 'bg-destaque text-tinta hover:bg-[#ebb571]',
  contorno: 'border border-destaque text-destaque hover:bg-destaque/10',
  neutro: 'border border-borda bg-linha text-texto hover:bg-[#2a303b]',
  /** Em cima de papel, onde o laranja some. */
  tinta: 'bg-tinta text-balao hover:bg-[#3a3126] focus-visible:outline-tinta',
} as const;

const TAMANHO = {
  normal: 'px-4 py-2.5 text-[0.9375rem]',
  pequeno: 'px-2.5 py-1 text-[0.8125rem]',
} as const;

export function Botao({
  estilo = 'neutro',
  tamanho = 'normal',
  className,
  ...resto
}: ComponentProps<'button'> & { estilo?: keyof typeof ESTILO; tamanho?: keyof typeof TAMANHO }) {
  return (
    <button
      type="button"
      {...resto}
      className={classes(
        'inline-flex shrink-0 items-center justify-center gap-2 rounded-lg font-semibold whitespace-nowrap transition-colors',
        'disabled:cursor-not-allowed disabled:opacity-50',
        ESTILO[estilo],
        TAMANHO[tamanho],
        className,
      )}
    />
  );
}

const TOM = {
  neutro: 'bg-[#2a3140] text-[#c9d2e2]',
  quente: 'bg-[#3a2c17] text-[#f0bd7c]',
  vermelho: 'bg-[#45211d] text-[#f2a593]',
  amarelo: 'bg-[#3b3519] text-[#ead98c]',
  azul: 'bg-[#1d3350] text-[#a9cbf0]',
  verde: 'bg-[#173a31] text-[#8fdcc3]',
} as const;
export type Tom = keyof typeof TOM;

export function Etiqueta({
  tom = 'neutro',
  className,
  children,
}: {
  tom?: Tom;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={classes(
        'inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap',
        TOM[tom],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Mensagem de erro perto de onde a pessoa está. Lida em voz alta por leitor de tela. */
export function Recusa({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="text-sm font-medium text-alerta">
      {children}
    </p>
  );
}
