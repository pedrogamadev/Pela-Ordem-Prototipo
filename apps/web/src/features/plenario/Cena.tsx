import type { Autor, CasoDoAluno, Emocao } from '@pela-ordem/contracts';
import type { ReactNode } from 'react';
import { classes, Etiqueta } from '../../lib/ui.tsx';
import type { Acoes, Instrumento } from '../../sessao/acoes.ts';
import { cargoDoPromotor, type LinhaDaAta } from '../../sessao/ata.ts';
import type { Cena as DadosDaCena } from '../../sessao/cena.ts';
import type { Figura as Personagem } from '../../sessao/consulta.ts';
import { type Expressao, expressoes } from '../../sessao/expressoes.ts';
import { BotoesDeContestacao } from './Contestar.tsx';
import {
  BANCADA,
  BotaoDaFigura,
  type ConsultaDaFigura,
  type EtiquetaDaFigura,
  Figura,
  Ilustracao,
  LugarDaEtiqueta,
  luz,
  NomeEPapel,
} from './Figura.tsx';

/** Substantivos: "irritação" serve para o promotor e para a promotora, e cabe na largura da figura. */
const ETIQUETA_DA_EMOCAO: Record<Emocao, EtiquetaDaFigura> = {
  neutro: { texto: 'calma', tom: 'neutro' },
  nervoso: { texto: 'tensão', tom: 'amarelo' },
  irritado: { texto: 'irritação', tom: 'vermelho' },
  confiante: { texto: 'confiança', tom: 'quente' },
};

const JURADOS = ['J1', 'J2', 'J3', 'J4', 'J5', 'J6', 'J7'];

function etiquetaDe({ emocao, aVista }: Expressao, falando: boolean): EtiquetaDaFigura | undefined {
  if (!aVista) return falando ? { texto: 'com a palavra', tom: 'neutro' } : undefined;
  const { texto, tom } = ETIQUETA_DA_EMOCAO[emocao];
  return { texto: falando ? `${texto} · falando` : texto, tom };
}

export function Cena({
  cena,
  caso,
  acoes,
  pausada,
  travado,
  aoContestar,
  consultas = {},
}: {
  cena: DadosDaCena;
  /** `null` até o caso chegar, como logo depois de um F5. */
  caso: Pick<CasoDoAluno, 'id' | 'personagens'> | null;
  acoes: Acoes;
  pausada: boolean;
  travado: boolean;
  aoContestar: (seq: number, instrumento: Instrumento) => void;
  /** Quem aparece nos autos do nível é clicável, e leva aos documentos. */
  consultas?: Partial<Record<Personagem, ConsultaDaFigura>>;
}) {
  const { falando, balao } = cena;
  const casoId = caso?.id ?? null;
  const pessoas = caso?.personagens;
  const rosto = expressoes(cena, pausada);
  const doPapel = (autor: Autor) => ({
    casoId,
    emocao: rosto[autor].emocao,
    falando: falando === autor,
    etiqueta: etiquetaDe(rosto[autor], falando === autor),
  });
  const juiz = doPapel('JUIZ');
  return (
    <section
      aria-label="Plenário"
      className="flex h-full min-h-0 flex-col justify-between gap-2 overflow-y-auto rounded-2xl border border-borda-quente bg-plenario px-3 py-2 lg:baixa:gap-1 lg:baixa:py-1"
    >
      {/* O juiz fica no meio, com o nome de um lado e a fala do outro: ela entra e sai sem mover ninguém. */}
      <div className="flex flex-col items-center gap-x-4 gap-y-2 md:grid md:grid-cols-[1fr_auto_1fr] md:items-start">
        <div className="text-center max-md:order-1 md:flex md:h-(--altura-juiz) md:flex-col md:items-end md:justify-center md:text-right">
          <div className="group relative">
            <NomeEPapel
              nome={pessoas?.juiz.nome}
              papel="Presidente do júri"
              documentos={consultas.JUIZ?.documentos}
            />
            {consultas.JUIZ && <BotaoDaFigura nome={pessoas?.juiz.nome} consulta={consultas.JUIZ} repetido />}
          </div>
          <LugarDaEtiqueta etiqueta={juiz.etiqueta} />
        </div>
        <div
          className={classes(
            'relative rounded-2xl border-[3px]',
            juiz.falando ? 'border-destaque' : 'border-transparent',
          )}
        >
          <Ilustracao
            casoId={casoId}
            papel={{ juiz: pessoas?.juiz.id ?? '' }}
            emocao={juiz.emocao}
            className={classes('mx-6 aspect-square h-(--altura-juiz)', luz(juiz.falando))}
          />
          <div className={classes(BANCADA, 'h-3 rounded-b-xl border-[#4a3a27] baixa:h-2')} />
          {consultas.JUIZ && <BotaoDaFigura nome={pessoas?.juiz.nome} consulta={consultas.JUIZ} />}
        </div>
        <FalaDoJuiz linha={cena.juiz} encurtar={pausada} />
      </div>

      <div className="flex items-end gap-3 max-sm:flex-wrap max-sm:justify-center">
        <Figura
          {...doPapel('PROMOTOR')}
          papel={{ promotor: pessoas?.promotor.id ?? '' }}
          nome={pessoas?.promotor.nome}
          descricao={cargoDoPromotor(pessoas)}
          consulta={consultas.PROMOTOR}
        />
        <div className="flex min-w-0 flex-1 flex-col justify-center self-stretch max-sm:order-last max-sm:basis-full">
          <BalaoDoMeio
            cena={cena}
            pausada={pausada}
            rodape={
              balao?.autor === 'PROMOTOR' && (
                <BotoesDeContestacao
                  instrumentos={acoes.contestar[balao.seq] ?? []}
                  texto={balao.texto}
                  travado={travado}
                  aoContestar={(i) => aoContestar(balao.seq, i)}
                />
              )
            }
          />
        </div>
        {cena.convidado === 'TESTEMUNHA' ? (
          // A chave faz quem chega entrar em cena, em vez de trocar de rosto no lugar do outro.
          <Figura
            key="TESTEMUNHA"
            chegando
            {...doPapel('TESTEMUNHA')}
            papel={{ testemunha: pessoas?.testemunha.id ?? '' }}
            nome={pessoas?.testemunha.nome}
            descricao="Testemunha"
            consulta={consultas.TESTEMUNHA}
          />
        ) : (
          <Figura
            key="REU"
            chegando
            {...doPapel('REU')}
            papel="reu"
            nome={pessoas?.reu.nome}
            descricao="Réu"
            consulta={consultas.REU}
          />
        )}
        <Figura
          {...doPapel('DEFESA')}
          papel="defesa"
          nome="Você"
          descricao="Defesa"
          etiqueta={falando === 'DEFESA' ? { texto: 'sua vez', tom: 'azul' } : undefined}
          anel="border-[#5b93e6]"
        />
      </div>

      <Jurados casoId={casoId} />
    </section>
  );
}

