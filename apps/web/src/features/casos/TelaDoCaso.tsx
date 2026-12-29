import type { CasoResumo, Emocao, Nivel } from '@pela-ordem/contracts';
import { NIVEIS, RITO_PROTOTIPO } from '@pela-ordem/engine';
import { Cabecalho } from '../../Cabecalho.tsx';
import { NOME_DO_NIVEL } from '../../lib/formato.ts';
import { Botao, classes, Etiqueta, Recusa } from '../../lib/ui.tsx';
import { MAXIMO_DE_PERGUNTAS } from '../../sessao/acoes.ts';
import { useLoja } from '../../sessao/usar-loja.ts';
import { Cartaz } from './Cartaz.tsx';

/** O que o aluno sente em cada nível, em palavras. O resto do cartão sai de NIVEIS. */
const JEITO: Record<Nivel, { acusacao: string; fala: string; humor: Emocao; testemunha: string }> = {
  FACIL: { acusacao: 'passiva', fala: 'devagar', humor: 'neutro', testemunha: 'colaborativa' },
  MEDIO: { acusacao: 'firme', fala: 'em ritmo normal', humor: 'confiante', testemunha: 'evasiva' },
  DIFICIL: { acusacao: 'agressiva', fala: 'rápido', humor: 'irritado', testemunha: 'mente até ver a prova' },
};
const DICAS = { SEMPRE: 'sempre visíveis', QUANDO_PEDIR: 'quando você pedir', NENHUMA: 'nenhuma' };
const AUTOS = {
  POUCOS_MARCADOS: 'importantes marcados',
  TODOS: 'sem marca',
  COM_ENCHIMENTO: 'alguns irrelevantes',
};

function descricaoDoNivel(nivel: Nivel, documentos: number): [string, string][] {
  const n = NIVEIS[nivel];
  return [
    ['A acusação fala', JEITO[nivel].fala],
    ['Dicas', DICAS[n.dicas]],
    ['Linhas suspeitas na ata', n.destacarLinhasPlantadas ? 'em destaque' : 'sem destaque'],
    ['Tempo para explicar um pedido', `${n.segundosParaFundamentar} segundos`],
    ['Autos', `${documentos} documentos, ${AUTOS[n.autos]}`],
  ];
}

const minutos = (fase: string) => RITO_PROTOTIPO.fases.find((f) => f.id === fase)?.minutos;

/** Todo nível tem as mesmas linhas, na mesma ordem: dá para comparar um cartão com o outro. */
export function CartaoDoNivel({
  nivel,
  documentos,
  marcado,
  aoEscolher,
}: CasoResumo['niveis'][number] & { marcado: boolean; aoEscolher: () => void }) {
  const { acusacao, testemunha } = JEITO[nivel];
  return (
    <label
      className={classes(
        'block cursor-pointer rounded-2xl border-2 px-5 py-4 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-destaque max-sm:px-4 baixa:py-3',
        marcado ? 'border-destaque bg-plenario' : 'border-borda bg-painel hover:border-[#454d5b]',
      )}
    >
      <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <input
          type="radio"
          name="nivel"
          checked={marcado}
          onChange={aoEscolher}
          className="size-4.5 shrink-0 cursor-pointer appearance-none rounded-full border-2 border-suave outline-none checked:border-[5px] checked:border-destaque"
        />
        <span className="font-serif text-xl font-bold">{NOME_DO_NIVEL[nivel]}</span>
        {nivel === 'FACIL' && (
          <Etiqueta tom="verde" className="ml-auto">
            Bom para a primeira partida
          </Etiqueta>
        )}
      </span>
      <span className="mt-1 block text-[0.9375rem]">
        Acusação <strong className="font-semibold">{acusacao}</strong>, testemunha{' '}
        <strong className="font-semibold">{testemunha}</strong>
      </span>
      <span className="mt-3 block border-t border-borda pt-2 text-sm leading-6 baixa:mt-2 baixa:pt-1.5">
        {descricaoDoNivel(nivel, documentos).map(([nome, valor]) => (
          <span key={nome} className="grid grid-cols-[minmax(0,5fr)_minmax(0,6fr)] gap-x-4">
            <span className="text-suave">{nome}</span> <span>{valor}</span>
          </span>
        ))}
      </span>
    </label>
  );
}

/** O caso escolhido no catálogo: o cartaz e a dificuldade. */
export function TelaDoCaso({ caso }: { caso: CasoResumo }) {
  const { nivel, carregando, falha, escolherNivel, conversarComCliente, voltarParaEscolha } = useLoja(
    (s) => s,
  );
  return (
    <div className="flex min-h-dvh flex-col">
      <Cabecalho />
      <main className="mx-auto w-full max-w-[1184px] flex-1 px-6 pt-5 pb-5 baixa:pt-3 baixa:pb-3">
        <h1 className="sr-only">Prepare a partida</h1>
        <Botao tamanho="pequeno" onClick={voltarParaEscolha}>
          <span aria-hidden>←</span> Casos
        </Botao>
        <div className="mt-3">
          <Cartaz caso={caso} humorDoPromotor={JEITO[nivel].humor} />
        </div>
        <fieldset className="mt-5 baixa:mt-3">
          <legend className="text-xs font-semibold tracking-wider text-suave uppercase">
            Escolha a dificuldade
          </legend>
          <div className="mt-2 grid gap-4 md:grid-cols-2">
            {caso.niveis.map((n) => (
              <CartaoDoNivel
                key={n.nivel}
                {...n}
                marcado={n.nivel === nivel}
                aoEscolher={() => escolherNivel(n.nivel)}
              />
            ))}
          </div>
        </fieldset>
      </main>

      <footer className="sticky bottom-0 z-30 border-t border-borda bg-topo">
        <div className="mx-auto flex w-full max-w-[1184px] flex-wrap items-center justify-between gap-x-6 gap-y-3 px-6 py-3">
          <div className="min-w-0">
            <p>
              <span className="block text-sm text-suave max-sm:hidden">Seu papel</span>
              <span className="font-medium max-sm:text-sm">
                Defesa do réu · até {MAXIMO_DE_PERGUNTAS} perguntas à testemunha, acusação com{' '}
                {minutos('ACUSACAO')} min e defesa com {minutos('DEFESA')} min
              </span>
            </p>
            {falha && <Recusa>{falha}</Recusa>}
          </div>
          <Botao
            estilo="primario"
            className="max-sm:w-full"
            onClick={() => void conversarComCliente()}
            disabled={carregando}
          >
            Conversar com o cliente <span aria-hidden>→</span>
          </Botao>
        </div>
      </footer>
    </div>
  );
}
