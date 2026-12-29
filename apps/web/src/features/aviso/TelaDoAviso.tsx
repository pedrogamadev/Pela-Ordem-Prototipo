import { useEffect } from 'react';
import { BotaoDeSom } from '../../lib/BotaoDeSom.tsx';
import { som } from '../../lib/som.ts';
import { Botao, classes } from '../../lib/ui.tsx';
import { useLoja } from '../../sessao/usar-loja.ts';

export function TelaDoAviso() {
  const aceitarAviso = useLoja((s) => s.aceitarAviso);
  return <Aviso aoAceitar={aceitarAviso} />;
}

const PARAGRAFOS = [
  'Todos os personagens, nomes, lugares e fatos são fictícios. Qualquer semelhança com pessoas ou acontecimentos reais é mera coincidência.',
  'A acusação, a testemunha, o juiz e os jurados são feitos por inteligência artificial, que pode cometer erros, inclusive sobre a lei.',
  'Este simulador serve para estudo e não substitui orientação jurídica.',
];
const ENTRADA = [
  'motion-safe:[animation-delay:1.6s]',
  'motion-safe:[animation-delay:2.4s]',
  'motion-safe:[animation-delay:3.2s]',
];

/** Igual em todos os casos, entre a conversa com o cliente e os autos. */
export function Aviso({ aoAceitar }: { aoAceitar: () => void }) {
  useEffect(() => {
    som.ligar();
    som.cena(['IMPACTO'], 0.3);
    return () => som.parar();
  }, []);
  return (
    <main className="relative flex min-h-dvh flex-col items-center bg-black px-6 py-10 text-center sm:py-14 baixa:sm:py-10">
      <div className="absolute top-4 right-5 sm:right-8">
        <BotaoDeSom />
      </div>
      <p className="mt-6 font-serif text-5xl font-bold motion-safe:animate-revelar sm:text-6xl">
        Pela <span className="text-destaque">Ordem</span>
      </p>
      <div
        aria-hidden="true"
        className="mt-6 h-px w-40 bg-destaque motion-safe:animate-censurar motion-safe:[animation-delay:.6s]"
      />
      <div className="my-auto max-w-[44rem] py-8">
        <h1 className="text-2xl motion-safe:[animation-delay:.9s] motion-safe:animate-revelar sm:text-3xl">
          Esta é uma obra de ficção.
        </h1>
        {PARAGRAFOS.map((texto, i) => (
          <p
            key={texto}
            className={classes(
              'mt-5 text-base leading-relaxed text-pretty text-[#d6d0c4] motion-safe:animate-revelar sm:text-lg',
              ENTRADA[i],
            )}
          >
            {texto}
          </p>
        ))}
      </div>
      <Botao
        estilo="primario"
        className="motion-safe:[animation-delay:3.8s] motion-safe:animate-revelar"
        autoFocus
        onClick={aoAceitar}
      >
        Entendi, abrir os autos <span aria-hidden>→</span>
      </Botao>
    </main>
  );
}
