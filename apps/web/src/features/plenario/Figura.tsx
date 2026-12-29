import type { Emocao } from '@pela-ordem/contracts';
import { useState } from 'react';
import { enderecoDaImagem, expressoesDe, type Papel } from '../../lib/personagens.ts';
import { classes, Etiqueta, type Tom } from '../../lib/ui.tsx';

type Cores = { pele: string; roupa: string };

const CORES = {
  juiz: { pele: '#c9a27c', roupa: '#0e1013' },
  promotor: { pele: '#bb8d66', roupa: 'var(--color-promotor)' },
  testemunha: { pele: '#d9b596', roupa: '#5a5170' },
  reu: { pele: '#d3a780', roupa: '#4a5363' },
  vitima: { pele: '#c9a27c', roupa: '#6b4340' },
  defesa: { pele: '#c08a64', roupa: 'var(--color-defesa)' },
} satisfies Record<string, Cores>;
const CORES_DOS_JURADOS: Record<string, Cores> = {
  J1: { pele: '#c9a27c', roupa: '#43516a' },
  J2: { pele: '#8a5a3c', roupa: '#643f56' },
  J3: { pele: '#e0b894', roupa: '#37604a' },
  J4: { pele: '#6b4a35', roupa: '#57553f' },
  J5: { pele: '#d3a780', roupa: '#33456f' },
  J6: { pele: '#a87a55', roupa: '#694a35' },
  J7: { pele: '#f0cdb0', roupa: '#454953' },
};

function coresDe(papel: Papel): Cores {
  if (typeof papel === 'string') return CORES[papel];
  if ('promotor' in papel) return CORES.promotor;
  if ('juiz' in papel) return CORES.juiz;
  return ('jurado' in papel && CORES_DOS_JURADOS[papel.jurado]) || CORES.testemunha;
}

/** Cabeça e ombros, para quem ficou sem ilustração. */
function Silhueta({ papel }: { papel: Papel }) {
  const { pele, roupa } = coresDe(papel);
  return (
    <svg
      viewBox="0 0 80 88"
      preserveAspectRatio="xMidYMax"
      aria-hidden="true"
      className="absolute inset-0 size-full"
    >
      <circle cx="40" cy="22" r="19" fill={pele} />
      <path d="M4 88c0-24 16-38 36-38s36 14 36 38z" fill={roupa} />
      {typeof papel === 'object' && 'juiz' in papel && <path d="M32 50h16l-8 13z" fill="#ece7dd" />}
    </svg>
  );
}

type Carga = Partial<Record<Emocao, 'PRONTA' | 'FALHOU'>>;

/** A imagem da emoção, se ela já chegou. Senão, o neutro. `null` = nem o neutro carregou: silhueta. */
export function imagemAVista(emocao: Emocao, carga: Carga): Emocao | null {
  if (carga[emocao] === 'PRONTA') return emocao;
  return carga.neutro === 'FALHOU' ? null : 'neutro';
}

type DadosDaIlustracao = {
  /** `null` = o caso ainda não chegou, como logo depois de um F5. */
  casoId: string | null;
  papel: Papel;
  emocao?: Emocao;
  /** Dá a altura e a proporção. Trocar a expressão nunca muda o tamanho. */
  className?: string;
};

/** O desenho de um personagem. Decorativo: nome, papel e emoção estão sempre escritos ao lado. */
export function Ilustracao({ casoId, papel, emocao = 'neutro', className }: DadosDaIlustracao) {
  return (
    <div className={classes('relative isolate shrink-0', className)}>
      {casoId === null ? (
        <Silhueta papel={papel} />
      ) : (
        // Outra pessoa no mesmo lugar começa do zero.
        <Expressoes key={enderecoDaImagem(casoId, papel)} casoId={casoId} papel={papel} emocao={emocao} />
      )}
    </div>
  );
}

/**
 * As expressões ficam empilhadas, todas carregadas, e só uma aparece. A nova surge por cima, e a anterior só
 * sai quando a nova cobriu tudo: se as duas ficassem transparentes ao mesmo tempo, a figura piscaria.
 */
function Expressoes({ casoId, papel, emocao }: { casoId: string; papel: Papel; emocao: Emocao }) {
  const [carga, setCarga] = useState<Carga>({});
  const aVista = imagemAVista(emocao, carga);
  const marcar = (e: Emocao, como: 'PRONTA' | 'FALHOU') => setCarga((antes) => ({ ...antes, [e]: como }));
  return (
    <>
      {aVista === null && <Silhueta papel={papel} />}
      {expressoesDe(papel).map((e) => (
        <img
          key={e}
          src={enderecoDaImagem(casoId, papel, e)}
          alt=""
          draggable={false}
          onLoad={() => marcar(e, 'PRONTA')}
          onError={() => marcar(e, 'FALHOU')}
          className={classes(
            'absolute inset-0 size-full object-contain object-bottom motion-safe:transition-opacity',
            e === aVista
              ? 'z-10 motion-safe:duration-150'
              : 'opacity-0 motion-safe:delay-150 motion-safe:duration-0',
          )}
        />
      ))}
    </>
  );
}

