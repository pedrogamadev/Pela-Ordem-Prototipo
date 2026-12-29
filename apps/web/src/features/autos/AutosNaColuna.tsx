import type { CasoDoAluno, DocumentoDoAluno } from '@pela-ordem/contracts';
import { type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { ETAPAS, O_QUE_E } from '../../lib/documentos.ts';
import { dataBr } from '../../lib/formato.ts';
import { Botao, classes } from '../../lib/ui.tsx';
import { textoDaCitacao } from '../../sessao/citacao.ts';
import {
  abrirDocumento,
  type Consulta,
  consultarPessoa,
  documentosDaPessoa,
  type Vista,
  vizinhos,
} from '../../sessao/consulta.ts';
import { linhaDoTempo } from '../../sessao/linha-do-tempo.ts';
import { trechosDe, trechosGrifados } from '../../sessao/trechos.ts';
import { Conversa, LinhaDaLista, Pessoas, TITULO_DO_GRUPO, Trechos, VisaoGeral } from './pecas.tsx';

/** O botão de citar: o nome diz em que campo a citação entra, e o bloqueio diz por que não dá. */
export type Citar = { rotulo: string; bloqueio: string | null; acao: (citacao: string) => void };

type Dados = {
  caso: CasoDoAluno;
  lidos: string[];
  grifos: string[];
  consulta: Consulta;
  aoConsultar: (consulta: Consulta) => void;
  aoLer: (documentoId: string) => void;
  aoGrifar: (trechoId: string) => void;
  citar: Citar;
  /** Esc: devolve o foco ao campo de fala, com a aba ainda aberta. */
  aoSair: () => void;
};

const LINK = 'text-left text-destaque underline';

/** Os autos na largura da coluna do plenário: uma coisa de cada vez, com a cena e o campo sempre à vista. */
export function AutosNaColuna(dados: Dados) {
  const { caso, lidos, consulta, aoConsultar, aoLer, aoSair } = dados;
  const { vista, pessoa } = consulta;
  const painel = useRef<HTMLDivElement>(null);
  const ver = (nova: Vista) => aoConsultar({ ...consulta, vista: nova });
  const verPessoa = (id: string) => aoConsultar(consultarPessoa(consulta, id));
  const abrir = (id: string) => {
    aoConsultar(abrirDocumento(consulta, caso.autos, id));
    aoLer(id);
  };

  // O botão clicado some junto com a vista antiga. Sem isto, quem usa o teclado voltaria ao começo da página.
  // biome-ignore lint/correctness/useExhaustiveDependencies: roda quando a vista muda
  useLayoutEffect(() => {
    if (consulta.aba === 'AUTOS' && document.activeElement === document.body) painel.current?.focus();
  }, [vista, pessoa]);

  const documento = vista.tipo === 'DOCUMENTO' ? caso.autos.find((d) => d.id === vista.id) : undefined;
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: só escuta o Esc de quem está dentro
    <div
      ref={painel}
      data-autos
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === 'Escape') aoSair();
      }}
      className="flex h-full min-h-0 flex-col -outline-offset-2"
    >
      {vista.tipo !== 'LISTA' && (
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-borda px-3 py-1.5">
          <Botao tamanho="pequeno" onClick={() => ver({ tipo: 'LISTA' })}>
            <span aria-hidden>←</span> {pessoa ? 'Voltar à lista' : 'Todos os autos'}
          </Botao>
          {documento && (
            <Vizinhos documentos={documentosDaPessoa(caso.autos, pessoa)} id={documento.id} aoAbrir={abrir} />
          )}
        </div>
      )}
      {documento ? (
        // Outro documento começa do topo e sem frase escolhida.
        <Documento key={documento.id} {...dados} d={documento} aoVerPessoa={verPessoa} />
      ) : (
        <div
          key={vista.tipo}
          className={classes('min-h-0 flex-1 overflow-y-auto', vista.tipo === 'LISTA' ? 'p-3' : 'p-4')}
        >
          {vista.tipo === 'GRIFOS' ? (
            <Grifos {...dados} aoAbrir={abrir} />
          ) : vista.tipo === 'LINHA_DO_TEMPO' ? (
            <Horarios caso={caso} lidos={lidos} aoAbrir={abrir} />
          ) : vista.tipo === 'CLIENTE' ? (
            <Conversa caso={caso} />
          ) : vista.tipo === 'GERAL' ? (
            <VisaoGeral caso={caso} aoConsultar={verPessoa} />
          ) : (
            <Lista {...dados} aoVer={ver} aoAbrir={abrir} />
          )}
        </div>
      )}
    </div>
  );
}

