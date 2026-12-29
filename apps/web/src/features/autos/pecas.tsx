import type { CasoDoAluno, DocumentoDoAluno, PessoaDosAutos } from '@pela-ordem/contracts';
import { ICONE_DO_DOCUMENTO } from '../../lib/documentos.ts';
import { Botao, classes, Etiqueta } from '../../lib/ui.tsx';
import { idDoTrecho, trechosDe } from '../../sessao/trechos.ts';
import { Pessoa } from './Pessoa.tsx';

/** O que a tela de autos e a coluna do plenário mostram do mesmo jeito. */

export const TITULO_DO_GRUPO = 'font-sans text-xs font-semibold tracking-wider text-suave uppercase';

export function Icone({ tipo, className }: { tipo: DocumentoDoAluno['tipo']; className?: string }) {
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

export function LinhaDaLista({ d, lido }: { d: DocumentoDoAluno; lido: boolean }) {
  return (
    <>
      <Icone tipo={d.tipo} className="size-[1.125rem] text-destaque" />
      <span className={classes('min-w-0 flex-1', lido && 'text-suave')}>
        {d.tituloCurto} {d.importante && <Etiqueta tom="quente">★ importante</Etiqueta>}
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

/**
 * O documento frase a frase. Cada uma é um botão: dá para grifar e citar com mouse, toque ou teclado.
 * Com `escolhida`, o clique escolhe a frase, e a barra de baixo diz o que fazer com ela. Sem, ele grifa direto.
 */
export function Trechos({
  d,
  grifos,
  escolhida,
  aoClicar,
}: {
  d: DocumentoDoAluno;
  grifos: readonly string[];
  /** Id da frase, ou `null` quando nenhuma está escolhida. */
  escolhida?: string | null;
  aoClicar: (trechoId: string) => void;
}) {
  return (
    <ul className="max-w-[68ch] space-y-0.5">
      {trechosDe(d.conteudo).map((texto, i) => {
        const id = idDoTrecho(d.id, i);
        const grifado = grifos.includes(id);
        return (
          <li key={id}>
            <button
              type="button"
              aria-pressed={escolhida === undefined ? grifado : id === escolhida}
              onClick={() => aoClicar(id)}
              className={classes(
                'block w-full rounded-md border-l-[3px] px-2.5 py-1 text-left text-base leading-relaxed',
                grifado ? 'border-[#ead98c] bg-[#4a3c14]' : 'border-transparent hover:bg-linha',
                id === escolhida && 'outline-2 outline-destaque',
              )}
            >
              {texto}
              {grifado && <span className="sr-only"> (grifado)</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** As pessoas de um documento ou do caso. Com `aoConsultar`, cada uma leva aos documentos em que aparece. */
export function Pessoas({
  pessoas,
  caso,
  grande = false,
  aoConsultar,
  className,
}: {
  pessoas: readonly PessoaDosAutos[];
  caso: CasoDoAluno;
  grande?: boolean;
  aoConsultar?: ((pessoaId: string) => void) | undefined;
  className: string;
}) {
  return (
    <ul className={className}>
      {pessoas.map((p) => (
        <li key={p.id}>
          {aoConsultar && caso.autos.some((d) => d.pessoas.includes(p.id)) ? (
            <button
              type="button"
              title={`Ver os documentos com ${p.nome}`}
              onClick={() => aoConsultar(p.id)}
              className="-m-1 rounded-lg p-1 text-left hover:bg-linha"
            >
              <Pessoa pessoa={p} caso={caso} grande={grande} />
            </button>
          ) : (
            <Pessoa pessoa={p} caso={caso} grande={grande} />
          )}
        </li>
      ))}
    </ul>
  );
}

/** As colunas seguem a largura de quem contém, e não a da janela: aqui cabe tanto a tela quanto a coluna. */
export function VisaoGeral({
  caso,
  aoConsultar,
}: {
  caso: CasoDoAluno;
  /** Só no plenário. Lá as instruções de leitura também somem: o relógio não espera. */
  aoConsultar?: (pessoaId: string) => void;
}) {
  // Quem está no plenário e a vítima primeiro. O resto só assina ou é citado nos papéis.
  const principais = caso.pessoasDosAutos.filter((p) => p.figura || p.quem.startsWith('Vítima'));
  const outros = caso.pessoasDosAutos.filter((p) => !principais.includes(p));
  return (
    <div className="@container">
      <h2 className="text-xl">{caso.titulo}</h2>
      <p className="mt-2 max-w-[60ch] text-base">{caso.resumo}</p>
      <p className="mt-3">
        <Etiqueta tom="quente">{caso.crime}</Etiqueta>
      </p>

      <h3 className="mt-6 text-lg">Quem é quem</h3>
      <Pessoas
        pessoas={principais}
        caso={caso}
        grande
        aoConsultar={aoConsultar}
        className="mt-3 grid gap-x-6 gap-y-3 @lg:grid-cols-2"
      />
      {outros.length > 0 && (
        <Pessoas
          pessoas={outros}
          caso={caso}
          aoConsultar={aoConsultar}
          className="mt-4 grid gap-x-6 gap-y-2.5 border-t border-borda pt-4 @lg:grid-cols-2 @xl:grid-cols-3"
        />
      )}

      {!aoConsultar && (
        <>
          <h3 className="mt-6 text-lg">Como ler os autos</h3>
          <ul className="mt-2 max-w-[64ch] list-disc space-y-1 pl-5 text-[#d6d0c4]">
            <li>Os autos são os documentos do processo. A acusação lê os mesmos que você.</li>
            <li>No alto de cada documento há uma explicação do que ele é e de quem aparece nele.</li>
            <li>Clique numa frase para grifar. Os grifos vão com você para o plenário.</li>
            <li>Os horários que ele cita vão para a linha do tempo. Compare o que cada um diz.</li>
            {caso.autos.some((d) => d.importante) && <li>Neste nível, os mais importantes têm a marca ★.</li>}
          </ul>
        </>
      )}
    </div>
  );
}

/** A conversa inteira, com as perguntas que o aluno não fez: pular a cena não esconde nenhuma pista. */
export function Conversa({ caso, aoRever }: { caso: CasoDoAluno; aoRever?: (() => void) | undefined }) {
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
        O que o seu cliente contou só para você. Não está nos autos: quem preside o júri, a acusação e os
        jurados não sabem.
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
