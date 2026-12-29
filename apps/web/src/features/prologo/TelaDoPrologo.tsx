import type { CasoResumo, CenaDoPrologo, PrologoDoAluno } from '@pela-ordem/contracts';
import { useEffect, useState } from 'react';
import { BotaoDeSom } from '../../lib/BotaoDeSom.tsx';
import { dataPorExtenso, numeroDoCaso } from '../../lib/formato.ts';
import { enderecoDaImagem } from '../../lib/personagens.ts';
import { som } from '../../lib/som.ts';
import { Botao, classes } from '../../lib/ui.tsx';
import { duracaoDaCena, horaEmDestaque, partesDoTexto, textoLido } from '../../sessao/prologo.ts';
import { useLoja } from '../../sessao/usar-loja.ts';
import { QUADROS, QuadroDaCena } from './Quadros.tsx';

export function TelaDoPrologo({ caso, prologo }: { caso: CasoResumo; prologo: PrologoDoAluno }) {
  const verDificuldade = useLoja((s) => s.verDificuldade);
  return <Prologo caso={caso} prologo={prologo} aoTerminar={verDificuldade} />;
}

function useAbaOculta(): boolean {
  const [oculta, setOculta] = useState(false);
  useEffect(() => {
    const conferir = () => setOculta(document.hidden);
    document.addEventListener('visibilitychange', conferir);
    return () => document.removeEventListener('visibilitychange', conferir);
  }, []);
  return oculta;
}

/**
 * As cenas passam sozinhas. Quem as passa é a animação da barra no alto: pausar a barra pausa tudo, e quem pede
 * menos movimento não tem animação nenhuma, então avança pelo botão. Depois da última, vem o título do caso.
 */
export function Prologo({
  caso,
  prologo: { cenas, testemunhaId, temFotoDaVitima },
  aoTerminar,
}: {
  caso: Pick<CasoResumo, 'id' | 'titulo'>;
  prologo: PrologoDoAluno;
  aoTerminar: () => void;
}) {
  const [indice, setIndice] = useState(0);
  const [pausado, setPausado] = useState(false);
  const parado = useAbaOculta() || pausado;
  const cena = cenas[indice];
  const avancar = () => {
    setPausado(false);
    setIndice((i) => Math.min(i + 1, cenas.length));
  };

  useEffect(() => som.pausar(parado), [parado]);
  useEffect(() => {
    if (!cena) return som.cena(['IMPACTO'], 0.45);
    const { efeitos, ambiente } = QUADROS[cena.quadro];
    som.cena(efeitos, ambiente);
  }, [cena]);
  useEffect(() => () => som.parar(), []);

  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') aoTerminar();
    };
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, [aoTerminar]);

  // As ilustrações chegam antes da cena que as usa: sem isto, ela abriria vazia.
  useEffect(() => {
    const enderecos = [
      enderecoDaImagem(caso.id, 'reu'),
      enderecoDaImagem(caso.id, { testemunha: testemunhaId }, 'nervoso'),
      ...(temFotoDaVitima ? [enderecoDaImagem(caso.id, 'vitima')] : []),
    ];
    for (const endereco of enderecos) new Image().src = endereco;
  }, [caso.id, testemunhaId, temFotoDaVitima]);

  return (
    <main
      data-parado={parado || undefined}
      className="relative isolate flex h-dvh min-h-96 flex-col overflow-hidden bg-black"
    >
      <h1 className="sr-only">A história do caso: {caso.titulo}</h1>
      {cena ? (
        <>
          {/* Começa embaixo da barra do alto, que senão cortaria o desenho. */}
          <div
            key={indice}
            aria-hidden="true"
            className="absolute inset-x-0 top-18 bottom-0 motion-safe:animate-cena"
          >
            <QuadroDaCena
              quadro={cena.quadro}
              casoId={caso.id}
              testemunhaId={testemunhaId}
              temFotoDaVitima={temFotoDaVitima}
            />
          </div>
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[radial-gradient(75%_75%_at_50%_40%,transparent_35%,rgb(0_0_0/0.75)_100%)]"
          />
          {/* Clicar em qualquer lugar adianta. O teclado usa o botão "Continuar". */}
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            onClick={avancar}
            className="absolute inset-0"
          />
        </>
      ) : (
        <Titulo caso={caso} aoTerminar={aoTerminar} />
      )}

      <div className="pointer-events-none relative bg-black px-5 pt-4 pb-4 sm:px-8">
        <div aria-hidden="true" className="flex gap-1.5">
          {cenas.map((c, i) => (
            <span
              key={`${c.quadro}-${c.dia}`}
              className={classes(
                'h-0.5 flex-1 overflow-hidden rounded-full',
                i < indice ? 'bg-destaque' : 'bg-white/20',
              )}
            >
              {i === indice && (
                <span
                  className="block size-full origin-left bg-destaque motion-safe:animate-passar"
                  style={{ animationDuration: `${duracaoDaCena(c)}ms` }}
                  onAnimationEnd={avancar}
                />
              )}
            </span>
          ))}
        </div>
        <div className="pointer-events-auto mt-3 flex justify-end gap-2">
          <BotaoDeSom />
          {cena && (
            <>
              <Botao tamanho="pequeno" className="motion-reduce:hidden" onClick={() => setPausado((p) => !p)}>
                {pausado ? 'Seguir' : 'Pausar'}
              </Botao>
              <Botao tamanho="pequeno" onClick={aoTerminar}>
                Pular história <span aria-hidden>»</span>
              </Botao>
            </>
          )}
        </div>
      </div>

      {cena && (
        <div className="pointer-events-none relative mt-auto bg-linear-to-t from-black from-65% to-transparent px-5 pt-16 pb-6 sm:px-8 sm:pb-8">
          <div className="mx-auto flex max-w-6xl flex-wrap items-end gap-x-10 gap-y-3">
            <p aria-live="polite" className="sr-only">
              {dataPorExtenso(cena.dia)}
              {cena.hora && `, ${cena.hora}`}. {textoLido(cena.texto)}
            </p>
            <div key={indice} aria-hidden="true" className="contents">
              <Quando cena={cena} />
              <p className="min-w-0 flex-1 basis-80 font-serif text-xl leading-snug text-pretty motion-safe:[animation-delay:.5s] motion-safe:animate-revelar sm:text-[1.75rem] baixa:sm:text-2xl">
                <Censurado texto={cena.texto} />
              </p>
            </div>
            <Botao
              tamanho="pequeno"
              className="pointer-events-auto max-sm:ml-auto"
              autoFocus
              onClick={avancar}
            >
              Continuar <span aria-hidden>→</span>
            </Botao>
          </div>
        </div>
      )}
    </main>
  );
}

