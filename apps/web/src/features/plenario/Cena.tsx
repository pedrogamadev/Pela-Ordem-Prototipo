import type { Emocao } from '@pela-ordem/contracts';
import type { ReactNode } from 'react';
import { NOME_DA_EMOCAO } from '../../lib/formato.ts';
import { classes, Etiqueta, type Tom } from '../../lib/ui.tsx';
import type { Acoes, Instrumento } from '../../sessao/acoes.ts';
import type { LinhaDaAta } from '../../sessao/ata.ts';
import type { Cena as DadosDaCena } from '../../sessao/cena.ts';
import { BotoesDeContestacao } from './Contestar.tsx';
import { type EtiquetaDaFigura, Figura, Silhueta } from './Figura.tsx';

const TOM_DA_EMOCAO: Record<Emocao, Tom> = {
  neutro: 'neutro',
  nervoso: 'amarelo',
  irritado: 'vermelho',
  confiante: 'quente',
};

const JURADOS = [
  { pele: '#c9a27c', roupa: '#43516a' },
  { pele: '#8a5a3c', roupa: '#643f56' },
  { pele: '#e0b894', roupa: '#37604a' },
  { pele: '#6b4a35', roupa: '#57553f' },
  { pele: '#d3a780', roupa: '#33456f' },
  { pele: '#a87a55', roupa: '#694a35' },
  { pele: '#f0cdb0', roupa: '#454953' },
];

function etiquetaDe(linha: LinhaDaAta | null, falando: boolean): EtiquetaDaFigura | undefined {
  if (!linha?.emocao) return falando ? { texto: 'com a palavra', tom: 'azul' } : undefined;
  const emocao = NOME_DA_EMOCAO[linha.emocao];
  return { texto: falando ? `${emocao} · falando` : emocao, tom: TOM_DA_EMOCAO[linha.emocao] };
}

export function Cena({
  cena,
  acoes,
  pausada,
  travado,
  aoContestar,
}: {
  cena: DadosDaCena;
  acoes: Acoes;
  pausada: boolean;
  travado: boolean;
  aoContestar: (seq: number, instrumento: Instrumento) => void;
}) {
  const { falando, balao } = cena;
  const doBalao = (autor: LinhaDaAta['autor']) => (balao?.autor === autor ? balao : null);
  return (
    <section
      aria-label="Plenário"
      className="flex h-full min-h-0 flex-col justify-between gap-3 overflow-y-auto rounded-2xl border border-borda-quente bg-plenario p-4 lg:baixa:gap-1.5 lg:baixa:px-4 lg:baixa:py-2.5"
    >
      <div className="flex flex-col items-center gap-2 lg:baixa:grid lg:baixa:grid-cols-[1fr_auto_1fr] lg:baixa:items-center">
        <span className="hidden lg:baixa:block" />
        <div className="flex flex-col items-center gap-1">
          <div
            className={classes(
              'flex w-36 justify-center rounded-t-xl border-b-4 bg-[#2a221a] px-3 pt-3 lg:baixa:pt-1.5',
              falando === 'JUIZ' ? 'border-destaque' : 'border-[#4a3a27]',
            )}
          >
            <Silhueta pele="#c9a27c" roupa="#0e1013" toga className="h-[clamp(2.75rem,8.5vh,4.5rem)]" />
          </div>
          <p className="flex items-center gap-2 text-sm font-semibold">
            Juiz presidente
            {cena.juiz?.emocao && falando === 'JUIZ' && (
              <Etiqueta tom={TOM_DA_EMOCAO[cena.juiz.emocao]}>{NOME_DA_EMOCAO[cena.juiz.emocao]}</Etiqueta>
            )}
          </p>
        </div>
        <FalaDoJuiz linha={cena.juiz} />
      </div>

      <div className="flex items-end gap-3 max-sm:flex-wrap max-sm:justify-center">
        <Figura
          nome="Promotor"
          pele="#bb8d66"
          roupa="var(--color-promotor)"
          falando={falando === 'PROMOTOR'}
          etiqueta={etiquetaDe(doBalao('PROMOTOR'), falando === 'PROMOTOR')}
        />
        <div className="flex min-w-0 flex-1 flex-col justify-end self-stretch pb-7 lg:baixa:pb-5 max-sm:order-last max-sm:basis-full">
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
          <Figura
            nome="Testemunha"
            pele="#d9b596"
            roupa="#5a5170"
            falando={falando === 'TESTEMUNHA'}
            etiqueta={etiquetaDe(doBalao('TESTEMUNHA'), falando === 'TESTEMUNHA')}
          />
        ) : (
          <Figura nome="Réu" pele="#d3a780" roupa="#4a5363" falando={false} />
        )}
        <Figura
          nome="Você · defesa"
          pele="#c08a64"
          roupa="var(--color-defesa)"
          falando={falando === 'DEFESA'}
          etiqueta={etiquetaDe(null, falando === 'DEFESA')}
        />
      </div>

      <Jurados />
    </section>
  );
}

function FalaDoJuiz({ linha }: { linha: LinhaDaAta | null }) {
  if (!linha) return <span className="hidden lg:baixa:block" />;
  if (!linha.decisao)
    return (
      <p
        key={linha.seq}
        className="max-w-xl rounded-xl bg-balao px-4 py-2 text-center font-serif text-balance text-tinta motion-safe:animate-surgir"
      >
        {linha.texto}
      </p>
    );
  const deferida = linha.decisao === 'DEFERIDA';
  return (
    <div
      key={linha.seq}
      role="status"
      className={classes(
        'max-w-xl rounded-xl border-2 bg-balao px-4 py-2 text-tinta motion-safe:animate-surgir',
        deferida ? 'border-positivo' : 'border-alerta',
      )}
    >
      <p
        className={classes(
          'text-sm font-bold tracking-wide uppercase',
          deferida ? 'text-[#13604a]' : 'text-[#9b2c18]',
        )}
      >
        <span aria-hidden>{deferida ? '✓' : '✗'}</span> {deferida ? 'Pedido deferido' : 'Pedido indeferido'}
      </p>
      <p className="font-serif leading-snug">{linha.texto}</p>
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
        ? 'O promotor vai começar a acusação'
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
          <p className="line-clamp-6 leading-snug">“{balao.texto}”</p>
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

export function Jurados() {
  return (
    <div className="rounded-xl bg-[#221d18] px-4 py-2 lg:baixa:flex lg:baixa:items-center lg:baixa:gap-6 lg:baixa:py-1.5">
      <p className="shrink-0 text-xs text-suave">Conselho de sentença · 7 jurados</p>
      <div className="mt-1.5 flex justify-between px-2 lg:baixa:mt-0 lg:baixa:flex-1">
        {JURADOS.map((j) => (
          <Silhueta key={j.roupa} {...j} className="h-[clamp(1.75rem,6vh,3rem)] min-w-0" />
        ))}
      </div>
    </div>
  );
}
