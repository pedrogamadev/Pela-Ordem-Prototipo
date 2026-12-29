import type { AvaliacaoSaida, ResultadoDaPartida } from '@pela-ordem/contracts';
import type { ReactNode } from 'react';
import { Cabecalho } from '../../Cabecalho.tsx';
import { horaDaAta, NOME_DO_NIVEL, numeroDoCaso, QUESITOS, simNao } from '../../lib/formato.ts';
import { Botao, classes, Etiqueta, Recusa } from '../../lib/ui.tsx';
import { type ComCargo, type LinhaDaAta, linhaPorSeq, nomeDoAutor } from '../../sessao/ata.ts';
import { useLoja } from '../../sessao/usar-loja.ts';
import { BANCADA, Ilustracao } from '../plenario/Figura.tsx';
import { TextosNaoEnviados } from '../plenario/TextoNaoEnviado.tsx';

export function TelaDoVeredito() {
  const {
    resultado,
    falhaDoResultado,
    carregarResultado,
    voltarAoCaso,
    naoEnviados,
    dispensarNaoEnviado,
    ia,
    casos,
    casoId,
  } = useLoja((s) => s);
  const caso = casos?.find((c) => c.id === (resultado?.casoId ?? casoId));
  return (
    <>
      <Cabecalho
        titulo={
          caso &&
          resultado && (
            <p className="text-sm text-suave">
              {numeroDoCaso(caso.id)} · {caso.titulo} · nível {NOME_DO_NIVEL[resultado.nivel].toLowerCase()}
            </p>
          )
        }
      />
      <main className="mx-auto max-w-[1136px] space-y-5 px-6 py-7">
        <TextosNaoEnviados textos={naoEnviados} aoDispensar={dispensarNaoEnviado} />
        {falhaDoResultado && (
          <div className="flex items-center gap-4">
            <Recusa>{falhaDoResultado}</Recusa>
            <Botao tamanho="pequeno" onClick={() => void carregarResultado()}>
              Tentar de novo
            </Botao>
          </div>
        )}
        {!resultado && !falhaDoResultado && <p className="text-suave">Buscando o resultado…</p>}
        {resultado && <Resultado r={resultado} pessoas={caso?.personagens} gravada={ia === 'fake'} />}
        <div className="flex justify-end">
          <Botao estilo="primario" onClick={voltarAoCaso}>
            Jogar de novo
          </Botao>
        </div>
      </main>
    </>
  );
}

function Quadro({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <section className={classes('rounded-2xl border border-borda bg-painel p-6', className)}>
      {children}
    </section>
  );
}

