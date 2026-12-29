import type { CasoResumo, Emocao, Nivel } from '@pela-ordem/contracts';
import { NIVEIS, RITO_PROTOTIPO } from '@pela-ordem/engine';
import type { ReactNode } from 'react';
import { Cabecalho } from '../../Cabecalho.tsx';
import { NOME_DO_NIVEL } from '../../lib/formato.ts';
import { Botao, classes, Recusa } from '../../lib/ui.tsx';
import { MAXIMO_DE_PERGUNTAS } from '../../sessao/acoes.ts';
import { useLoja } from '../../sessao/usar-loja.ts';
import { Ilustracao } from '../plenario/Figura.tsx';
import { Cartaz } from './Cartaz.tsx';

/** O jeito dos personagens em cada nível. O resto do cartão sai de NIVEIS. */
const PERSONAGENS: Record<Nivel, { acusacao: string; humor: Emocao; testemunha: string; cor: string }> = {
  FACIL: { acusacao: 'passiva', humor: 'neutro', testemunha: 'colaborativa', cor: 'bg-positivo' },
  MEDIO: { acusacao: 'firme', humor: 'confiante', testemunha: 'evasiva', cor: 'bg-destaque' },
  DIFICIL: {
    acusacao: 'agressiva',
    humor: 'irritado',
    testemunha: 'mente até ver a prova',
    cor: 'bg-alerta',
  },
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
  className,
  children,
}: {
  grupo: string;
  marcada: boolean;
  aoEscolher: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label
      className={classes(
        'block rounded-2xl border-2 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-destaque',
        marcada ? 'border-destaque bg-plenario' : 'border-borda bg-painel hover:border-[#454d5b]',
        className,
      )}
    >
      <input type="radio" name={grupo} checked={marcada} onChange={aoEscolher} className="sr-only" />
      {children}
    </label>
  );
}

/** O promotor muda de rosto com a dificuldade: dá para sentir o nível antes de ler. */
function CartaoDoNivel({ caso, nivel }: { caso: CasoResumo; nivel: Nivel }) {
  const { acusacao, humor, testemunha, cor } = PERSONAGENS[nivel];
  return (
    <span className="flex gap-4">
      <Ilustracao
        casoId={caso.id}
        papel={{ promotor: caso.personagens.promotor.id }}
        emocao={humor}
        className="aspect-square h-28 self-end max-sm:-ml-3 lg:h-40 lg:baixa:h-30"
      />
      <span className="min-w-0 flex-1 py-3">
        <span className="flex items-center gap-2.5 font-serif text-xl font-bold">
          <span aria-hidden className={classes('size-3 rounded-full', cor)} />
          {NOME_DO_NIVEL[nivel]}
        </span>
        <span className="mt-0.5 block text-[0.9375rem]">
          Acusação <strong className="font-semibold">{acusacao}</strong>, testemunha{' '}
          <strong className="font-semibold">{testemunha}</strong>
        </span>
        <span className="mt-2 grid gap-x-4 gap-y-0.5 text-[0.8125rem] leading-5 xl:grid-cols-2">
          {descricaoDoNivel(nivel).map(([nome, valor]) => (
            <span key={nome} className="last:xl:col-span-2">
              <span className="text-suave">{nome}:</span> {valor}
            </span>
          ))}
        </span>
      </span>
    </span>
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
          <Cartaz caso={caso} humorDoPromotor={PERSONAGENS[nivel].humor} />
        </div>
        <fieldset className="mt-5 baixa:mt-3">
          <legend className="text-xs font-semibold tracking-wider text-suave uppercase">
            Escolha a dificuldade
          </legend>
          <div className="mt-2 grid gap-4 md:grid-cols-2">
            {caso.niveis.map((n) => (
              <Opcao
                key={n}
                grupo="nivel"
                marcada={n === nivel}
                aoEscolher={() => escolherNivel(n)}
                className="overflow-hidden px-4"
              >
                <CartaoDoNivel caso={caso} nivel={n} />
              </Opcao>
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
