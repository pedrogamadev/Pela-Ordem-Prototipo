import type { CasoDoAluno, FaseId } from '@pela-ordem/contracts';
import { RITO_PROTOTIPO } from '@pela-ordem/engine';
import { useEffect, useRef, useState } from 'react';
import { Cabecalho } from '../../Cabecalho.tsx';
import { BotaoDeSom } from '../../lib/BotaoDeSom.tsx';
import { mmss, NOME_DA_FASE, NOME_DO_NIVEL, numeroDoCaso } from '../../lib/formato.ts';
import { enderecoDaImagem, expressoesDe, type Papel } from '../../lib/personagens.ts';
import { Botao, classes, Etiqueta } from '../../lib/ui.tsx';
import { acoesPossiveis } from '../../sessao/acoes.ts';
import { itensDaAta } from '../../sessao/ata.ts';
import { avisoDaVez, cenaAtual } from '../../sessao/cena.ts';
import { ondeCitar } from '../../sessao/citacao.ts';
import {
  abrirAta,
  abrirAutos,
  CONSULTA_INICIAL,
  consultarPessoa,
  type Consulta as EstadoDaConsulta,
  figurasNosAutos,
} from '../../sessao/consulta.ts';
import { useLoja, useRelogios } from '../../sessao/usar-loja.ts';
import { AutosNaColuna } from '../autos/AutosNaColuna.tsx';
import { ControlesDaAbertura, Portas, useAbertura } from './Abertura.tsx';
import { Ata } from './Ata.tsx';
import { Cena } from './Cena.tsx';
import { Consulta } from './Consulta.tsx';
import { FaixaDaVez, useSomDaVez } from './FaixaDaVez.tsx';
import { PainelDeAcao } from './PainelDeAcao.tsx';
import { TextosNaoEnviados } from './TextoNaoEnviado.tsx';
import { Votacao } from './Votacao.tsx';

