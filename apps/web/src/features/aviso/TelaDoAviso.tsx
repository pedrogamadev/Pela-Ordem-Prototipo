import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BotaoDeSom } from '../../lib/BotaoDeSom.tsx';
import { menosMovimento } from '../../lib/movimento.ts';
import { som } from '../../lib/som.ts';
import { Botao, classes } from '../../lib/ui.tsx';
import { useLoja } from '../../sessao/usar-loja.ts';

export function TelaDoAviso() {
  const aceitarAviso = useLoja((s) => s.aceitarAviso);
  const conhecido = useLoja((s) => s.avisoConhecido);
  return <Aviso direto={conhecido} aoAceitar={aceitarAviso} />;
}

const ITENS: { rotulo: string; texto: ReactNode }[] = [
  {
    rotulo: 'História',
    texto:
      'Todos os personagens, nomes, lugares e fatos são fictícios. Qualquer semelhança com pessoas ou acontecimentos reais é mera coincidência.',
  },
  {
    rotulo: 'IA',
    texto: (
      <>
        A acusação, a testemunha, o juiz e os jurados são feitos por inteligência artificial, que{' '}
        <strong className="bg-[#f6dc7a] box-decoration-clone px-1 font-semibold sm:whitespace-nowrap">
          pode cometer erros, inclusive sobre a lei.
        </strong>
      </>
    ),
  },
  { rotulo: 'Estudo', texto: 'Este simulador serve para estudo e não substitui orientação jurídica.' },
];

/** Quando o carimbo encosta na capa, com a espera da animação dele. O som sai junto. */
const BATIDA_MS = 850;
/** A duração de `abrir-capa`, em estilos.css. */
const ABERTURA_MS = 550;

/**
 * A capa da pasta dos autos, igual em todos os casos, entre a conversa com o cliente e os autos.
 * `direto`: quem já aceitou o aviso noutra partida não espera a entrada.
 */
