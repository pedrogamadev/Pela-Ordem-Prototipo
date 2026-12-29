import type { CasoResumo } from '@pela-ordem/contracts';
import type { ReactNode } from 'react';
import { numeroDoCaso } from '../../lib/formato.ts';
import { classes, Etiqueta } from '../../lib/ui.tsx';
import { Ilustracao } from '../plenario/Figura.tsx';
import { CenaDaCapa } from './Capas.tsx';
import type { CasoEmBreve } from './em-breve.ts';

/** Cartão, capa e fileira se mexem juntos: com tempos diferentes, o cartão sairia de baixo do mouse. */
export const MOVIMENTO = 'motion-safe:duration-300 motion-safe:ease-out';

type Abertura = { aberto: boolean; aoAbrir: (cartao: HTMLElement) => void; aoFechar: () => void };

export function CartaoDoCaso({
  caso,
  aoEscolher,
  ...abertura
}: { caso: CasoResumo; aoEscolher: () => void } & Abertura) {
  return (
    <Cartao
      {...abertura}
      id={caso.id}
      titulo={caso.titulo}
      resumo={caso.resumo}
      aoEscolher={aoEscolher}
      personagens={<Elenco caso={caso} aberto={abertura.aberto} />}
    >
      {/* Sem largura para os dois na mesma linha, as etiquetas sobem e o botão fica por último. */}
      <span className="flex flex-wrap-reverse items-center gap-x-4 gap-y-3">
        <span className="inline-flex rounded-lg bg-destaque px-4 py-2 text-[0.9375rem] font-semibold text-tinta">
          Abrir o caso
        </span>
        <span className="flex flex-wrap items-center gap-2">
          {/* O artigo da lei fica para a página do caso. */}
          <Etiqueta tom="quente">{caso.crime.replace(/ \(.*/, '')}</Etiqueta>
          <Etiqueta>{caso.duracaoMin} min</Etiqueta>
        </span>
      </span>
    </Cartao>
  );
}

/**
 * O réu na frente, com o promotor e a juíza atrás. Fechado, os três cabem na faixa à vista; aberto, eles se
 * afastam. Sem mouse, os detalhes estão sempre à vista, e todos sobem para o texto não cobrir os rostos.
 */
function Elenco({ caso, aberto }: { caso: CasoResumo; aberto: boolean }) {
  const { promotor, juiz } = caso.personagens;
  const lugar = classes('absolute -translate-x-1/2 motion-safe:transition-[left]', MOVIMENTO);
  const atras = classes(lugar, 'bottom-[42%] h-[47%] brightness-[.6] expande:bottom-[15%] expande:h-[62%]');
  return (
    <>
      <div className={classes(atras, 'left-[63%]', aberto && 'expande:left-[52%]')}>
        <Ilustracao casoId={caso.id} papel={{ promotor: promotor.id }} className="aspect-square h-full" />
      </div>
      <div className={classes(atras, 'left-[81%]', aberto && 'expande:left-[89%]')}>
        <Ilustracao casoId={caso.id} papel={{ juiz: juiz.id }} className="aspect-square h-full" />
      </div>
      <div
        className={classes(
          lugar,
          'bottom-[31%] left-[72%] h-[52%] drop-shadow-[0_0_20px_rgb(0_0_0/0.8)] expande:bottom-0 expande:h-[66%]',
          aberto && 'expande:left-[71%]',
        )}
      >
        <Ilustracao casoId={caso.id} papel="reu" className="aspect-square h-full" />
      </div>
    </>
  );
}

export function CartaoEmBreve({ caso, ...abertura }: { caso: CasoEmBreve } & Abertura) {
  return (
    <Cartao {...abertura} id={caso.id} titulo={caso.titulo} resumo={caso.resumo} selo="Em breve">
      <Etiqueta>{caso.etiqueta}</Etiqueta>
    </Cartao>
  );
}

/**
 * Fechado, 9:16 com o título. Aberto, 16:9 com os detalhes, e a capa desliza até mostrar a cena inteira.
 * Sem mouse ou em tela estreita ele não abre: fica em 9:16, com os detalhes sempre à vista.
 * Sem `aoEscolher`, recebe o foco e abre, mas não leva a lugar nenhum.
 */
function Cartao({
  id,
  titulo,
  resumo,
  selo,
  personagens,
  aberto,
  aoAbrir,
  aoFechar,
  aoEscolher,
  children,
}: {
  id: string;
  titulo: string;
  resumo: string;
  selo?: string;
  personagens?: ReactNode;
  aoEscolher?: () => void;
  children: ReactNode;
} & Abertura) {
  const legenda = 'absolute bottom-0 left-0 motion-safe:transition-opacity';
  return (
    <li
      className={classes(
        'h-[28.5rem] w-64 shrink-0 snap-start expande:h-(--altura-capa) motion-safe:transition-[width]',
        MOVIMENTO,
        aberto ? 'expande:w-(--largura-capa-aberta)' : 'expande:w-(--largura-capa)',
      )}
    >
      <button
        type="button"
        aria-disabled={aoEscolher ? undefined : true}
        onClick={aoEscolher}
        // Só o movimento de verdade abre. `pointerenter` também dispara quando a fileira anda sob o mouse parado.
        onPointerMove={(e) => e.pointerType === 'mouse' && aoAbrir(e.currentTarget)}
        onFocus={(e) => aoAbrir(e.currentTarget)}
        onBlur={aoFechar}
        className={classes(
          'relative isolate block size-full overflow-hidden rounded-2xl border bg-plenario text-left focus-visible:-outline-offset-2',
          aberto && aoEscolher ? 'border-borda expande:border-destaque' : 'border-borda',
          !aoEscolher && 'cursor-default',
        )}
      >
        <span
          aria-hidden
          className={classes(
            'absolute inset-y-0 left-0 -z-10 block aspect-video -translate-x-[56%] motion-safe:transition-[translate]',
            MOVIMENTO,
            aberto && 'expande:translate-x-0',
          )}
        >
          <CenaDaCapa casoId={id} />
          {personagens}
        </span>
        <span className="absolute inset-x-0 bottom-0 -z-10 block h-3/4 bg-linear-to-t from-[#0b0d11] via-[#0b0d11]/95 via-45% to-transparent to-80% expande:h-1/2 expande:via-[#0b0d11]/80 expande:to-100%" />
        <span
          className={classes(
            'absolute inset-0 -z-10 hidden bg-linear-to-tr from-[#0b0d11] from-10% via-[#0b0d11]/55 via-35% to-transparent to-60% motion-safe:transition-opacity expande:block',
            MOVIMENTO,
            !aberto && 'opacity-0',
          )}
        />
        {selo && (
          <span className="absolute top-3 left-3 rounded-full border border-white/25 bg-[#0b0d11]/75 px-2.5 py-1 text-xs font-semibold tracking-wide uppercase">
            {selo}
          </span>
        )}
        <span
          aria-hidden
          className={classes(
            legenda,
            'hidden w-(--largura-capa) p-4 expande:block',
            aberto ? 'opacity-0 motion-safe:duration-100' : 'motion-safe:delay-150 motion-safe:duration-150',
          )}
        >
          <Titulo id={id} titulo={titulo} className="text-2xl" />
        </span>
        <span
          className={classes(
            legenda,
            'w-full p-4 expande:w-[calc(var(--largura-capa-aberta)*0.62)] expande:p-6',
            aberto
              ? 'motion-safe:delay-100 motion-safe:duration-200'
              : 'motion-safe:duration-100 expande:opacity-0',
          )}
        >
          <Titulo id={id} titulo={titulo} className="text-2xl expande:text-4xl" />
          <span className="mt-2 mb-4 block text-[0.9375rem] text-pretty text-[#d6d0c4] expande:text-base">
            {resumo}
          </span>
          {children}
        </span>
      </button>
    </li>
  );
}

function Titulo({ id, titulo, className }: { id: string; titulo: string; className: string }) {
  return (
    <>
      <span className="block text-xs font-semibold tracking-wide text-destaque uppercase">
        {numeroDoCaso(id)}
      </span>
      <span className={classes('mt-1 block font-serif leading-[1.1] font-bold text-balance', className)}>
        {titulo}
      </span>
    </>
  );
}
