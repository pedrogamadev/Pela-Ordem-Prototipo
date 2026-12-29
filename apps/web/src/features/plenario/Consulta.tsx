import { type KeyboardEvent, type ReactNode, useId, useRef } from 'react';
import { classes, Etiqueta } from '../../lib/ui.tsx';
import type { Consulta as EstadoDaConsulta } from '../../sessao/consulta.ts';

type Aba = EstadoDaConsulta['aba'];

/**
 * A coluna da direita: a ata e os autos, um clique entre eles. As duas abas ficam montadas, uma por cima da
 * outra. Assim a ata continua seguindo a última linha, e os autos voltam no documento em que o aluno parou.
 */
export function Consulta({
  aba,
  aoTrocar,
  novas,
  documentos,
  ata,
  autos,
}: {
  aba: Aba;
  aoTrocar: (aba: Aba) => void;
  /** Linhas que entraram na ata desde que o aluno saiu dela. */
  novas: number;
  documentos: number;
  ata: ReactNode;
  /** `null` até o caso chegar, como logo depois de um F5. */
  autos: ReactNode | null;
}) {
  const id = useId();
  const lista = useRef<HTMLDivElement>(null);

  const aoTeclar = (e: KeyboardEvent) => {
    if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || !autos) return;
    e.preventDefault();
    const outra = aba === 'ATA' ? 'AUTOS' : 'ATA';
    aoTrocar(outra);
    lista.current?.querySelector<HTMLElement>(`[data-aba="${outra}"]`)?.focus();
  };

  const botao = (qual: Aba, conteudo: ReactNode) => (
    <button
      type="button"
      role="tab"
      id={`${id}-${qual}`}
      data-aba={qual}
      aria-selected={aba === qual}
      aria-controls={`${id}-painel-${qual}`}
      aria-keyshortcuts="Alt+A"
      title="Alt+A troca entre a ata e os autos"
      tabIndex={aba === qual ? 0 : -1}
      disabled={qual === 'AUTOS' && !autos}
      onClick={() => aoTrocar(qual)}
      className={classes(
        'flex items-center justify-center gap-2 border-b-2 px-3 py-2.5 font-serif text-lg leading-tight font-bold baixa:py-2',
        '-outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
        aba === qual ? 'border-destaque' : 'border-borda bg-topo text-suave hover:bg-linha hover:text-texto',
      )}
    >
      {conteudo}
    </button>
  );
  const painel = (qual: Aba, conteudo: ReactNode) => (
    <div
      role="tabpanel"
      id={`${id}-painel-${qual}`}
      aria-labelledby={`${id}-${qual}`}
      className={classes('min-h-0 min-w-0 [grid-area:1/1]', aba !== qual && 'invisible')}
    >
      {conteudo}
    </div>
  );
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-borda bg-painel max-lg:h-[32rem] max-lg:flex-none">
      <div
        ref={lista}
        role="tablist"
        aria-label="Ata e autos"
        onKeyDown={aoTeclar}
        className="grid shrink-0 grid-cols-2"
      >
        {botao(
          'ATA',
          <>
            Ata
            {novas > 0 && (
              <Etiqueta tom="quente" className="font-sans">
                {novas === 1 ? '1 nova' : `${novas} novas`}
              </Etiqueta>
            )}
          </>,
        )}
        {botao(
          'AUTOS',
          <>
            Autos
            {documentos > 0 && <Etiqueta className="font-sans">{documentos} documentos</Etiqueta>}
          </>,
        )}
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)]">
        {painel('ATA', ata)}
        {painel('AUTOS', autos)}
      </div>
    </div>
  );
}