/** O relógio em destaque. Cena sem hora mostra o dia no lugar. */
function Quando({ cena }: { cena: CenaDoPrologo }) {
  const [dia, , mes, , ano] = dataPorExtenso(cena.dia).split(' ');
  const hora = cena.hora && horaEmDestaque(cena.hora);
  return (
    <p className="border-l-3 border-destaque pl-4 motion-safe:animate-cena">
      <span className="block text-sm text-[#d6d0c4]">
        {hora ? `${dia} de ${mes} de ${ano}${hora.antes && ` · ${hora.antes}`}` : ano}
      </span>
      <strong className="block font-serif text-[2.75rem] leading-none font-bold whitespace-nowrap tabular-nums sm:text-6xl baixa:sm:text-5xl">
        {hora ? hora.relogio : `${dia} de ${mes}`}
      </strong>
    </p>
  );
}

function Censurado({ texto }: { texto: string }) {
  return partesDoTexto(texto).map(({ texto, censurado, inicio }) =>
    censurado ? (
      <span
        key={inicio}
        style={{ width: `${texto.length * 0.62}em` }}
        className="mx-0.5 inline-block h-[0.95em] origin-left rounded-[2px] bg-[#c8c0b0] align-[-0.12em] motion-safe:animate-censurar motion-safe:[animation-delay:1.1s]"
      />
    ) : (
      texto
    ),
  );
}

function Titulo({ caso, aoTerminar }: { caso: Pick<CasoResumo, 'id' | 'titulo'>; aoTerminar: () => void }) {
  return (
    <section className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
      <p className="text-sm font-semibold tracking-[0.3em] text-destaque uppercase motion-safe:animate-revelar">
        {numeroDoCaso(caso.id)}
      </p>
      <h2 className="mt-4 text-5xl leading-[1.05] text-balance motion-safe:animate-revelar sm:text-7xl">
        {caso.titulo}
      </h2>
      <p className="mt-6 font-serif text-xl text-[#d6d0c4] motion-safe:[animation-delay:.9s] motion-safe:animate-revelar">
        A defesa está nas suas mãos.
      </p>
      <Botao
        estilo="primario"
        className="mt-10 motion-safe:[animation-delay:1.5s] motion-safe:animate-revelar"
        autoFocus
        onClick={aoTerminar}
      >
        Escolher a dificuldade <span aria-hidden>→</span>
      </Botao>
    </section>
  );
}