export function TelaDoPlenario() {
  const { abrindo, naPorta, entrar, eventos, estado } = useAbertura();
  const {
    caso,
    enviando,
    conexao,
    situacao,
    contestar,
    mostrarResultado,
    voltarParaEscolha,
    naoEnviados,
    dispensarNaoEnviado,
    lidos,
    marcarLido,
    grifos,
    alternarGrifo,
    noLimite,
    citar,
    focarCampo,
    pularAbertura,
  } = useLoja((s) => s);
  useExpressoesCarregadas(caso);
  const [consulta, setConsulta] = useState(CONSULTA_INICIAL);
  const coluna = useRef<HTMLDivElement>(null);
  const trocarDeAba = (aba: EstadoDaConsulta['aba']) =>
    setConsulta((c) => (aba === 'AUTOS' ? abrirAutos(c, estado.ultimoSeq) : abrirAta(c)));
  const levarFocoAosAutos = () =>
    // Depois do desenho: escondida, a aba não aceita o foco.
    requestAnimationFrame(() => coluna.current?.querySelector<HTMLElement>('[data-autos]')?.focus());
  useAtalhoDosAutos(() => {
    if (!caso) return;
    if (consulta.aba === 'AUTOS') {
      trocarDeAba('ATA');
      focarCampo();
    } else {
      trocarDeAba('AUTOS');
      levarFocoAosAutos();
    }
  });
  const acoes = acoesPossiveis(estado);
  const cena = cenaAtual(eventos, estado);
  const aviso = avisoDaVez(estado);
  useSomDaVez(aviso);
  const votando = estado.fase === 'QUESITOS' || estado.fase === 'ENCERRADA';
  const itens = itensDaAta(eventos);
  const novas =
    consulta.aba === 'ATA'
      ? 0
      : itens.filter((i) => i.tipo === 'LINHA' && i.seq > consulta.ataVistaAte).length;
  const consultas = Object.fromEntries(
    Object.entries(caso ? figurasNosAutos(caso) : {}).map(([figura, { pessoa, documentos }]) => [
      figura,
      {
        documentos,
        aoConsultar: () => {
          setConsulta((c) => consultarPessoa(abrirAutos(c, estado.ultimoSeq), pessoa));
          levarFocoAosAutos();
        },
      },
    ]),
  );
  const aoContestar = (seq: number, i: Parameters<typeof contestar>[1]) => void contestar(seq, i);

  if (conexao === 'PERDIDA')
    return (
      <FimSemVeredito
        titulo="Esta partida não existe mais"
        texto="O servidor foi reiniciado e as partidas ficam só na memória dele. Comece uma partida nova."
        aoVoltar={voltarParaEscolha}
      />
    );
  if (situacao?.situacao === 'INTERROMPIDA' || situacao?.situacao === 'ABANDONADA')
    return (
      <FimSemVeredito
        titulo={situacao.situacao === 'INTERROMPIDA' ? 'Partida interrompida' : 'Partida encerrada'}
        texto={situacao.mensagem ?? 'Você saiu desta partida.'}
        aoVoltar={voltarParaEscolha}
      />
    );

  const tela = (
    <div inert={naPorta} className="flex min-h-dvh flex-col lg:h-dvh">
      <Cabecalho
        titulo={
          caso && (
            <p className="leading-tight">
              <span className="block text-xs text-suave">{numeroDoCaso(caso.id)} · fictício</span>
              <span className="text-sm font-medium">{caso.titulo}</span>
            </p>
          )
        }
      >
        {conexao === 'RECONECTANDO' && (
          <span role="status">
            <Etiqueta tom="vermelho">Reconectando…</Etiqueta>
          </span>
        )}
        {caso && <Etiqueta tom="quente">Nível {NOME_DO_NIVEL[caso.nivel].toLowerCase()}</Etiqueta>}
        <Cronometro />
        <BotaoDeSom />
        {/* Depois do veredito não há do que sair: o resultado abre sozinho. */}
        {estado.fase !== 'ENCERRADA' && <SairDaPartida />}
      </Cabecalho>
      <Trilha fase={estado.fase} />

      <main className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] gap-4 px-6 py-3 baixa:py-1.5 lg:grid-cols-[minmax(0,1fr)_22.5rem]">
        <div className="min-h-0 max-lg:min-h-[26rem]">
          {votando ? (
            <Votacao eventos={eventos} casoId={caso?.id ?? null} aoTerminar={mostrarResultado} />
          ) : (
            <Cena
              cena={cena}
              caso={caso}
              acoes={acoes}
              pausada={estado.pausa !== null}
              travado={enviando}
              aoContestar={aoContestar}
              consultas={consultas}
            />
          )}
        </div>
        <div ref={coluna} className="flex min-h-0 flex-col">
          <Consulta
            aba={consulta.aba}
            aoTrocar={trocarDeAba}
            novas={novas}
            documentos={caso?.autos.length ?? 0}
            ata={
              <Ata
                itens={itens}
                pessoas={caso?.personagens}
                acoes={acoes}
                travado={enviando}
                aoContestar={aoContestar}
              />
            }
            autos={
              caso && (
                <AutosNaColuna
                  caso={caso}
                  lidos={lidos}
                  grifos={grifos}
                  consulta={consulta}
                  aoConsultar={setConsulta}
                  aoLer={marcarLido}
                  aoGrifar={alternarGrifo}
                  citar={{ ...ondeCitar(acoes, noLimite), acao: citar }}
                  aoSair={focarCampo}
                />
              )
            }
          />
        </div>
      </main>

      <FaixaDaVez aviso={aviso} falando={cena.falando}>
        {abrindo && !naPorta && <ControlesDaAbertura />}
      </FaixaDaVez>
      {!abrindo && (!votando || naoEnviados.length > 0) && (
        <footer className="grid shrink-0 grid-rows-[1fr] bg-topo motion-safe:animate-desdobrar">
          <div className="min-h-0 space-y-3 overflow-clip px-6 py-3 baixa:py-2">
            <TextosNaoEnviados textos={naoEnviados} aoDispensar={dispensarNaoEnviado} />
            <PainelDeAcao acoes={acoes} caso={caso} />
          </div>
        </footer>
      )}
    </div>
  );
  return (
    <>
      {tela}
      {naPorta && <Portas caso={caso} aoEntrar={entrar} aoPular={pularAbertura} />}
    </>
  );
}