/** A ponta indica o juiz, à esquerda. */
const FALA_DO_JUIZ =
  'max-w-xl rounded-xl bg-balao px-4 py-2 text-tinta max-md:order-2 md:self-center md:justify-self-start md:rounded-bl-sm motion-safe:animate-surgir';

function FalaDoJuiz({
  linha,
  encurtar,
}: {
  linha: LinhaDaAta | null;
  /** Na contestação seguinte, a decisão anterior cede espaço. O texto inteiro está na ata. */
  encurtar: boolean;
}) {
  if (!linha) return null;
  if (!linha.decisao)
    return (
      <p key={linha.seq} className={classes(FALA_DO_JUIZ, 'font-serif leading-snug')}>
        {linha.texto}
      </p>
    );
  const deferida = linha.decisao === 'DEFERIDA';
  return (
    <div
      key={linha.seq}
      role="status"
      className={classes(FALA_DO_JUIZ, 'border-2', deferida ? 'border-positivo' : 'border-alerta')}
    >
      <p
        className={classes(
          'text-sm font-bold tracking-wide uppercase',
          deferida ? 'text-[#13604a]' : 'text-[#9b2c18]',
        )}
      >
        <span aria-hidden>{deferida ? '✓' : '✗'}</span> {deferida ? 'Pedido deferido' : 'Pedido indeferido'}
      </p>
      <p className={classes('font-serif leading-snug', encurtar && 'line-clamp-3')}>{linha.texto}</p>
    </div>
  );
}

/** A fala atual. A ponta do balão indica o lado de quem fala. */
function BalaoDoMeio({
  cena: { balao, falando, pergunta },
  pausada,
  rodape,
}: {
  cena: DadosDaCena;
  pausada: boolean;
  rodape: ReactNode;
}) {
  const espera =
    falando === 'TESTEMUNHA'
      ? 'A testemunha está pensando na resposta'
      : falando === 'PROMOTOR'
        ? 'A acusação vai começar'
        : null;
  return (
    <>
      {pergunta && (
        <p className="mb-2 line-clamp-2 self-end text-right text-sm text-suave">
          Você perguntou: “{pergunta}”
        </p>
      )}
      {pausada && (
        <p className="mb-2 self-start">
          <Etiqueta tom="vermelho">❚❚ fala da acusação parada</Etiqueta>
        </p>
      )}
      {balao ? (
        <div
          key={balao.seq}
          className={classes(
            'max-w-2xl rounded-2xl bg-balao px-4 py-3 text-base text-tinta motion-safe:animate-surgir',
            balao.autor === 'PROMOTOR' ? 'self-start rounded-bl-sm' : 'self-end rounded-br-sm',
            balao.destacar && 'outline-4 outline-destaque',
          )}
        >
          <p className="line-clamp-8 leading-snug [@media(max-height:719px)]:line-clamp-6">“{balao.texto}”</p>
          {rodape}
        </div>
      ) : (
        espera && (
          <p
            role="status"
            className={classes(
              'rounded-2xl bg-linha px-4 py-3 text-sm text-suave',
              falando === 'PROMOTOR' ? 'self-start rounded-bl-sm' : 'self-end rounded-br-sm',
            )}
          >
            <span className="motion-safe:animate-pulsar">{espera}…</span>
          </p>
        )
      )}
    </>
  );
}

/** Não recebe voto nenhum, de propósito: o voto é secreto, e nada aqui pode apontar um jurado. */
export function Jurados({ casoId }: { casoId: string | null }) {
  return (
    <div>
      <div className="flex justify-evenly px-2">
        {JURADOS.map((jurado) => (
          <Ilustracao
            key={jurado}
            casoId={casoId}
            papel={{ jurado }}
            className={classes('aspect-[190/277] h-(--altura-jurado)', luz(false))}
          />
        ))}
      </div>
      <p className={classes(BANCADA, 'rounded-b-xl border-[#4a3a27] py-0.5 text-center text-xs text-suave')}>
        Conselho de sentença · 7 jurados
      </p>
    </div>
  );
}
