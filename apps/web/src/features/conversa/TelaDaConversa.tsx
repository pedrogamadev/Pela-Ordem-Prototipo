import type { CasoDoAluno } from '@pela-ordem/contracts';
import { useEffect, useRef, useState } from 'react';
import { Botao, classes } from '../../lib/ui.tsx';
import {
  avancar,
  falaAtual,
  INICIO_DA_CONVERSA,
  perguntar,
  perguntasAbertas,
  temMaisFalas,
} from '../../sessao/conversa.ts';
import { useLoja } from '../../sessao/usar-loja.ts';
import { Ilustracao } from '../plenario/Figura.tsx';
import { FundoDaConversa } from './Cenarios.tsx';
import { useTextoSurgindo } from './texto-surgindo.ts';

export function TelaDaConversa({ caso }: { caso: CasoDoAluno }) {
  const lerAutos = useLoja((s) => s.lerAutos);
  return <Conversa caso={caso} aoTerminar={lerAutos} />;
}

/** Por cima do ombro do advogado: ele de costas, o cliente de frente, e o fundo muda conforme a fala. */
export function Conversa({
  caso,
  aoTerminar,
}: {
  caso: Pick<CasoDoAluno, 'id' | 'personagens' | 'conversaComCliente'>;
  aoTerminar: () => void;
}) {
  const conversa = caso.conversaComCliente;
  const [estado, setEstado] = useState(INICIO_DA_CONVERSA);
  const fala = falaAtual(conversa, estado);
  const { letras, pronto, completar } = useTextoSurgindo(fala.texto);
  const continua = temMaisFalas(conversa, estado);
  const perguntas = perguntasAbertas(conversa, estado);
  const falando = fala.quem;

  const aoClicar = () => {
    if (!pronto) completar();
    else if (continua) setEstado(avancar(conversa, estado));
  };

  // O botão de continuar some na última fala. Sem isto, quem joga pelo teclado perderia o lugar.
  // O foco vai para o grupo, e não para um botão: um Enter a mais não pode escolher uma pergunta.
  const fim = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!continua) fim.current?.focus();
  }, [continua]);

  const cenarios = [...new Set([...conversa.cena, ...conversa.perguntas].map((f) => f.cenario))];
  return (
    <main className="relative isolate flex h-dvh min-h-120 flex-col overflow-hidden bg-black">
      <h1 className="sr-only">Conversa reservada com o cliente</h1>
      <FundoDaConversa cenarios={cenarios} atual={fala.cenario} />

      {/* As pessoas. A ilustração é cortada embaixo, atrás da caixa de texto. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute right-[-4%] bottom-[28vh] sm:right-[8%] sm:bottom-[14vh] lg:right-[15%]">
          <div className="origin-bottom motion-safe:animate-erguer motion-safe:[animation-delay:.25s]">
            <Ilustracao
              casoId={caso.id}
              papel="reu"
              className={classes(
                'aspect-square h-[min(62vh,92vw)] drop-shadow-[0_0_40px_rgb(0_0_0/0.8)] motion-safe:animate-respirar motion-safe:transition-[filter] motion-safe:duration-500',
                falando !== 'CLIENTE' && 'brightness-[.62]',
              )}
            />
          </div>
        </div>
        <div className="absolute bottom-[12vh] left-[-42%] sm:bottom-[-6vh] sm:left-[-12%] lg:left-[-2%]">
          <div className="origin-bottom motion-safe:animate-erguer">
            <Ilustracao
              casoId={caso.id}
              papel="defesa"
              className={classes(
                'aspect-square h-[min(84vh,112vw)] motion-safe:transition-[filter] motion-safe:duration-500',
                falando === 'ADVOGADO' ? 'brightness-90' : 'brightness-[.42]',
              )}
            />
          </div>
        </div>
      </div>

      {/* Clicar em qualquer lugar da cena continua. O teclado usa o botão da caixa de texto. */}
      <button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        onClick={aoClicar}
        className="absolute inset-0"
      />

      <div className="pointer-events-none relative h-[7vh] shrink-0 bg-black motion-safe:animate-faixa-de-cinema" />
      <div className="pointer-events-none relative flex items-start justify-between gap-4 px-5 pt-4 sm:px-8">
        {fala.legenda && (
          <p
            key={fala.legenda}
            className="border-l-3 border-destaque pl-3 font-serif text-lg [text-shadow:0_1px_8px_#000] motion-safe:animate-surgir max-sm:text-base"
          >
            {fala.legenda}
          </p>
        )}
        {/* No fim, "Ler os autos" faz o mesmo. */}
        {continua && (
          <Botao tamanho="pequeno" className="pointer-events-auto" onClick={aoTerminar}>
            Pular conversa <span aria-hidden>»</span>
          </Botao>
        )}
      </div>

      <div className="pointer-events-none relative mt-auto bg-linear-to-t from-black from-60% to-transparent px-4 pt-14 pb-[3vh] sm:px-8">
        <section
          aria-label="Fala"
          className="mx-auto max-w-4xl rounded-2xl border border-borda-quente bg-[#14110d]/95 px-5 py-4 sm:px-7"
        >
          <p className="flex items-baseline justify-between gap-4">
            <span
              className={classes(
                'font-serif text-lg font-bold',
                falando === 'CLIENTE' ? 'text-destaque' : 'text-[#a9cbf0]',
              )}
            >
              {falando === 'CLIENTE' ? caso.personagens.reu.nome : 'Você'}
            </span>
            <Andamento total={conversa.cena.length} atual={estado.fala} />
          </p>
          {fala.pergunta && <p className="mt-1 text-sm text-suave">Você perguntou: “{fala.pergunta}”</p>}
          {/* O leitor de tela recebe a fala inteira, uma vez. Na tela, ela surge aos poucos. */}
          <p aria-live="polite" className="sr-only">
            {fala.texto}
          </p>
          <p
            aria-hidden="true"
            className="mt-1.5 font-serif text-xl leading-relaxed text-pretty sm:min-h-[2lh] sm:text-2xl sm:leading-relaxed baixa:sm:text-[1.375rem]"
          >
            {fala.texto.slice(0, letras)}
            {/* O resto já ocupa o lugar dele: a caixa não cresce enquanto o texto aparece. */}
            <span className="opacity-0">{fala.texto.slice(letras)}</span>
          </p>

          <div ref={fim} tabIndex={-1} className="pointer-events-auto mt-3 outline-none">
            {continua ? (
              <div className="flex justify-end">
                <Botao estilo="contorno" autoFocus onClick={aoClicar}>
                  {pronto ? 'Continuar' : 'Mostrar tudo'} <span aria-hidden>→</span>
                </Botao>
              </div>
            ) : (
              <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 motion-safe:animate-surgir">
                {perguntas.length > 0 && (
                  <fieldset className="min-w-0 flex-1 basis-80">
                    <legend className="text-sm text-suave">Quer perguntar mais alguma coisa?</legend>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {perguntas.map((p) => (
                        <Botao
                          key={p.indice}
                          tamanho="pequeno"
                          estilo={p.feita ? 'neutro' : 'contorno'}
                          className="py-1.5 text-left whitespace-normal"
                          onClick={() => setEstado(perguntar(conversa, estado, p.indice))}
                        >
                          {p.feita && (
                            <>
                              <span aria-hidden className="text-positivo">
                                ✓
                              </span>
                              <span className="sr-only">Já perguntado:</span>
                            </>
                          )}
                          {p.texto}
                        </Botao>
                      ))}
                    </div>
                  </fieldset>
                )}
                <Botao estilo="primario" className="ml-auto" onClick={aoTerminar}>
                  Ler os autos <span aria-hidden>→</span>
                </Botao>
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

/** Um traço por fala da parte linear. */
function Andamento({ total, atual }: { total: number; atual: number }) {
  return (
    <span aria-hidden className="flex gap-1.5">
      {Array.from({ length: total }, (_, i) => i).map((i) => (
        <span
          key={i}
          className={classes('h-1 w-5 rounded-full', i <= atual ? 'bg-destaque' : 'bg-[#3a3024]')}
        />
      ))}
    </span>
  );
}
