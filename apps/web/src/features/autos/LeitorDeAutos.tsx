import type { CasoDoAluno, DocumentoDoAluno } from '@pela-ordem/contracts';
import { type ReactNode, useState } from 'react';
import { ETAPAS, O_QUE_E } from '../../lib/documentos.ts';
import { dataBr } from '../../lib/formato.ts';
import { classes, Etiqueta } from '../../lib/ui.tsx';
import { linhaDoTempo } from '../../sessao/linha-do-tempo.ts';
import { LinhaDoTempo } from './LinhaDoTempo.tsx';
import { Conversa, Icone, LinhaDaLista, Pessoas, TITULO_DO_GRUPO, Trechos, VisaoGeral } from './pecas.tsx';

const GERAL = 'geral';
const CLIENTE = 'cliente';

/** Antes do plenário, com a tela toda: lista à esquerda, conteúdo à direita, linha do tempo embaixo. */
export function LeitorDeAutos({
  caso,
  lidos,
  grifos,
  aoLer,
  aoGrifar,
  aoReverConversa,
}: {
  caso: CasoDoAluno;
  lidos: string[];
  grifos: string[];
  aoLer: (documentoId: string) => void;
  aoGrifar: (trechoId: string) => void;
  aoReverConversa: () => void;
}) {
  // Começa na visão geral: nenhum documento conta como lido sem o aluno abrir.
  const [aberto, setAberto] = useState(GERAL);
  const documento = caso.autos.find((d) => d.id === aberto);
  const [horario, setHorario] = useState<string | null>(null);
  const abrir = (id: string) => {
    setAberto(id);
    setHorario(null);
    if (caso.autos.some((d) => d.id === id)) aoLer(id);
  };
  const lidosAqui = caso.autos.filter((d) => lidos.includes(d.id)).length;

  const item = (id: string, conteudo: ReactNode) => (
    <li key={id}>
      <button
        type="button"
        aria-current={id === aberto}
        onClick={() => abrir(id)}
        className={classes(
          'flex w-full items-start gap-2.5 rounded-lg border px-3 py-2 text-left text-sm leading-snug baixa:py-1.5',
          id === aberto ? 'border-destaque bg-plenario' : 'border-transparent hover:bg-linha',
        )}
      >
        {conteudo}
      </button>
    </li>
  );
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 baixa:gap-3">
      <div className="grid min-h-0 flex-1 gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <nav
          aria-label="Documentos dos autos"
          // relative: segura o texto só para leitor de tela, que senão estica a página.
          className="relative min-h-0 overflow-y-auto rounded-xl border border-borda bg-painel p-3 max-sm:max-h-72"
        >
          <ul className="space-y-0.5">
            {item(GERAL, <span className="font-medium">Visão geral do caso</span>)}
            {item(
              CLIENTE,
              <>
                <span className="flex-1 font-medium">Conversa com o cliente</span>
                <Etiqueta tom="azul">só entre vocês</Etiqueta>
              </>,
            )}
          </ul>
          <div className="px-3 pt-2.5 pb-3">
            <p className="text-sm">
              <strong className="font-semibold">{lidosAqui}</strong> de {caso.autos.length} lidos
            </p>
            <div aria-hidden className="mt-1 h-1.5 overflow-hidden rounded-full bg-linha">
              <div
                className="h-full rounded-full bg-positivo motion-safe:transition-[width] motion-safe:duration-300"
                style={{ width: `${(100 * lidosAqui) / Math.max(1, caso.autos.length)}%` }}
              />
            </div>
          </div>
          {ETAPAS.map((etapa) => {
            const documentos = caso.autos.filter((d) => d.etapa === etapa.id);
            if (documentos.length === 0) return null;
            return (
              <section key={etapa.id} className="border-t border-borda pt-2.5 pb-1.5">
                <h2 className={classes(TITULO_DO_GRUPO, 'px-3 pb-1')}>
                  {etapa.nome}{' '}
                  <span className="font-normal tracking-normal normal-case">· {etapa.resumo}</span>
                </h2>
                <ul className="space-y-0.5">
                  {documentos.map((d) => item(d.id, <LinhaDaLista d={d} lido={lidos.includes(d.id)} />))}
                </ul>
              </section>
            );
          })}
        </nav>
        <article
          // Outro documento começa do topo.
          key={aberto}
          aria-live="polite"
          className="min-h-0 overflow-y-auto rounded-xl border border-borda bg-painel p-7 motion-safe:animate-surgir baixa:p-5"
        >
          {documento ? (
            <Documento d={documento} caso={caso} grifos={grifos} aoGrifar={aoGrifar} />
          ) : aberto === CLIENTE ? (
            <Conversa caso={caso} aoRever={aoReverConversa} />
          ) : (
            <VisaoGeral caso={caso} />
          )}
        </article>
      </div>
      <LinhaDoTempo
        pontos={linhaDoTempo(caso.autos, lidos)}
        aberto={horario}
        aoEscolher={setHorario}
        aoAbrir={abrir}
      />
    </div>
  );
}

function Documento({
  d,
  caso,
  grifos,
  aoGrifar,
}: {
  d: DocumentoDoAluno;
  caso: CasoDoAluno;
  grifos: string[];
  aoGrifar: (trechoId: string) => void;
}) {
  const pessoas = d.pessoas.flatMap((id) => caso.pessoasDosAutos.find((p) => p.id === id) ?? []);
  return (
    <>
      <p className="flex items-start gap-2.5 rounded-lg bg-linha px-3 py-2 text-sm text-[#d6d0c4]">
        <Icone tipo={d.tipo} className="mt-px size-[1.125rem] text-destaque" />
        {O_QUE_E[d.tipo]}
      </p>
      <h2 className="mt-4 text-xl">{d.titulo}</h2>
      <p className="mt-2 text-sm text-suave">
        Data: {dataBr(d.dataDocumento)} · Juntado aos autos em {dataBr(d.dataJuntada)}
        <br />
        Assinado por {d.assinadoPor}
      </p>
      <div className="-mx-2.5 mt-4">
        <Trechos d={d} grifos={grifos} aoClicar={aoGrifar} />
      </div>
      <p className="mt-3 text-sm text-suave">
        Clique numa frase para grifar. No plenário, os grifos ficam a um clique da sua fala.
      </p>
      {pessoas.length > 0 && (
        <section className="mt-6 border-t border-borda pt-4">
          <h3 className={TITULO_DO_GRUPO}>Quem aparece aqui</h3>
          <Pessoas pessoas={pessoas} caso={caso} className="mt-2.5 flex flex-wrap gap-x-7 gap-y-3" />
        </section>
      )}
    </>
  );
}