export function Resultado({
  r,
  pessoas,
  gravada,
}: {
  r: ResultadoDaPartida;
  /** `undefined` até a lista de casos chegar. */
  pessoas: ComCargo | undefined;
  gravada: boolean;
}) {
  const linhas = linhaPorSeq(r.ata);
  return (
    <>
      <div className="grid gap-5 lg:grid-cols-[5fr_3fr]">
        <Veredito r={r} />
        <Quadro className="flex flex-col items-center justify-center text-center">
          <h2 className="font-sans text-xs font-semibold tracking-wider text-suave uppercase">
            Pontos do roteiro
          </h2>
          <p className="mt-2 font-serif text-2xl font-bold">
            <span className="text-6xl text-destaque">{r.pontosObtidos}</span> de {r.pontosPossiveis}
          </p>
          <p className="mt-2 text-sm text-suave">por contestar a linha certa, com o instrumento certo</p>
          <p className="mt-5 border-t border-borda pt-4">
            Os pontos medem a sua técnica. O veredito é dos jurados.
          </p>
        </Quadro>
      </div>

      {gravada && (
        <p className="rounded-xl border border-dashed border-borda-quente bg-faixa px-4 py-2.5 text-sm text-[#f0dcbc]">
          Esta partida usou a IA gravada: a rubrica e os comentários abaixo são ilustrativos e não avaliam o
          que você escreveu.
        </p>
      )}
      <Avaliacao avaliacao={r.avaliacao} linhas={linhas} pessoas={pessoas} />

      <section className="rounded-2xl border border-dashed border-[#6b5432] bg-[#15120e] p-6">
        <h2 className="flex flex-wrap items-center gap-3 text-xl">
          Bastidores
          <Etiqueta tom="quente" className="font-sans">
            não existe no júri real
          </Etiqueta>
        </h2>
        <p className="mt-2 text-sm text-suave">
          No júri de verdade, o jurado não explica o voto. Aqui, os jurados simulados contam o que pesou, só
          para você aprender.
        </p>
        <ul className="mt-4 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {r.bastidores.map((b) => (
            <li key={b.jurado} className="flex gap-3.5 rounded-xl bg-[#221d18] p-4">
              <div className="shrink-0 self-start">
                <Ilustracao
                  casoId={r.casoId}
                  papel={{ jurado: b.jurado }}
                  className="aspect-[190/277] h-24"
                />
                <div className={classes(BANCADA, 'h-2 rounded-b-md border-[#4a3a27]')} />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-sans text-xs font-semibold text-suave">
                  Jurado simulado {b.jurado.replace('J', '')}
                </h3>
                <p className="mt-1.5">{b.opiniao}</p>
                {b.pesouMais.some((seq) => linhas.has(seq)) && (
                  <div className="mt-2.5 text-xs text-suave">
                    O que mais pesou:
                    {b.pesouMais.map((seq) => (
                      <Citacao key={seq} linha={linhas.get(seq)} pessoas={pessoas} />
                    ))}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function porQue(r: ResultadoDaPartida): string {
  const resultado = (id: string) => r.quesitos.find((q) => q.quesito === id)?.resultado;
  if (resultado('materialidade') === 'NAO')
    return 'Para a maioria, não ficou provado que a vítima morreu por causa do ferimento descrito.';
  if (resultado('autoria') === 'NAO')
    return 'Para a maioria, não ficou provado que foi o réu quem causou o ferimento.';
  if (r.veredito === 'ABSOLVIDO')
    return 'A maioria reconheceu que o réu causou a morte da vítima, mas decidiu absolver o acusado.';
  return 'A maioria reconheceu que o réu causou a morte da vítima, e não absolveu o acusado.';
}

function Veredito({ r }: { r: ResultadoDaPartida }) {
  const absolvido = r.veredito === 'ABSOLVIDO';
  return (
    <section className="rounded-2xl border border-borda-quente bg-plenario p-6">
      <p className="text-xs font-semibold tracking-wider text-suave uppercase">
        Veredito · votação por quesitos
      </p>
      <h1 className={classes('mt-2 text-5xl', absolvido ? 'text-positivo' : 'text-alerta')}>
        {absolvido ? 'Réu absolvido' : 'Réu condenado'}
      </h1>
      <p className="mt-2 text-base">{porQue(r)}</p>
      <ol className="mt-4 space-y-2">
        {QUESITOS.map(({ id, pergunta }, i) => {
          const q = r.quesitos.find((x) => x.quesito === id);
          return (
            <li key={id} className="flex items-center gap-4 rounded-xl bg-[#221d18] px-4 py-2.5">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#2f2820] text-sm font-semibold">
                {i + 1}
              </span>
              <span className="flex-1">
                <span className="block font-medium">{pergunta}</span>
                <span className="block text-xs text-suave">
                  {q?.resultado
                    ? `${q.placarAberto.SIM} sim e ${q.placarAberto.NAO} não até o 4º voto igual`
                    : 'Não chegou a ser votado'}
                </span>
              </span>
              {q?.resultado ? (
                <Etiqueta className="px-3 py-1 text-sm">{simNao(q.resultado)}</Etiqueta>
              ) : (
                <span aria-hidden className="px-4 text-suave">
                  —
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <p className="mt-3 text-xs text-suave">
        Os votos depois disso não são abertos, para proteger o sigilo da votação.
      </p>
    </section>
  );
}

const CRITERIOS: { id: keyof AvaliacaoSaida['rubrica']; nome: string }[] = [
  { id: 'argumentacao', nome: 'Argumentação' },
  { id: 'usoDasProvas', nome: 'Uso das provas' },
  { id: 'clarezaETempo', nome: 'Clareza e tempo' },
  { id: 'intervencoes', nome: 'Intervenções' },
];
const NOTA_MAXIMA = 25;

const COMENTARIO = {
  ACERTO: { sinal: '✓', nome: 'acerto', cor: 'bg-[#173a31] text-[#8fdcc3]' },
  PERDIDA: { sinal: '!', nome: 'chance perdida', cor: 'bg-[#45211d] text-[#f2a593]' },
  OBSERVACAO: { sinal: '·', nome: 'observação', cor: 'bg-[#2a3140] text-[#c9d2e2]' },
};

function Avaliacao({
  avaliacao,
  linhas,
  pessoas,
}: {
  avaliacao: ResultadoDaPartida['avaliacao'];
  linhas: Map<number, LinhaDaAta>;
  pessoas: ComCargo | undefined;
}) {
  if (avaliacao.situacao !== 'PRONTA')
    return (
      <Quadro>
        <h2 className="text-xl">Avaliação</h2>
        <p role="status" className="mt-2 text-suave">
          {avaliacao.situacao === 'PENDENTE' ? (
            <span className="motion-safe:animate-pulsar">
              O avaliador está lendo a ata. A rubrica e os comentários aparecem aqui em instantes…
            </span>
          ) : (
            'A avaliação falhou nesta partida. O veredito e os pontos continuam valendo.'
          )}
        </p>
      </Quadro>
    );
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[2fr_3fr]">
      <Quadro>
        <h2 className="text-xl">Rubrica</h2>
        <dl className="mt-4 space-y-4">
          {CRITERIOS.map(({ id, nome }) => {
            const { nota, comentario } = avaliacao.rubrica[id];
            return (
              <div key={id}>
                <dt className="flex justify-between gap-3 font-medium">
                  {nome}
                  <span className="text-suave">
                    {nota === null ? 'não avaliado' : `${nota}/${NOTA_MAXIMA}`}
                  </span>
                </dt>
                <dd>
                  {nota !== null && (
                    <span className="mt-1.5 block h-2 rounded-full bg-[#2b313b]">
                      <span
                        className="block h-2 rounded-full bg-destaque"
                        style={{ width: `${(nota / NOTA_MAXIMA) * 100}%` }}
                      />
                    </span>
                  )}
                  <span className="mt-1.5 block text-sm text-suave">{comentario}</span>
                </dd>
              </div>
            );
          })}
        </dl>
      </Quadro>
      <Quadro>
        <h2 className="text-xl">Comentários do avaliador</h2>
        <p className="mt-3">{avaliacao.resumo}</p>
        <ul className="mt-4 space-y-3">
          {avaliacao.comentarios.map((c) => {
            const { sinal, nome, cor } = COMENTARIO[c.tipo];
            return (
              <li key={`${c.seq}-${c.titulo}`} className="flex gap-3.5 rounded-xl bg-linha p-4">
                <span
                  aria-hidden
                  className={classes('grid size-8 shrink-0 place-items-center rounded-full font-bold', cor)}
                >
                  {sinal}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-suave">{nome}</p>
                  <h3 className="font-sans text-[0.9375rem] font-semibold">{c.titulo}</h3>
                  <p className="text-sm text-[#d6d0c4]">{c.texto}</p>
                  <Citacao linha={linhas.get(c.seq)} pessoas={pessoas} />
                </div>
              </li>
            );
          })}
        </ul>
      </Quadro>
    </div>
  );
}

/** A linha da ata de que o comentário fala. */
function Citacao({ linha, pessoas }: { linha: LinhaDaAta | undefined; pessoas: ComCargo | undefined }) {
  if (!linha) return null;
  return (
    <blockquote className="mt-2 border-l-2 border-[#465061] pl-2.5 text-xs text-suave">
      {horaDaAta(linha.em)} · {nomeDoAutor(linha.autor, pessoas)}: “{linha.texto}”
    </blockquote>
  );
}