function Vizinhos({
  documentos,
  id,
  aoAbrir,
}: {
  documentos: DocumentoDoAluno[];
  id: string;
  aoAbrir: (documentoId: string) => void;
}) {
  const { posicao, total, anterior, proximo } = vizinhos(documentos, id);
  const seta = (para: string | null, nome: string, desenho: string) => (
    <Botao
      tamanho="pequeno"
      aria-label={nome}
      title={nome}
      disabled={para === null}
      onClick={() => para && aoAbrir(para)}
    >
      <span aria-hidden>{desenho}</span>
    </Botao>
  );
  return (
    <div className="flex items-center gap-1.5">
      {seta(anterior, 'Documento anterior', '‹')}
      <span className="text-xs text-suave tabular-nums">
        {posicao} de {total}
      </span>
      {seta(proximo, 'Próximo documento', '›')}
    </div>
  );
}

function Lista({
  caso,
  lidos,
  grifos,
  consulta,
  aoConsultar,
  aoVer,
  aoAbrir,
}: Dados & { aoVer: (vista: Vista) => void; aoAbrir: (documentoId: string) => void }) {
  const pessoa = caso.pessoasDosAutos.find((p) => p.id === consulta.pessoa);
  const documentos = documentosDaPessoa(caso.autos, consulta.pessoa);
  const atalho = (tipo: Exclude<Vista['tipo'], 'DOCUMENTO'>, nome: ReactNode) => (
    <Botao tamanho="pequeno" className="font-medium" onClick={() => aoVer({ tipo })}>
      {nome}
    </Botao>
  );
  return (
    <>
      {pessoa ? (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-lg bg-[#3a2c17] py-1 pr-1 pl-3 text-sm text-[#f0bd7c]">
          <p className="min-w-0 leading-tight">
            Documentos com <strong className="font-semibold">{pessoa.nome}</strong>
          </p>
          <Botao tamanho="pequeno" onClick={() => aoConsultar(consultarPessoa(consulta, null))}>
            Ver todos
          </Botao>
        </div>
      ) : (
        <div className="mb-2.5 grid grid-cols-2 gap-1.5">
          {atalho('GRIFOS', `Meus grifos · ${trechosGrifados(caso.autos, grifos).length}`)}
          {atalho('LINHA_DO_TEMPO', 'Linha do tempo')}
          {atalho('GERAL', 'Visão geral')}
          {atalho('CLIENTE', 'Conversa reservada')}
        </div>
      )}
      {ETAPAS.map((etapa) => {
        const daEtapa = documentos.filter((d) => d.etapa === etapa.id);
        if (daEtapa.length === 0) return null;
        return (
          <section key={etapa.id} className="border-t border-borda pt-2 pb-1 baixa:pt-1.5 baixa:pb-0.5">
            <h3 className={classes(TITULO_DO_GRUPO, 'px-2.5 pb-0.5')}>{etapa.nome}</h3>
            <ul>
              {daEtapa.map((d) => (
                <li key={d.id}>
                  <button
                    type="button"
                    title={d.titulo}
                    onClick={() => aoAbrir(d.id)}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-sm leading-snug hover:bg-linha baixa:py-[3px]"
                  >
                    <LinhaDaLista d={d} lido={lidos.includes(d.id)} />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </>
  );
}

function Documento({
  d,
  caso,
  grifos,
  aoGrifar,
  citar,
  aoVerPessoa,
}: Dados & { d: DocumentoDoAluno; aoVerPessoa: (pessoaId: string) => void }) {
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const pessoas = d.pessoas.flatMap((id) => caso.pessoasDosAutos.find((p) => p.id === id) ?? []);
  const texto = trechosDe(d.conteudo)[Number(escolhida?.split(':')[1])];
  return (
    <>
      <article className="min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-4">
        <h2 className="text-lg">{d.tituloCurto}</h2>
        <p className="mt-1 text-xs leading-snug text-suave">
          {d.titulo} · {dataBr(d.dataDocumento)}
          <br />
          Assinado por {d.assinadoPor}
        </p>
        <div className="-mx-2.5 mt-2.5">
          <Trechos
            d={d}
            grifos={grifos}
            escolhida={escolhida}
            aoClicar={(id) => setEscolhida(id === escolhida ? null : id)}
          />
        </div>
        {pessoas.length > 0 && (
          <section className="mt-4 border-t border-borda pt-3">
            <h3 className={TITULO_DO_GRUPO}>Quem aparece aqui</h3>
            <Pessoas
              pessoas={pessoas}
              caso={caso}
              aoConsultar={aoVerPessoa}
              className="mt-2 flex flex-wrap gap-x-5 gap-y-2.5"
            />
          </section>
        )}
        <p className="mt-4 text-xs text-suave">{O_QUE_E[d.tipo]}</p>
      </article>
      {/* Altura reservada: escolher uma frase não empurra o texto que a pessoa está lendo. */}
      <div className="flex min-h-13 shrink-0 flex-wrap items-center gap-x-2 gap-y-1 border-t border-borda px-3 py-2">
        {escolhida && texto ? (
          <>
            <BotaoDeCitar
              citar={citar}
              citacao={textoDaCitacao(d, texto)}
              aoCitar={() => setEscolhida(null)}
            />
            <Botao tamanho="pequeno" onClick={() => aoGrifar(escolhida)}>
              {grifos.includes(escolhida) ? 'Tirar o grifo' : 'Grifar'}
            </Botao>
            {citar.bloqueio && <p className="basis-full text-xs text-suave">{citar.bloqueio}</p>}
          </>
        ) : (
          <p className="text-xs text-suave">Clique numa frase para citar ou grifar.</p>
        )}
      </div>
    </>
  );
}

function BotaoDeCitar({
  citar: { rotulo, bloqueio, acao },
  citacao,
  aoCitar,
}: {
  citar: Citar;
  citacao: string;
  aoCitar?: () => void;
}) {
  return (
    <Botao
      tamanho="pequeno"
      estilo="primario"
      disabled={bloqueio !== null}
      onClick={() => {
        acao(citacao);
        aoCitar?.();
      }}
    >
      {rotulo}
    </Botao>
  );
}

function Grifos({
  caso,
  grifos,
  aoGrifar,
  citar,
  aoAbrir,
}: Dados & { aoAbrir: (documentoId: string) => void }) {
  const trechos = trechosGrifados(caso.autos, grifos);
  return (
    <>
      <h2 className="text-lg">Meus grifos</h2>
      {trechos.length === 0 ? (
        <p className="mt-2 text-sm text-suave">
          Abra um documento, clique numa frase e escolha “Grifar”. Ela fica guardada aqui, pronta para citar.
        </p>
      ) : (
        citar.bloqueio && <p className="mt-1 text-xs text-suave">{citar.bloqueio}</p>
      )}
      <ul className="mt-3 space-y-3">
        {trechos.map(({ id, documento, texto }) => (
          <li key={id} className="border-l-[3px] border-[#ead98c] pl-3">
            <p className="text-[0.9375rem] leading-snug">{texto}</p>
            <button
              type="button"
              className={classes(LINK, 'mt-0.5 text-xs')}
              onClick={() => aoAbrir(documento.id)}
            >
              {documento.tituloCurto}
            </button>
            <p className="mt-1.5 flex flex-wrap gap-2">
              <BotaoDeCitar citar={citar} citacao={textoDaCitacao(documento, texto)} />
              <Botao tamanho="pequeno" onClick={() => aoGrifar(id)}>
                Tirar o grifo
              </Botao>
            </p>
          </li>
        ))}
      </ul>
    </>
  );
}

/** A linha do tempo na vertical: na coluna, é o que cabe sem rolar para o lado. */
function Horarios({
  caso,
  lidos,
  aoAbrir,
}: {
  caso: CasoDoAluno;
  lidos: string[];
  aoAbrir: (documentoId: string) => void;
}) {
  const pontos = linhaDoTempo(caso.autos, lidos);
  // Só escreve o dia quando há mais de um.
  const variosDias = new Set(pontos.map((p) => p.dia)).size > 1;
  return (
    <>
      <h2 className="text-lg">Linha do tempo</h2>
      <p className="mt-1 text-xs text-suave">
        {pontos.length > 0
          ? 'Os horários citados nos documentos que você abriu.'
          : 'Abra um documento, e os horários que ele cita aparecem aqui.'}
      </p>
      <ol className="mt-3 space-y-4 border-l-2 border-[#5a4526] pl-4">
        {pontos.map((p) => (
          <li
            key={p.quando}
            className="relative before:absolute before:top-1.5 before:-left-[1.4375rem] before:size-3 before:rounded-full before:border-2 before:border-painel before:bg-destaque"
          >
            <h3 className="text-lg leading-tight tabular-nums">
              {p.hora}
              {variosDias && <span className="ml-2 font-sans text-xs font-normal text-suave">{p.dia}</span>}
            </h3>
            <ul className="mt-1 space-y-2">
              {p.citacoes.map((c) => (
                <li key={`${c.documentoId}-${c.rotulo}`} className="text-sm leading-snug">
                  {c.texto}
                  <span className="block text-xs text-suave">
                    “{c.rotulo}” ·{' '}
                    <button type="button" className={LINK} onClick={() => aoAbrir(c.documentoId)}>
                      {c.tituloCurto}
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </>
  );
}
