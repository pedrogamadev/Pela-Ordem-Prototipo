import type { CasoDoAluno } from '@pela-ordem/contracts';
import { RITO_PROTOTIPO } from '@pela-ordem/engine';
import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Cabecalho } from '../../Cabecalho.tsx';
import { mmss, NOME_DA_FASE, NOME_DO_NIVEL, numeroDoCaso } from '../../lib/formato.ts';
import { enderecoDaImagem, expressoesDe, type Papel } from '../../lib/personagens.ts';
import { Botao, classes, Etiqueta } from '../../lib/ui.tsx';
import { acoesPossiveis } from '../../sessao/acoes.ts';
import { itensDaAta } from '../../sessao/ata.ts';
import { avisoDaVez, cenaAtual } from '../../sessao/cena.ts';
import { useLoja, useRelogios } from '../../sessao/usar-loja.ts';
import { LeitorDeAutos } from '../autos/LeitorDeAutos.tsx';
import { Ata } from './Ata.tsx';
import { Cena } from './Cena.tsx';
import { PainelDeAcao } from './PainelDeAcao.tsx';
import { TextosNaoEnviados } from './TextoNaoEnviado.tsx';
import { Votacao } from './Votacao.tsx';

export function TelaDoPlenario() {
  const {
    estado,
    eventos,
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
  } = useLoja((s) => s);
  useExpressoesCarregadas(caso);
  const [autosAbertos, setAutosAbertos] = useState(false);
  const fecharAutos = useCallback(() => setAutosAbertos(false), []);
  const acoes = acoesPossiveis(estado);
  const aviso = avisoDaVez(estado);
  const votando = estado.fase === 'QUESITOS' || estado.fase === 'ENCERRADA';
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

  return (
    <div className="flex min-h-dvh flex-col lg:h-dvh">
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
        {/* Depois do veredito não há do que sair: o resultado abre sozinho. */}
        {estado.fase !== 'ENCERRADA' && <SairDaPartida />}
      </Cabecalho>
      <Trilha />
      <p
        role="status"
        className="flex shrink-0 items-center gap-2.5 border-b border-borda-quente bg-faixa px-6 py-1.5 text-sm baixa:py-1 text-[#f0dcbc]"
      >
        <span
          aria-hidden
          className={classes('size-2 shrink-0 rounded-full', aviso.minhaVez ? 'bg-positivo' : 'bg-alerta')}
        />
        {aviso.texto}
      </p>

      <main className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] gap-4 px-6 py-3 baixa:py-1.5 lg:grid-cols-[minmax(0,1fr)_22.5rem]">
        <div className="relative min-h-0 max-lg:min-h-[26rem]">
          {votando ? (
            <Votacao eventos={eventos} casoId={caso?.id ?? null} aoTerminar={mostrarResultado} />
          ) : (
            <Cena
              cena={cenaAtual(eventos, estado)}
              caso={caso}
              acoes={acoes}
              pausada={estado.pausa !== null}
              travado={enviando}
              aoContestar={aoContestar}
            />
          )}
          {caso && autosAbertos && (
            <PainelDeAutos aoFechar={fecharAutos}>
              <LeitorDeAutos caso={caso} lidos={lidos} aoLer={marcarLido} compacto />
            </PainelDeAutos>
          )}
        </div>
        <div className="flex min-h-0 flex-col gap-2">
          <Ata itens={itensDaAta(eventos)} acoes={acoes} travado={enviando} aoContestar={aoContestar} />
          {caso && (
            <Botao
              tamanho="pequeno"
              className="py-2"
              aria-expanded={autosAbertos}
              onClick={() => setAutosAbertos(!autosAbertos)}
            >
              {autosAbertos ? 'Fechar os autos' : `Consultar os autos · ${caso.autos.length} documentos`}
            </Botao>
          )}
        </div>
      </main>

      {(!votando || naoEnviados.length > 0) && (
        <footer className="shrink-0 space-y-3 border-t border-borda bg-topo px-6 py-3 baixa:py-2">
          <TextosNaoEnviados textos={naoEnviados} aoDispensar={dispensarNaoEnviado} />
          <PainelDeAcao acoes={acoes} caso={caso} />
        </footer>
      )}
    </div>
  );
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

const QUEM_FALA: Partial<Record<string, string>> = { ACUSACAO: ' · promotor', DEFESA: ' · você' };

function Trilha() {
  const fase = useLoja((s) => s.estado.fase);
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
            {QUEM_FALA[f.id]}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** Por cima da cena, sem bloquear a ata nem o rodapé: a partida continua e dá para contestar lendo. */
function PainelDeAutos({ aoFechar, children }: { aoFechar: () => void; children: ReactNode }) {
  const painel = useRef<HTMLDialogElement>(null);
  // Layout: na saída, o painel ainda está no documento e dá para saber se o foco era dele.
  useLayoutEffect(() => {
    const el = painel.current;
    if (!el) return;
    const antes = document.activeElement;
    el.show();
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') aoFechar();
    };
    document.addEventListener('keydown', aoTeclar);
    return () => {
      document.removeEventListener('keydown', aoTeclar);
      // Só devolve o foco se ele estava aqui: na intervenção, o campo da explicação já o pegou.
      if (el.contains(document.activeElement) && antes instanceof HTMLElement) antes.focus();
    };
  }, [aoFechar]);
  return (
    <dialog
      ref={painel}
      aria-label="Autos do processo"
      className="absolute inset-0 z-10 m-0 h-full max-h-none w-full max-w-none flex-col gap-3 rounded-2xl border border-destaque bg-fundo p-4 text-texto open:flex"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-xl">Autos</h2>
        <Botao tamanho="pequeno" onClick={aoFechar}>
          Fechar <span aria-hidden>✕</span>
        </Botao>
      </div>
      {children}
    </dialog>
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