export function Aviso({ direto = false, aoAceitar }: { direto?: boolean; aoAceitar: () => void }) {
  const [abrindo, setAbrindo] = useState(false);

  // O foco vai para o título, e não para o botão: um Enter a mais na conversa não pode aceitar o aviso.
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => titulo.current?.focus({ preventScroll: true }), []);

  // Em tela pequena, o botão fica no fim da página: sem isto, os autos abririam já rolados.
  useLayoutEffect(() => () => window.scrollTo(0, 0), []);

  useEffect(() => {
    som.ligar();
    som.cena([], 0.3);
    const batida = setTimeout(() => som.cena(['IMPACTO'], 0.3), direto || menosMovimento() ? 0 : BATIDA_MS);
    return () => {
      clearTimeout(batida);
      som.parar();
    };
  }, [direto]);

  // Um relógio, e não o fim da animação: se ela não rodar, os autos abrem do mesmo jeito.
  useEffect(() => {
    if (!abrindo) return;
    const abertura = setTimeout(aoAceitar, ABERTURA_MS);
    return () => clearTimeout(abertura);
  }, [abrindo, aoAceitar]);
  const aceitar = () => (menosMovimento() ? aoAceitar() : setAbrindo(true));

  return (
    <main className="relative isolate flex min-h-dvh flex-col items-center overflow-clip bg-[#0d0907] bg-[radial-gradient(70%_85%_at_50%_38%,#5a3d1b_0%,#2a1b10_48%,#0d0907_100%)] px-4 pt-5 pb-5 sm:px-6 sm:pb-8 baixa:sm:pb-5">
      <div className="flex w-full items-center justify-between gap-4 sm:px-2">
        <p className="font-serif text-2xl font-bold sm:text-3xl">
          Pela <span className="text-destaque">Ordem</span>
        </p>
        <BotaoDeSom />
      </div>

      <div
        className={classes(
          'relative my-auto w-full max-w-[46rem] pt-12 sm:pt-14 baixa:pt-10',
          !direto && 'motion-safe:animate-erguer',
        )}
      >
        <div className="relative perspective-[1800px]">
          <Miolo />
          <section
            aria-labelledby="aviso-titulo"
            className={classes(
              'relative origin-left rounded-r-xl rounded-l-sm bg-[linear-gradient(165deg,#dfcaa2_0%,#cdb387_55%,#bb9c69_100%)] py-6 pr-5 pl-8 text-tinta shadow-[0_24px_60px_rgb(0_0_0/0.55)] sm:py-8 sm:pr-10 sm:pl-14 baixa:sm:py-6',
              // A dobra da lombada.
              'before:absolute before:inset-y-0 before:left-3 before:w-px before:bg-tinta/25 sm:before:left-6',
              abrindo && 'motion-safe:animate-abrir-capa',
            )}
          >
            <div className="flex items-start justify-between gap-4">
              <h1
                ref={titulo}
                id="aviso-titulo"
                tabIndex={-1}
                className="text-2xl text-balance outline-none sm:text-4xl"
              >
                Esta é uma obra de ficção.
              </h1>
              <Carimbo parado={direto} />
            </div>
            <dl className="mt-5 border-t-2 border-tinta/70 sm:mt-6 baixa:sm:mt-4">
              {ITENS.map(({ rotulo, texto }) => (
                <div
                  key={rotulo}
                  className="border-b border-tinta/25 py-3 sm:grid sm:grid-cols-[6.5rem_minmax(0,1fr)] sm:py-4 baixa:sm:py-3"
                >
                  <dt className="text-xs leading-6 font-bold tracking-widest text-[#4a3620] uppercase">
                    {rotulo}
                  </dt>
                  <dd className="text-base leading-relaxed text-pretty sm:text-[1.0625rem]">{texto}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-6 flex justify-end baixa:mt-5">
              <Botao estilo="tinta" className="max-sm:w-full" onClick={aceitar}>
                Entendi, abrir os autos <span aria-hidden>→</span>
              </Botao>
            </div>
          </section>
        </div>
      </div>

      {/* A luz cai enquanto a capa abre, e os autos aparecem sobre a mesma cor. */}
      {abrindo && <div aria-hidden="true" className="absolute inset-0 bg-fundo motion-safe:animate-apagar" />}
    </main>
  );
}

/** O título já diz que é ficção: o carimbo é só para os olhos. */
function Carimbo({ parado }: { parado: boolean }) {
  return (
    <p
      aria-hidden="true"
      className={classes(
        'mt-1 shrink-0 rotate-[9deg] rounded-sm border-[3px] border-[#96271f] px-2 py-0.5 text-lg font-extrabold tracking-[0.15em] text-[#96271f] uppercase sm:border-4 sm:px-3 sm:text-3xl',
        !parado && 'motion-safe:animate-carimbar motion-safe:[animation-delay:.65s]',
      )}
    >
      Ficção
    </p>
  );
}

const LINHAS = [92, 86, 94, 70, 0, 90, 95, 83, 58, 0, 93, 88, 76];

/** O que fica atrás da capa: a contracapa, com a aba, e as folhas, que aparecem quando ela abre. */
function Miolo() {
  return (
    <div aria-hidden="true" className="absolute inset-0">
      <p className="absolute -top-8 left-5 h-12 rounded-t-lg bg-[#a98a58] px-4 pt-1.5 text-xs font-bold tracking-widest text-tinta uppercase sm:left-10">
        Autos do processo
      </p>
      <div className="absolute inset-0 -right-1.5 -bottom-1.5 rounded-xl bg-[#a98a58] shadow-[0_30px_70px_rgb(0_0_0/0.6)]" />
      <div className="absolute inset-y-2 right-0.5 left-3 rotate-[.7deg] bg-[#cfc6ad]" />
      <div className="absolute inset-y-2 right-1.5 left-3 overflow-hidden bg-[#e4dcc6] px-8 py-10 sm:px-14">
        <div className="h-5 w-2/5 bg-tinta/70" />
        {LINHAS.map((largura, i) => (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: a lista é fixa e tem larguras repetidas.
            key={i}
            className="mt-4 h-2 bg-tinta/20"
            style={{ width: `${largura}%` }}
          />
        ))}
      </div>
    </div>
  );
}
