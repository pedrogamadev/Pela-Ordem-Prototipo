import type { CasoDoAluno } from '@pela-ordem/contracts';
import { type CSSProperties, useCallback, useEffect, useState } from 'react';
import { numeroDoCaso } from '../../lib/formato.ts';
import { menosMovimento } from '../../lib/movimento.ts';
import { som } from '../../lib/som.ts';
import { Botao, classes } from '../../lib/ui.tsx';
import { duracaoDaFala, falaDaVez, naAbertura, proximaFala } from '../../sessao/abertura.ts';
import { useLoja } from '../../sessao/usar-loja.ts';

/** Das portas fechadas até a pessoa estar dentro. As animações, em estilos.css, somam o mesmo tempo. */
const PORTAS_MS = 3_100;

/**
 * Passa a abertura da sessão: as portas e, depois, uma fala do juiz por vez. Devolve a partida como a tela deve
 * mostrá-la. Quem pede menos movimento não vê as portas e passa as falas pelo botão.
 */
export function useAbertura() {
  const { abertura, eventos, estado, seguirAbertura } = useLoja((s) => s);
  const [portas, setPortas] = useState(() => !menosMovimento());
  const entrar = useCallback(() => setPortas(false), []);
  const naPorta = abertura === 0 && portas;
  const fala = abertura === null ? null : falaDaVez(eventos, abertura);
  // Com a ata ainda chegando, não há para onde seguir.
  const segue = abertura !== null && !naPorta && proximaFala(eventos, abertura) !== abertura;

  // Um relógio, e não o fim da animação: se ela não rodar, o jogo começa do mesmo jeito.
  useEffect(() => {
    if (!segue || (abertura !== 0 && menosMovimento())) return;
    const t = setTimeout(seguirAbertura, abertura === 0 ? 0 : duracaoDaFala(fala ?? ''));
    return () => clearTimeout(t);
  }, [segue, abertura, fala, seguirAbertura]);

  return {
    abrindo: abertura !== null,
    naPorta,
    entrar,
    ...(abertura === null ? { eventos, estado } : naAbertura(eventos, abertura)),
  };
}

/** No lugar do campo de fala, enquanto o juiz abre a sessão. */
export function ControlesDaAbertura() {
  const { seguirAbertura, pularAbertura } = useLoja((s) => s);
  return (
    <div className="flex gap-2">
      <Botao tamanho="pequeno" estilo="contorno" autoFocus onClick={seguirAbertura}>
        Continuar <span aria-hidden>→</span>
      </Botao>
      <Botao tamanho="pequeno" onClick={pularAbertura}>
        Pular abertura <span aria-hidden>»</span>
      </Botao>
    </div>
  );
}

/** As portas do plenário, por cima da tela já pronta. Elas se abrem e a pessoa entra. */
export function Portas({
  caso,
  aoEntrar,
  aoPular,
}: {
  caso: Pick<CasoDoAluno, 'id' | 'titulo'> | null;
  aoEntrar: () => void;
  aoPular: () => void;
}) {
  useEffect(() => {
    som.ligar();
    som.cena(['PORTA'], 0);
    const t = setTimeout(aoEntrar, PORTAS_MS);
    return () => {
      clearTimeout(t);
      som.parar();
    };
  }, [aoEntrar]);

  return (
    <div className="fixed inset-0 z-40 overflow-hidden">
      <div className="absolute inset-0 grid origin-[50%_64%] motion-safe:animate-entrar grid-cols-[1fr_min(34rem,80vw)_1fr] grid-rows-[minmax(9rem,30%)_minmax(0,1fr)]">
        <div className={classes(PAREDE, 'col-span-3 flex flex-col items-center justify-center text-center')}>
          <p className="font-serif text-4xl font-bold tracking-wide text-destaque sm:text-6xl">
            Tribunal do Júri
          </p>
          {caso && (
            <p className="mt-3 text-base text-[#d9cbb2] sm:text-lg">
              {numeroDoCaso(caso.id)} · {caso.titulo}
            </p>
          )}
        </div>
        <div className={PAREDE} />
        <div
          aria-hidden="true"
          className="relative border-x-[14px] border-t-[14px] border-[#4a3118] perspective-[1500px]"
        >
          {/* A luz de dentro, que some quando os olhos se acostumam. */}
          <div className="absolute inset-0 motion-safe:animate-ofuscar bg-[radial-gradient(80%_80%_at_50%_45%,#fff3d6_0%,#edc988_60%,#b98343_100%)]" />
          <Folha lado="esquerda" />
          <Folha lado="direita" />
        </div>
        <div className={PAREDE} />
      </div>
      {/* Vem do escuro dos autos. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 motion-safe:animate-clarear bg-fundo" />
      <Botao tamanho="pequeno" className="absolute right-6 bottom-5" onClick={aoPular}>
        Pular abertura <span aria-hidden>»</span>
      </Botao>
    </div>
  );
}

const PAREDE = 'bg-[#1c130c] bg-[radial-gradient(60vw_70vh_at_50%_45vh,#3a2614_0%,#1c130c_100%)] bg-fixed';

/** Cada folha gira para dentro da sala, presa no batente do seu lado. */
function Folha({ lado }: { lado: 'esquerda' | 'direita' }) {
  const esquerda = lado === 'esquerda';
  return (
    <div
      style={{ '--giro': esquerda ? '88deg' : '-88deg' } as CSSProperties}
      className={classes(
        'absolute inset-y-0 grid w-1/2 motion-safe:animate-abrir-porta grid-rows-[5fr_2fr_4fr] gap-4 bg-[linear-gradient(100deg,#5c3c1e,#6d4825_45%,#523418)] p-5 sm:gap-5 sm:p-7',
        esquerda
          ? 'left-0 origin-left border-r border-[#22140a]'
          : 'right-0 origin-right border-l border-[#22140a]',
      )}
    >
      {[0, 1, 2].map((almofada) => (
        <div
          key={almofada}
          className="border-2 border-t-[#2b1a0c] border-r-[#87592f] border-b-[#87592f] border-l-[#2b1a0c] bg-[linear-gradient(160deg,#4d3118,#67431f)]"
        />
      ))}
      <span
        className={classes(
          'absolute top-[46%] h-28 w-2 rounded-full bg-[linear-gradient(90deg,#8a6426,#f0cf87_45%,#8a6426)] shadow-[0_2px_6px_rgb(0_0_0/0.6)]',
          esquerda ? 'right-2.5' : 'left-2.5',
        )}
      />
    </div>
  );
}
