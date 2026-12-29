import { useSyncExternalStore } from 'react';
import { som } from './som.ts';
import { Botao } from './ui.tsx';

/** A escolha vale para as próximas vezes. */
export function BotaoDeSom() {
  const mudo = useSyncExternalStore(som.aoMudar, som.mudo, () => false);
  return (
    <Botao tamanho="pequeno" aria-pressed={!mudo} onClick={som.alternarMudo}>
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="size-4"
      >
        <path d="M11 5 6 9H3v6h3l5 4z" fill="currentColor" />
        <path d={mudo ? 'M16 9l5 6M21 9l-5 6' : 'M15 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11'} />
      </svg>
      <span>
        Som<span className="max-sm:sr-only"> {mudo ? 'desligado' : 'ligado'}</span>
      </span>
    </Botao>
  );
}
