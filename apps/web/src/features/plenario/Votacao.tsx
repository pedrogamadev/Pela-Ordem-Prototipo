import type { EventoPublico, Quesito } from '@pela-ordem/contracts';
import { RITO_PROTOTIPO } from '@pela-ordem/engine';
import { useEffect, useState } from 'react';
import { QUESITOS, simNao } from '../../lib/formato.ts';
import { classes } from '../../lib/ui.tsx';
import { Jurados } from './Cena.tsx';

const ENTRE_VOTOS_MS = 650;
const ANTES_DE_UM_QUESITO_MS = 1_300;
const VEREDITO_NA_TELA_MS = 2_200;

/** Os votos chegam juntos. A tela abre um de cada vez, por quesito, e só depois diz o veredito. */
export function Votacao({
  eventos,
  casoId,
  aoTerminar,
}: {
  eventos: readonly EventoPublico[];
  casoId: string | null;
  aoTerminar: () => void;
}) {
  const votos = eventos.filter((e) => e.tipo === 'VOTO_ABERTO');
  const veredito = eventos.find((e) => e.tipo === 'VEREDITO_PROFERIDO');
  const [abertos, setAbertos] = useState(0);
  const total = votos.length;
  const novoQuesito = votos[abertos]?.ordem === 1;
  const acabou = veredito !== undefined && abertos >= total;

  useEffect(() => {
    if (!veredito) return;
    const [passo, espera] = acabou
      ? [aoTerminar, VEREDITO_NA_TELA_MS]
      : [() => setAbertos(abertos + 1), novoQuesito ? ANTES_DE_UM_QUESITO_MS : ENTRE_VOTOS_MS];
    const t = setTimeout(passo, espera);
    return () => clearTimeout(t);
  }, [veredito, acabou, novoQuesito, aoTerminar, abertos]);

  const visiveis = votos.slice(0, abertos);
  const atual = votos[Math.min(abertos, total - 1)]?.quesito;
  return (
    <section
      aria-label="Votação dos quesitos"
      className="flex h-full min-h-0 flex-col justify-between gap-4 overflow-y-auto rounded-2xl border border-borda-quente bg-plenario p-5"
    >
      <div>
        <h2 className="text-2xl">Votação por quesitos</h2>
        <p className="mt-1 text-suave" role="status">
          {!veredito ? (
            <span className="motion-safe:animate-pulsar">Os sete jurados estão votando em sigilo…</span>
          ) : (
            `Cada quesito encerra quando um lado chega a ${RITO_PROTOTIPO.votosParaEncerrarQuesito} votos.`
          )}
        </p>
      </div>
      <ol className="space-y-2.5">
        {QUESITOS.map(({ id, pergunta }, i) => (
          <QuesitoEmVotacao
            key={id}
            numero={i + 1}
            pergunta={pergunta}
            votos={visiveis.filter((v) => v.quesito === id).map((v) => v.voto)}
            emAndamento={veredito !== undefined && !acabou && atual === id}
            naoVotado={acabou && !votos.some((v) => v.quesito === (id satisfies Quesito))}
          />
        ))}
      </ol>
      <p
        role="status"
        className={classes(
          'min-h-12 text-center font-serif text-4xl font-bold',
          veredito?.veredito === 'ABSOLVIDO' ? 'text-positivo' : 'text-alerta',
        )}
      >
        {acabou && (
          <span className="inline-block motion-safe:animate-surgir">
            {veredito.veredito === 'ABSOLVIDO' ? 'Réu absolvido' : 'Réu condenado'}
          </span>
        )}
      </p>
      <Jurados casoId={casoId} />
    </section>
  );
}

function QuesitoEmVotacao({
  numero,
  pergunta,
  votos,
  emAndamento,
  naoVotado,
}: {
  numero: number;
  pergunta: string;
  votos: ('SIM' | 'NAO')[];
  emAndamento: boolean;
  naoVotado: boolean;
}) {
  return (
    <li
      className={classes(
        'flex min-h-14 flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border bg-[#221d18] px-4 py-2.5',
        emAndamento ? 'border-destaque' : 'border-transparent',
      )}
    >
      <span className="grid size-7 place-items-center rounded-full bg-[#2f2820] text-sm font-semibold">
        {numero}
      </span>
      <span className="font-medium">{pergunta}</span>
      <span className="ml-auto flex flex-wrap gap-1.5">
        {naoVotado && <span className="text-sm text-suave">não chegou a ser votado</span>}
        {votos.map((v, i) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: a posição é a ordem do voto, que não muda
            key={i}
            className={classes(
              'rounded-md px-2.5 py-1 text-sm font-semibold motion-safe:animate-surgir',
              v === 'SIM' ? 'bg-[#2a3140] text-[#dbe3f1]' : 'bg-balao text-tinta',
            )}
          >
            {simNao(v)}
          </span>
        ))}
      </span>
    </li>
  );
}
