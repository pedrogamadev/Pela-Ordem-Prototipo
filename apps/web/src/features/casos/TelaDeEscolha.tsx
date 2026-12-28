import type { Nivel } from '@pela-ordem/contracts';
import { NIVEIS, RITO_PROTOTIPO } from '@pela-ordem/engine';
import type { ReactNode } from 'react';
import { Cabecalho } from '../../Cabecalho.tsx';
import { NOME_DO_NIVEL, numeroDoCaso } from '../../lib/formato.ts';
import { Botao, classes, Recusa } from '../../lib/ui.tsx';
import { MAXIMO_DE_PERGUNTAS } from '../../sessao/acoes.ts';
import { useLoja } from '../../sessao/usar-loja.ts';

/** O jeito dos personagens em cada nível. O resto do cartão sai de NIVEIS. */
const PERSONAGENS: Record<Nivel, { promotor: string; testemunha: string; cor: string }> = {
  FACIL: { promotor: 'passivo', testemunha: 'colaborativa', cor: 'bg-positivo' },
  MEDIO: { promotor: 'firme', testemunha: 'evasiva', cor: 'bg-destaque' },
  DIFICIL: { promotor: 'agressivo', testemunha: 'mente até ver a prova', cor: 'bg-alerta' },
};
const DICAS = { SEMPRE: 'sempre visíveis', QUANDO_PEDIR: 'quando você pedir', NENHUMA: 'nenhuma' };
const AUTOS = {
  POUCOS_MARCADOS: 'poucos documentos, com os importantes marcados',
  TODOS: 'todos os documentos, sem marca',
  COM_ENCHIMENTO: 'todos, com documentos irrelevantes no meio',
};

function descricaoDoNivel(nivel: Nivel): [string, string][] {
  const n = NIVEIS[nivel];
  return [
    ['Promotor', PERSONAGENS[nivel].promotor],
    ['Testemunha', PERSONAGENS[nivel].testemunha],
    ['Ritmo da acusação', `${n.palavrasPorMinuto} palavras por minuto`],
    ['Linhas suspeitas na ata', n.destacarLinhasPlantadas ? 'em destaque' : 'sem destaque'],
    ['Dicas', DICAS[n.dicas]],
    ['Tempo para explicar um pedido', `${n.segundosParaFundamentar} segundos`],
    ['Autos', AUTOS[n.autos]],
  ];
}

const minutos = (fase: string) => RITO_PROTOTIPO.fases.find((f) => f.id === fase)?.minutos;

function Opcao({
  grupo,
  marcada,
  aoEscolher,
  children,
}: {
  grupo: string;
  marcada: boolean;
  aoEscolher: () => void;
  children: ReactNode;
}) {
  return (
    <label
      className={classes(
        'block rounded-2xl border-2 px-5 py-4 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-destaque',
        marcada ? 'border-destaque bg-plenario' : 'border-borda bg-painel hover:border-[#454d5b]',
      )}
    >
      <input type="radio" name={grupo} checked={marcada} onChange={aoEscolher} className="sr-only" />
      {children}
    </label>
  );
}

export function TelaDeEscolha() {
  const { casos, casoId, nivel, carregando, falha, escolherCaso, escolherNivel, lerAutos, iniciar } = useLoja(
    (s) => s,
  );
  const caso = casos?.find((c) => c.id === casoId);
  return (
    <>
      <Cabecalho />
      <main className="mx-auto max-w-[1136px] px-6 pt-5 pb-3">
        <h1 className="text-4xl">Escolha o seu plenário</h1>
        <p className="mt-2 max-w-2xl text-base text-suave">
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
          <fieldset className="mt-5">
            <legend className="text-xs font-semibold tracking-wider text-suave uppercase">1 · Caso</legend>
            <div className="mt-3 grid gap-4">
              {casos.map((c) => (
                <Opcao
                  key={c.id}
                  grupo="caso"
                  marcada={c.id === casoId}
                  aoEscolher={() => escolherCaso(c.id)}
                >
                  <span className="flex justify-between gap-4 text-xs">
                    <span className="font-semibold tracking-wide text-destaque uppercase">
                      {numeroDoCaso(c.id)}
                    </span>
                    <span className="text-suave">cerca de {c.duracaoMin} min</span>
                  </span>
                  <span className="mt-2 block font-serif text-2xl font-bold">{c.titulo}</span>
                  <span className="mt-2 block text-[#d6d0c4]">{c.resumo}</span>
                  <span className="mt-3 inline-block rounded-full bg-[#3a2c17] px-2.5 py-0.5 text-xs text-[#f0bd7c]">
                    {c.crime}
                  </span>
                </Opcao>
              ))}
            </div>
          </fieldset>
        )}

        {caso && (
          <fieldset className="mt-5">
            <legend className="text-xs font-semibold tracking-wider text-suave uppercase">
              2 · Dificuldade
            </legend>
            <div className="mt-3 grid gap-4 md:grid-cols-2">
              {caso.niveis.map((n) => (
                <Opcao key={n} grupo="nivel" marcada={n === nivel} aoEscolher={() => escolherNivel(n)}>
                  <span className="flex items-center gap-2.5 font-serif text-xl font-bold">
                    <span aria-hidden className={classes('size-3 rounded-full', PERSONAGENS[n].cor)} />
                    {NOME_DO_NIVEL[n]}
                  </span>
                  <span className="mt-2 block text-sm text-[#d6d0c4]">
                    {descricaoDoNivel(n).map(([nome, valor]) => (
                      <span key={nome} className="block leading-6">
                        <span className="text-suave">{nome}:</span> {valor}
                      </span>
                    ))}
                  </span>
                </Opcao>
              ))}
            </div>
          </fieldset>
        )}

        {caso && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-borda bg-painel px-5 py-4">
            <p>
              <span className="block text-sm text-suave">Seu papel</span>
              <span className="font-medium">
                Defesa do réu · até {MAXIMO_DE_PERGUNTAS} perguntas à testemunha, acusação com{' '}
                {minutos('ACUSACAO')} min e defesa com {minutos('DEFESA')} min
              </span>
            </p>
            <Botao estilo="primario" onClick={() => void lerAutos()} disabled={carregando}>
              Ler os autos <span aria-hidden>→</span>
            </Botao>
          </div>
        )}
      </main>
    </>
  );
}