/** Tampa da bancada: passa por cima do corte reto das ilustrações, para ninguém parecer flutuar. */
export const BANCADA = 'relative -mt-1 border-t-4 bg-[#2a221a]';

/** Quem tem a palavra fica com brilho total. Vale só para o desenho: nome e etiqueta não escurecem. */
export const luz = (falando: boolean) =>
  classes('motion-safe:transition-[filter] motion-safe:duration-200', !falando && 'brightness-[.78]');

export type EtiquetaDaFigura = { texto: string; tom: Tom };

/** Quantos documentos citam o personagem, e o clique que os mostra. */
export type ConsultaDaFigura = { documentos: number; aoConsultar: () => void };

/** Cobre a figura inteira. Vem por último em quem o contém, que precisa ser `relative` e `group`. */
export function BotaoDaFigura({
  nome,
  consulta: { documentos, aoConsultar },
  repetido = false,
}: {
  nome: string | undefined;
  consulta: ConsultaDaFigura;
  /** Segundo alvo da mesma pessoa, só para o mouse: teclado e leitor de tela já têm o primeiro. */
  repetido?: boolean;
}) {
  const oQueFaz = `Ver ${documentos === 1 ? 'o documento' : `os ${documentos} documentos`} com ${nome ?? 'esta pessoa'}`;
  return (
    <button
      type="button"
      {...(repetido && { tabIndex: -1, 'aria-hidden': true })}
      aria-label={oQueFaz}
      title={oQueFaz}
      onClick={aoConsultar}
      className="absolute inset-0 z-20 rounded-xl hover:bg-white/5"
    />
  );
}

export function NomeEPapel({
  nome,
  papel,
  documentos,
  className,
}: {
  /** Sem nome enquanto o caso não chega. */
  nome: string | undefined;
  papel: string;
  documentos?: number | undefined;
  className?: string;
}) {
  return (
    <p className={className}>
      <span className="block text-sm leading-tight font-semibold">{nome}</span>
      <span className="block text-xs leading-tight text-suave">
        {papel}
        {/* Em tela estreita não cabe. O clique na figura continua valendo. */}
        {documentos !== undefined && (
          <span aria-hidden className="max-xl:hidden">
            {' · '}
            <span className="text-destaque group-hover:underline">
              {documentos === 1 ? '1 doc' : `${documentos} docs`}
            </span>
          </span>
        )}
      </span>
    </p>
  );
}

/** Altura reservada: a cena não pula quando a etiqueta aparece. */
export function LugarDaEtiqueta({ etiqueta }: { etiqueta: EtiquetaDaFigura | undefined }) {
  return (
    <p className="flex h-5 items-center justify-center">
      {etiqueta && <Etiqueta tom={etiqueta.tom}>{etiqueta.texto}</Etiqueta>}
    </p>
  );
}

/** Personagem atrás da sua bancada, com nome, papel e etiqueta. Quem fala ganha o anel de destaque. */
export function Figura({
  casoId,
  papel,
  emocao,
  nome,
  descricao,
  falando,
  etiqueta,
  consulta,
  anel = 'border-destaque',
  chegando = false,
}: {
  casoId: string | null;
  papel: Papel;
  emocao?: Emocao;
  nome: string | undefined;
  /** O papel por extenso: "Promotor". */
  descricao: string;
  falando: boolean;
  etiqueta?: EtiquetaDaFigura | undefined;
  /** Sem ela, a figura não é clicável. */
  consulta?: ConsultaDaFigura | undefined;
  /** A cor do anel de quem fala. */
  anel?: string;
  /** Entra em cena quando aparece. */
  chegando?: boolean;
}) {
  return (
    <div
      className={classes(
        'group relative flex shrink-0 flex-col items-center rounded-2xl border-[3px] text-center xl:min-w-37',
        falando ? anel : 'border-transparent',
        chegando && 'motion-safe:animate-erguer',
      )}
    >
      <Ilustracao
        casoId={casoId}
        papel={papel}
        emocao={emocao}
        className={classes('aspect-square h-(--altura-pessoa)', luz(falando))}
      />
      <div
        className={classes(
          BANCADA,
          'w-0 min-w-full rounded-b-xl border-[#4a3a27] px-1 py-1 xl:w-auto xl:px-2.5 xl:whitespace-nowrap',
        )}
      >
        {/* Em tela estreita o nome quebra na largura do desenho. Todos reservam duas linhas, para alinhar. */}
        <NomeEPapel
          nome={nome}
          papel={descricao}
          documentos={consulta?.documentos}
          className="max-xl:min-h-[3.125rem]"
        />
        <LugarDaEtiqueta etiqueta={etiqueta} />
      </div>
      {consulta && <BotaoDaFigura nome={nome} consulta={consulta} />}
    </div>
  );
}
