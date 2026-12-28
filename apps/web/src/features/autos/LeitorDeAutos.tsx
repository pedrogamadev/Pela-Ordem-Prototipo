import type { CasoDoAluno, DocumentoDoAluno } from '@pela-ordem/contracts';
import { type ReactNode, useState } from 'react';
import { ETAPAS, ICONE_DO_DOCUMENTO, O_QUE_E } from '../../lib/documentos.ts';
import { dataBr } from '../../lib/formato.ts';
import { Botao, classes, Etiqueta } from '../../lib/ui.tsx';
import { linhaDoTempo } from '../../sessao/linha-do-tempo.ts';
import { LinhaDoTempo } from './LinhaDoTempo.tsx';
import { Pessoa } from './Pessoa.tsx';

const GERAL = 'geral';
const CLIENTE = 'cliente';

const TITULO_DO_GRUPO = 'px-3 pb-1 font-sans text-xs font-semibold tracking-wider text-suave uppercase';

/** Lista à esquerda, conteúdo à direita, linha do tempo embaixo. Serve à tela de autos e ao plenário. */
export function LeitorDeAutos({
  caso,
  lidos,
  aoLer,
  aoReverConversa,
  compacto = false,
}: {
  caso: CasoDoAluno;
  lidos: string[];
  aoLer: (documentoId: string) => void;
  /** Só fora do plenário: lá a partida não pode sair da tela. */
  aoReverConversa?: () => void;
  compacto?: boolean;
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
          'flex w-full items-start gap-2.5 rounded-lg border px-3 text-left text-sm leading-snug',
          compacto ? 'py-1' : 'py-2 baixa:py-1.5',
          id === aberto ? 'border-destaque bg-plenario' : 'border-transparent hover:bg-linha',
        )}
      >
        {conteudo}
      </button>
    </li>
  );
  return (
    <div className={classes('flex min-h-0 flex-1 flex-col', compacto ? 'gap-2.5' : 'gap-4 baixa:gap-3')}>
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
                <h2 className={TITULO_DO_GRUPO}>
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
          className={classes(
            'min-h-0 overflow-y-auto rounded-xl border border-borda bg-painel motion-safe:animate-surgir',
            compacto ? 'p-5' : 'p-7 baixa:p-5',
          )}
        >
          {documento ? (
            <Documento d={documento} caso={caso} />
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
        compacto={compacto}
      />
    </div>
  );
}

function Icone({ tipo, className }: { tipo: DocumentoDoAluno['tipo']; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={classes('shrink-0', className)}
    >
      <path d={ICONE_DO_DOCUMENTO[tipo]} />
    </svg>
  );
}

function LinhaDaLista({ d, lido }: { d: DocumentoDoAluno; lido: boolean }) {
  return (
    <>
      <Icone tipo={d.tipo} className="size-[1.125rem] text-destaque" />
      <span className={classes('min-w-0 flex-1', lido && 'text-suave')}>
        {d.titulo} {d.importante && <Etiqueta tom="quente">★ importante</Etiqueta>}
      </span>
      {lido && (
        <span className="text-positivo">
          <span aria-hidden>✓</span>
          <span className="sr-only">lido</span>
        </span>
      )}
    </>
  );
}

function VisaoGeral({ caso }: { caso: CasoDoAluno }) {
  // Quem está no plenário e a vítima primeiro. O resto só assina ou é citado nos papéis.
  const principais = caso.pessoasDosAutos.filter((p) => p.figura || p.quem === 'Vítima');
  const outros = caso.pessoasDosAutos.filter((p) => !principais.includes(p));
  return (
    <>
      <h2 className="text-xl">{caso.titulo}</h2>
      <p className="mt-2 max-w-[60ch] text-base">{caso.resumo}</p>
      <p className="mt-3">
        <Etiqueta tom="quente">{caso.crime}</Etiqueta>
      </p>

      <h3 className="mt-6 text-lg">Quem é quem</h3>
      <ul className="mt-3 grid gap-x-6 gap-y-3 md:grid-cols-2">
        {principais.map((p) => (
          <li key={p.id}>
            <Pessoa pessoa={p} caso={caso} grande />
          </li>
        ))}
      </ul>
      {outros.length > 0 && (
        <ul className="mt-4 grid gap-x-6 gap-y-2.5 border-t border-borda pt-4 md:grid-cols-2 xl:grid-cols-3">
          {outros.map((p) => (
            <li key={p.id}>
              <Pessoa pessoa={p} caso={caso} />
            </li>
          ))}
        </ul>
      )}

      <h3 className="mt-6 text-lg">Como ler os autos</h3>
      <ul className="mt-2 max-w-[64ch] list-disc space-y-1 pl-5 text-[#d6d0c4]">
        <li>Os autos são os documentos do processo. A acusação lê os mesmos que você.</li>
        <li>No alto de cada documento há uma explicação do que ele é e de quem aparece nele.</li>
        <li>Os horários que ele cita vão para a linha do tempo. Compare o que cada um diz.</li>
        {caso.autos.some((d) => d.importante) && <li>Neste nível, os mais importantes têm a marca ★.</li>}
      </ul>
    </>
  );
}

function Documento({ d, caso }: { d: DocumentoDoAluno; caso: CasoDoAluno }) {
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
      <p className="mt-4 max-w-[68ch] text-base leading-7">{d.conteudo}</p>
      {pessoas.length > 0 && (
        <section className="mt-6 border-t border-borda pt-4">
          <h3 className="font-sans text-xs font-semibold tracking-wider text-suave uppercase">
            Quem aparece aqui
          </h3>
          <ul className="mt-2.5 flex flex-wrap gap-x-7 gap-y-3">
            {pessoas.map((p) => (
              <li key={p.id}>
                <Pessoa pessoa={p} caso={caso} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

/** A conversa inteira, com as perguntas que o aluno não fez: pular a cena não esconde nenhuma pista. */
function Conversa({ caso, aoRever }: { caso: CasoDoAluno; aoRever: (() => void) | undefined }) {
  const { cena, perguntas } = caso.conversaComCliente;
  const falas = [
    ...cena.map((f) => ({ doCliente: f.quem === 'CLIENTE', texto: f.texto })),
    ...perguntas.flatMap((p) => [
      { doCliente: false, texto: p.pergunta },
      { doCliente: true, texto: p.resposta },
    ]),
  ];
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 className="text-xl">Conversa reservada com o cliente</h2>
        {aoRever && (
          <Botao tamanho="pequeno" onClick={aoRever}>
            <span aria-hidden>▶</span> Rever a conversa
          </Botao>
        )}
      </div>
      <p className="mt-2 text-sm text-suave">
        O que o seu cliente contou só para você. Não está nos autos: o juiz, a acusação e os jurados não
        sabem.
      </p>
      <ul className="mt-4 flex flex-col gap-2.5">
        {falas.map((f) => (
          <li
            key={f.texto}
            className={classes(
              'max-w-[52ch] rounded-2xl px-4 py-2 text-base',
              f.doCliente ? 'self-start rounded-tl-sm bg-linha' : 'self-end rounded-tr-sm bg-[#1d3350]',
            )}
          >
            <span className="block text-xs text-suave">
              {f.doCliente ? caso.personagens.reu.nome : 'Você'}
            </span>
            {f.texto}
          </li>
        ))}
      </ul>
    </>
  );
}
