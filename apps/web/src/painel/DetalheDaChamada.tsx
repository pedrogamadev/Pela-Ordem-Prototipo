import type { ChamadaDoPainel, ConteudoDaChamada } from '@pela-ordem/contracts/painel';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { painelHttp } from '../lib/painel-http.ts';
import { mensagemDoErro } from '../lib/servidor.ts';
import { Botao, Recusa } from '../lib/ui.tsx';
import { nomeDoPapel, segundos, usd } from './derivar.ts';

/** O texto exato que foi para a IA e o que ela devolveu. Buscado só quando alguém abre. */
export function DetalheDaChamada({
  chamada: c,
  aoFechar,
}: {
  chamada: ChamadaDoPainel;
  aoFechar: () => void;
}) {
  const janela = useRef<HTMLDialogElement>(null);
  const [conteudo, setConteudo] = useState<ConteudoDaChamada | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    janela.current?.showModal();
  }, []);
  useEffect(() => {
    let vale = true;
    painelHttp.conteudo(c.id).then(
      (r) => vale && setConteudo(r),
      (e: unknown) => vale && setErro(mensagemDoErro(e)),
    );
    return () => {
      vale = false;
    };
  }, [c.id]);

  return (
    <dialog
      ref={janela}
      onClose={aoFechar}
      aria-label={`Chamada do papel ${nomeDoPapel(c.papel)}`}
      className="m-auto h-[92dvh] w-[min(96vw,110rem)] rounded-xl border border-borda bg-painel text-texto open:flex open:flex-col"
    >
      <header className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-b border-borda px-5 py-3">
        <h2 className="text-lg">{nomeDoPapel(c.papel)}</h2>
        <p className="text-sm text-suave tabular-nums">
          {c.modelo} · {c.promptVersao} · {segundos(c.latenciaMs)} · {usd(c.custoUsd)}
          {conteudo &&
            ` · até ${conteudo.maxTokens} tokens · limite de ${segundos(conteudo.timeoutMs)} · cache ${conteudo.cache ? 'ligado' : 'desligado'}`}
        </p>
        <Botao tamanho="pequeno" className="ml-auto" onClick={() => janela.current?.close()}>
          Fechar
        </Botao>
      </header>
      {erro && (
        <div className="p-5">
          <Recusa>{erro}</Recusa>
        </div>
      )}
      {conteudo && <Conteudo conteudo={conteudo} erroDaChamada={c.erro} />}
    </dialog>
  );
}

export function Conteudo({
  conteudo: c,
  erroDaChamada,
}: {
  conteudo: ConteudoDaChamada;
  erroDaChamada?: string;
}) {
  return (
    <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] gap-px overflow-y-auto bg-borda lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:overflow-hidden">
      <Coluna titulo="Enviado">
        <Texto titulo="Regras e visão do papel">{c.sistemaEstavel}</Texto>
        {c.sistemaVariavel && <Texto titulo="Instruções desta chamada">{c.sistemaVariavel}</Texto>}
        {c.mensagens.map((m, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a lista vem pronta e nunca muda.
          <Texto key={i} titulo={m.papel === 'usuario' ? 'Mensagem' : 'Fala anterior da IA'}>
            {m.texto}
          </Texto>
        ))}
        {c.jsonSchema && (
          <Texto titulo="Formato exigido (JSON Schema)">{JSON.stringify(c.jsonSchema, null, 2)}</Texto>
        )}
      </Coluna>
      <Coluna titulo="Recebido">
        {erroDaChamada && <Recusa>{erroDaChamada}</Recusa>}
        {c.resposta ? (
          <Texto titulo="Resposta crua">{identar(c.resposta)}</Texto>
        ) : (
          <p className="text-sm text-suave">Nenhum texto chegou nesta chamada.</p>
        )}
      </Coluna>
    </div>
  );
}

/** Um JSON só fica mais fácil de ler aberto. NDJSON e texto quebrado aparecem como vieram. */
function identar(texto: string): string {
  try {
    return JSON.stringify(JSON.parse(texto), null, 2);
  } catch {
    return texto;
  }
}

function Coluna({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section aria-label={titulo} className="flex min-h-0 flex-col gap-4 bg-painel p-5 lg:overflow-y-auto">
      {children}
    </section>
  );
}

function Texto({ titulo, children }: { titulo: string; children: string }) {
  const [copiado, setCopiado] = useState(false);
  const copiar = async () => {
    await navigator.clipboard.writeText(children);
    setCopiado(true);
  };
  return (
    <article>
      <header className="mb-1.5 flex items-center justify-between gap-3">
        <h3 className="font-sans text-xs font-semibold tracking-wider text-suave uppercase">{titulo}</h3>
        <Botao tamanho="pequeno" className="py-0.5 text-xs" onClick={() => void copiar()}>
          {copiado ? 'Copiado' : 'Copiar'}
        </Botao>
      </header>
      <pre className="rounded-lg bg-fundo p-3 font-mono text-[0.8125rem] leading-relaxed break-words whitespace-pre-wrap">
        {children}
      </pre>
    </article>
  );
}
