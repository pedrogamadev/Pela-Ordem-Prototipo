import type { CasoDoAluno, DocumentoDoAluno } from '@pela-ordem/contracts';
import { useState } from 'react';
import { dataBr } from '../../lib/formato.ts';
import { classes, Etiqueta } from '../../lib/ui.tsx';

const CLIENTE = 'cliente';

/** Lista à esquerda, conteúdo à direita. Serve à tela de autos e ao painel que abre no plenário. */
export function LeitorDeAutos({ caso, compacto = false }: { caso: CasoDoAluno; compacto?: boolean }) {
  const [aberto, setAberto] = useState(caso.autos[0]?.id ?? CLIENTE);
  const documento = caso.autos.find((d) => d.id === aberto);
  const item = (id: string, titulo: string, importante?: boolean) => (
    <li key={id}>
      <button
        type="button"
        aria-current={id === aberto}
        onClick={() => setAberto(id)}
        className={classes(
          'w-full rounded-lg border px-3 text-left text-sm leading-snug',
          compacto ? 'py-1.5' : 'py-2.5',
          id === aberto ? 'border-destaque bg-plenario' : 'border-transparent hover:bg-linha',
        )}
      >
        {titulo} {importante && <Etiqueta tom="quente">★ importante</Etiqueta>}
      </button>
    </li>
  );
  return (
    <div className="grid min-h-0 flex-1 gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <nav
        aria-label="Documentos dos autos"
        className="min-h-0 overflow-y-auto rounded-xl border border-borda bg-painel p-3 max-sm:max-h-60"
      >
        <h2 className="px-3 pb-1 font-sans text-xs font-semibold tracking-wider text-suave uppercase">
          Documentos · {caso.autos.length}
        </h2>
        <ul className="space-y-0.5">{caso.autos.map((d) => item(d.id, d.titulo, d.importante))}</ul>
        <h2 className="mt-3 border-t border-borda px-3 pt-3 pb-1 font-sans text-xs font-semibold tracking-wider text-suave uppercase">
          Só entre vocês
        </h2>
        <ul>{item(CLIENTE, 'Conversa reservada com o cliente')}</ul>
      </nav>
      <article
        // Outro documento começa do topo.
        key={aberto}
        aria-live="polite"
        className={classes(
          'min-h-0 overflow-y-auto rounded-xl border border-borda bg-painel',
          compacto ? 'p-5' : 'p-7',
        )}
      >
        {documento ? <Documento d={documento} /> : <Conversa frases={caso.conversaComCliente} />}
      </article>
    </div>
  );
}

function Documento({ d }: { d: DocumentoDoAluno }) {
  return (
    <>
      <h2 className="text-xl">{d.titulo}</h2>
      <p className="mt-2 text-sm text-suave">
        Data: {dataBr(d.dataDocumento)} · Juntado aos autos em {dataBr(d.dataJuntada)}
        <br />
        Assinado por {d.assinadoPor}
      </p>
      <p className="mt-4 max-w-[68ch] text-base leading-7">{d.conteudo}</p>
    </>
  );
}

function Conversa({ frases }: { frases: string[] }) {
  return (
    <>
      <h2 className="text-xl">Conversa reservada com o cliente</h2>
      <p className="mt-2 text-sm text-suave">
        O que o seu cliente contou só para você. Não está nos autos: o juiz, a acusação e os jurados não
        sabem.
      </p>
      <ul className="mt-4 space-y-3">
        {frases.map((f) => (
          <li key={f} className="max-w-[60ch] rounded-2xl rounded-tl-sm bg-linha px-4 py-2.5 text-base">
            “{f}”
          </li>
        ))}
      </ul>
    </>
  );
}