/** Alt+A, sem Ctrl: no teclado brasileiro, o AltGr chega como Ctrl+Alt. */
function useAtalhoDosAutos(alternar: () => void) {
  const atual = useRef(alternar);
  useEffect(() => {
    atual.current = alternar;
  });
  useEffect(() => {
    const aoTeclar = (e: globalThis.KeyboardEvent) => {
      if (e.code !== 'KeyA' || !e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
      e.preventDefault();
      atual.current();
    };
    document.addEventListener('keydown', aoTeclar);
    return () => document.removeEventListener('keydown', aoTeclar);
  }, []);
}

/** Quem muda de rosto tem as expressões baixadas já na entrada, para a primeira troca não piscar. */
function useExpressoesCarregadas(caso: CasoDoAluno | null) {
  // Guardadas enquanto a tela existir: sem referência, o navegador pode soltar a imagem antes do uso.
  const guardadas = useRef<HTMLImageElement[]>([]);
  useEffect(() => {
    if (!caso) return;
    const { promotor, testemunha } = caso.personagens;
    const papeis: Papel[] = [{ promotor: promotor.id }, { testemunha: testemunha.id }];
    guardadas.current = papeis.flatMap((papel) =>
      expressoesDe(papel).map((emocao) => {
        const imagem = new Image();
        imagem.src = enderecoDaImagem(caso.id, papel, emocao);
        return imagem;
      }),
    );
  }, [caso]);
}

const PRESSA_MS = 30_000;

function Cronometro() {
  const { fase } = useRelogios();
  const faseAtual = useLoja((s) => s.estado.fase);
  if (!fase || !faseAtual) return null;
  return (
    <p role="timer" className="flex items-baseline gap-2 rounded-lg border border-borda px-3 py-0.5">
      <strong
        className={classes(
          'font-serif text-xl tabular-nums',
          fase.parado ? 'text-suave' : fase.restanteMs < PRESSA_MS && 'text-alerta',
        )}
      >
        {mmss(fase.restanteMs)}
      </strong>
      <span className="text-xs text-suave">
        {fase.parado ? 'parado' : `da ${NOME_DA_FASE[faseAtual].toLowerCase()}`}
      </span>
    </p>
  );
}

function Trilha({ fase }: { fase: FaseId | null }) {
  const promotor = useLoja((s) => s.caso?.personagens.promotor);
  const quemFala: Partial<Record<string, string>> = {
    ...(promotor && { ACUSACAO: ` · ${promotor.cargo.toLowerCase()}` }),
    DEFESA: ' · você',
  };
  const fases = RITO_PROTOTIPO.fases.filter((f) => f.ligada);
  const atual = fase === 'ENCERRADA' ? fases.length - 1 : fases.findIndex((f) => f.id === fase);
  return (
    <nav aria-label="Fases da sessão" className="shrink-0 border-b border-borda px-6 py-1.5 baixa:py-1">
      <ol className="flex flex-wrap gap-1.5 text-[0.8125rem]">
        {fases.map((f, i) => (
          <li
            key={f.id}
            aria-current={i === atual ? 'step' : undefined}
            className={classes(
              'rounded-md border px-2.5 py-0.5',
              i === atual && 'border-destaque bg-destaque font-semibold text-tinta',
              i < atual && 'border-transparent text-suave',
              i > atual && 'border-dashed border-[#465061] text-texto',
            )}
          >
            {NOME_DA_FASE[f.id]}
            {quemFala[f.id]}
          </li>
        ))}
      </ol>
    </nav>
  );
}

function SairDaPartida() {
  const sairDaPartida = useLoja((s) => s.sairDaPartida);
  const dialogo = useRef<HTMLDialogElement>(null);
  return (
    <>
      <Botao tamanho="pequeno" onClick={() => dialogo.current?.showModal()}>
        Sair da partida
      </Botao>
      <dialog
        ref={dialogo}
        aria-labelledby="sair-titulo"
        className="m-auto max-w-md rounded-2xl border border-borda bg-painel p-6 text-texto"
      >
        <h2 id="sair-titulo" className="text-xl">
          Sair da partida?
        </h2>
        <p className="mt-2 text-suave">
          A partida termina agora, sem veredito, e não dá para voltar a ela. Enquanto você decide, o relógio
          continua correndo.
        </p>
        <div className="mt-5 flex justify-end gap-3">
          <Botao onClick={() => dialogo.current?.close()}>Continuar jogando</Botao>
          <Botao estilo="contorno" onClick={() => void sairDaPartida()}>
            Sair da partida
          </Botao>
        </div>
      </dialog>
    </>
  );
}

function FimSemVeredito({
  titulo,
  texto,
  aoVoltar,
}: {
  titulo: string;
  texto: string;
  aoVoltar: () => void;
}) {
  return (
    <>
      <Cabecalho />
      <main className="mx-auto mt-24 max-w-lg px-6 text-center">
        <h1 className="text-3xl">{titulo}</h1>
        <p role="alert" className="mt-3 text-suave">
          {texto}
        </p>
        <Botao estilo="primario" className="mt-6" onClick={aoVoltar}>
          Voltar ao início
        </Botao>
      </main>
    </>
  );
}
