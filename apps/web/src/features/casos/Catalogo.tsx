import type { CasoResumo } from '@pela-ordem/contracts';
import { type CSSProperties, useRef, useState } from 'react';
import { classes } from '../../lib/ui.tsx';
import { CartaoDoCaso, CartaoEmBreve, MOVIMENTO } from './CartaoDoCaso.tsx';
import { type CasoEmBreve, EM_BREVE } from './em-breve.ts';
import { desvioAoAbrir, emFileiras } from './fileira.ts';

type Item = { pronto: CasoResumo } | { emBreve: CasoEmBreve };

/** Primeiro os que dão para jogar, depois os anunciados. */
export function Catalogo({
  casos,
  aoEscolher,
}: {
  casos: readonly CasoResumo[];
  aoEscolher: (casoId: string) => void;
}) {
  const itens: Item[] = [...casos.map((pronto) => ({ pronto })), ...EM_BREVE.map((emBreve) => ({ emBreve }))];
  return (
    <div className="space-y-4">
      {emFileiras(itens).map((fileira) => (
        <Fileira key={idDo(fileira[0])} itens={fileira} aoEscolher={aoEscolher} />
      ))}
    </div>
  );
}

const idDo = (item: Item | undefined) => item && ('pronto' in item ? item.pronto.id : item.emBreve.id);

/** Um cartão aberto por vez. Os outros só saem do caminho, sem mudar de tamanho. */
function Fileira({ itens, aoEscolher }: { itens: Item[]; aoEscolher: (casoId: string) => void }) {
  const [aberto, setAberto] = useState<{ indice: number; desvio: number } | null>(null);
  const area = useRef<HTMLDivElement>(null);

  const abrir = (indice: number, cartao: HTMLElement) => {
    if (!area.current || aberto?.indice === indice) return;
    const fileira = area.current.getBoundingClientRect();
    const { left, height } = cartao.getBoundingClientRect();
    const desvio = desvioAoAbrir({
      indice,
      esquerda: left - fileira.left,
      altura: height,
      larguraDaFileira: fileira.width,
    });
    setAberto({ indice, desvio });
  };

  return (
    <div
      ref={area}
      onPointerLeave={() => setAberto(null)}
      className="@container -mx-6 snap-x scroll-px-6 overflow-x-auto px-6 expande:mx-0 expande:overflow-x-clip expande:px-0"
    >
      <ul
        style={{ '--desvio': `${-(aberto?.desvio ?? 0)}px` } as CSSProperties}
        className={classes(
          'flex w-max gap-4 motion-safe:transition-[translate] expande:translate-x-(--desvio)',
          MOVIMENTO,
        )}
      >
        {itens.map((item, i) => {
          const abertura = {
            aberto: aberto?.indice === i,
            aoAbrir: (cartao: HTMLElement) => abrir(i, cartao),
            aoFechar: () => setAberto((a) => (a?.indice === i ? null : a)),
          };
          return 'pronto' in item ? (
            <CartaoDoCaso
              key={item.pronto.id}
              caso={item.pronto}
              aoEscolher={() => aoEscolher(item.pronto.id)}
              {...abertura}
            />
          ) : (
            <CartaoEmBreve key={item.emBreve.id} caso={item.emBreve} {...abertura} />
          );
        })}
      </ul>
    </div>
  );
}
