import { Cabecalho } from '../../Cabecalho.tsx';
import { som } from '../../lib/som.ts';
import { Botao, Recusa } from '../../lib/ui.tsx';
import { useLoja } from '../../sessao/usar-loja.ts';
import { Catalogo } from './Catalogo.tsx';

export function TelaDeEscolha() {
  const { casos, carregando, falha, escolherCaso, iniciar } = useLoja((s) => s);
  return (
    <>
      <Cabecalho />
      <main className="mx-auto w-full max-w-[1440px] px-6 pt-8 pb-8 baixa:pt-4 baixa:pb-4">
        <h1 className="text-4xl baixa:text-3xl">Escolha o seu plenário</h1>
        <p className="mt-1.5 text-base text-suave">
          Você assume a defesa. A acusação, a testemunha, o juiz e os jurados são IA, seguindo o rito do
          Tribunal do Júri.
        </p>

        {falha && (
          <div className="mt-6 flex flex-wrap items-center gap-4">
            <Recusa>{falha}</Recusa>
            {!casos && (
              <Botao tamanho="pequeno" onClick={() => void iniciar()} disabled={carregando}>
                Tentar de novo
              </Botao>
            )}
          </div>
        )}
        {!casos && !falha && <p className="mt-8 text-suave">Carregando os casos…</p>}

        {casos && (
          <section aria-labelledby="casos" className="mt-8 baixa:mt-4">
            <h2
              id="casos"
              className="mb-3 font-sans text-xs font-semibold tracking-wider text-suave uppercase"
            >
              Casos
            </h2>
            <Catalogo
              casos={casos}
              aoEscolher={(casoId) => {
                // Dentro do clique: é só nele que o navegador libera o som.
                som.ligar();
                void escolherCaso(casoId);
              }}
            />
          </section>
        )}
      </main>
    </>
  );
}
