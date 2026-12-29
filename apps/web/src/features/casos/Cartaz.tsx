import type { CasoResumo, Emocao } from '@pela-ordem/contracts';
import type { PointerEvent } from 'react';
import { numeroDoCaso } from '../../lib/formato.ts';
import type { Papel } from '../../lib/personagens.ts';
import { classes, Etiqueta } from '../../lib/ui.tsx';
import { Ilustracao, NomeEPapel } from '../plenario/Figura.tsx';

/** O ponteiro vira duas variáveis de -1 a 1. O CSS move as camadas, sem renderizar nada de novo. */
function seguirPonteiro(e: PointerEvent<HTMLElement>) {
  if (e.pointerType !== 'mouse') return;
  const el = e.currentTarget;
  const { left, top, width, height } = el.getBoundingClientRect();
  el.style.setProperty('--px', String(((e.clientX - left) / width) * 2 - 1));
  el.style.setProperty('--py', String(((e.clientY - top) / height) * 2 - 1));
}

function voltarAoCentro(e: PointerEvent<HTMLElement>) {
  e.currentTarget.style.removeProperty('--px');
  e.currentTarget.style.removeProperty('--py');
}

/** Quem está mais perto se move mais, e para o lado do ponteiro. Quem está atrás, para o lado oposto. */
const CAMADA =
  'motion-safe:transition-[translate] motion-safe:duration-300 motion-safe:ease-out motion-safe:[translate:calc(var(--px,0)*var(--fundura))_calc(var(--py,0)*var(--fundura)*0.4)]';

function NoCartaz({
  casoId,
  papel,
  emocao,
  nome,
  descricao,
  principal = false,
  entrada,
}: {
  casoId: string;
  papel: Papel;
  emocao?: Emocao;
  nome: string;
  descricao: string;
  principal?: boolean;
  /** Quando entra e quanto se aproxima do centro. */
  entrada: string;
}) {
  return (
    <div className={classes('flex min-w-0 flex-col items-center', principal && 'z-10')}>
      <div className={classes('flex justify-center motion-safe:animate-erguer', entrada)}>
        <Ilustracao
          casoId={casoId}
          papel={papel}
          emocao={emocao}
          className={classes(
            'aspect-square',
            CAMADA,
            principal
              ? 'h-42 [--fundura:9px] drop-shadow-[0_0_28px_rgb(0_0_0/0.75)] sm:h-66 lg:h-74 lg:baixa:h-57'
              : 'h-36 [--fundura:-6px] brightness-[.55] sm:h-56 lg:h-64 lg:baixa:h-49',
          )}
        />
      </div>
      <NomeEPapel
        nome={nome}
        papel={descricao}
        className="z-20 w-full border-t-4 border-[#4a3a27] bg-[#2a221a] px-1 py-1.5 text-center max-sm:h-20"
      />
    </div>
  );
}

/** A capa do caso: só o réu, o promotor e o juiz. A testemunha e os jurados ficam para o plenário. */
export function Cartaz({ caso, humorDoPromotor }: { caso: CasoResumo; humorDoPromotor: Emocao }) {
  const { reu, promotor, juiz } = caso.personagens;
  return (
    <div
      onPointerMove={seguirPonteiro}
      onPointerLeave={voltarAoCentro}
      className="relative isolate grid overflow-hidden rounded-[0.875rem] bg-[radial-gradient(60%_90%_at_72%_45%,#4a3216_0%,#241a10_45%,var(--color-plenario)_100%)] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"
    >
      <div className="flex flex-col justify-center px-6 py-5 lg:py-4">
        <p className="flex flex-wrap items-baseline gap-x-3 text-xs">
          <span className="font-semibold tracking-wide text-destaque uppercase">{numeroDoCaso(caso.id)}</span>
          <span className="text-suave">cerca de {caso.duracaoMin} min</span>
        </p>
        <h2 className="mt-2 text-4xl leading-[1.05] text-balance lg:text-5xl">{caso.titulo}</h2>
        <p className="mt-3 max-w-[44ch] text-base text-[#d6d0c4]">{caso.resumo}</p>
        <p className="mt-4">
          <Etiqueta tom="quente">{caso.crime}</Etiqueta>
        </p>
      </div>
      <div className="grid grid-cols-3 items-end pt-3">
        <NoCartaz
          casoId={caso.id}
          papel={{ promotor: promotor.id }}
          emocao={humorDoPromotor}
          nome={promotor.nome}
          descricao={`${promotor.cargo}, contra você`}
          entrada="ml-[14%] [animation-delay:.18s]"
        />
        <NoCartaz
          casoId={caso.id}
          papel="reu"
          nome={reu.nome}
          descricao="Réu, seu cliente"
          principal
          entrada="[animation-delay:.05s]"
        />
        <NoCartaz
          casoId={caso.id}
          papel={{ juiz: juiz.id }}
          nome={juiz.nome}
          descricao="Presidente do júri"
          entrada="mr-[14%] [animation-delay:.3s]"
        />
      </div>
    </div>
  );
}
