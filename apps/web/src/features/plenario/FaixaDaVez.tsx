import type { Autor } from '@pela-ordem/contracts';
import { type ReactNode, useEffect } from 'react';
import { som } from '../../lib/som.ts';
import { classes } from '../../lib/ui.tsx';
import type { AvisoDaVez } from '../../sessao/cena.ts';

/**
 * De quem é a vez, colada em cima do campo de fala, que é onde a pessoa vai agir. Azul é a defesa e vinho é a
 * acusação, como nas faixas das becas. A cor só reforça: o título já diz tudo. Onde a página rola, como no
 * celular, ela fica presa no pé da tela.
 */
export function FaixaDaVez({
  aviso: { minhaVez, titulo, texto },
  falando,
  children,
}: {
  aviso: AvisoDaVez;
  falando: Autor | null;
  children?: ReactNode;
}) {
  const cor = minhaVez ? 'bg-vez' : falando === 'PROMOTOR' ? 'bg-promotor' : null;
  return (
    <div className="relative isolate flex min-h-13 shrink-0 flex-wrap items-center justify-between gap-x-6 gap-y-2 overflow-hidden border-t border-borda-quente bg-faixa px-6 py-2 max-lg:sticky max-lg:bottom-0 max-lg:z-30 baixa:min-h-11 baixa:py-1">
      {cor && (
        // A cor entra da esquerda para a direita a cada vez nova.
        <span
          key={`${titulo} ${texto}`}
          aria-hidden="true"
          className={classes('absolute inset-0 -z-10 origin-left motion-safe:animate-censurar', cor)}
        />
      )}
      <p role="status" className="flex flex-wrap items-baseline gap-x-3.5">
        <strong
          className={classes(
            'font-serif text-2xl leading-tight font-bold',
            minhaVez ? 'text-white' : 'text-[#f0dcbc]',
          )}
        >
          {titulo}
        </strong>{' '}
        <span className={minhaVez ? 'text-base font-medium text-white' : 'text-sm text-[#ddd0bb]'}>
          {texto}
        </span>
      </p>
      {children}
    </div>
  );
}

/** Um toque curto quando a vez passa a ser do aluno, que pode estar lendo os autos. */
export function useSomDaVez({ minhaVez, texto }: AvisoDaVez) {
  const vez = minhaVez ? texto : null;
  useEffect(() => {
    if (vez !== null) som.cena(['VEZ'], 0);
  }, [vez]);
  // Depois de um F5, o navegador só deixa tocar a partir do primeiro gesto.
  useEffect(() => {
    const gestos = ['pointerdown', 'keydown'] as const;
    for (const gesto of gestos) window.addEventListener(gesto, som.ligar, { once: true });
    return () => {
      for (const gesto of gestos) window.removeEventListener(gesto, som.ligar);
    };
  }, []);
}
