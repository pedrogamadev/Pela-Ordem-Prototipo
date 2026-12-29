import type { PartidaNoPainel } from '@pela-ordem/contracts/painel';
import { type Estado, RITO_PROTOTIPO } from '@pela-ordem/engine';
import { mmss, NOME_DA_FASE, NOME_DO_NIVEL, numeroDoCaso } from '../lib/formato.ts';
import { type ConexaoDoPainel, painelHttp } from '../lib/painel-http.ts';
import { Botao, classes, Etiqueta, Recusa, type Tom } from '../lib/ui.tsx';
import { horaDoJogo, relogios } from '../sessao/cronometro.ts';
import { NOME_DO_PARTICIPANTE } from './derivar.ts';
import { SeletorDeIa } from './pecas.tsx';
import { type Executar, type RetratoRecebido, useAgora } from './usar-painel.ts';

const CONEXAO: Record<ConexaoDoPainel, { texto: string; cor: string }> = {
  CONECTANDO: { texto: 'conectando…', cor: 'bg-destaque' },
  AO_VIVO: { texto: 'ao vivo', cor: 'bg-positivo' },
  CAIU: { texto: 'sem servidor: tentando de novo', cor: 'bg-alerta' },
};

export function situacaoDaPartida(p: PartidaNoPainel): { texto: string; tom: Tom } {
  switch (p.situacao?.situacao) {
    case 'AVALIACAO_PRONTA':
      return { texto: 'terminou', tom: 'verde' };
    case 'INTERROMPIDA':
      return { texto: 'interrompida', tom: 'vermelho' };
    case 'ABANDONADA':
      return { texto: 'abandonada', tom: 'neutro' };
    default:
      return p.jogoConectado
        ? { texto: 'jogo conectado', tom: 'verde' }
        : { texto: 'jogo fechado', tom: 'amarelo' };
  }
}

export function Topo({
  retrato,
  estado,
  conexao,
  erro,
  executar,
  endereco,
}: {
  retrato: RetratoRecebido | null;
  estado: Estado;
  conexao: ConexaoDoPainel;
  erro: string | null;
  executar: Executar;
  /** De qual servidor é este painel: pode haver mais de um aberto. */
  endereco: string;
}) {
  const partida = retrato?.partida;
  const preparando = retrato?.preparando;
  const situacao = partida && situacaoDaPartida(partida);
  const emJogo = partida?.situacao === null && estado.status === 'EM_ANDAMENTO';
  const impedimentos = retrato?.ia.impedimentos ?? [];
  return (
    <header className="shrink-0 border-b border-borda bg-topo">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-5 py-2.5">
        <h1 className="text-xl">
          Pela <span className="text-destaque">Ordem</span>
          <span className="ml-2 font-sans text-sm font-medium text-suave">painel técnico</span>
        </h1>
        <p role="status" className="flex items-center gap-2 text-sm text-suave">
          <span aria-hidden className={classes('size-2 rounded-full', CONEXAO[conexao].cor)} />
          {CONEXAO[conexao].texto}
        </p>
        {partida && situacao && (
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-medium">
              {numeroDoCaso(partida.casoId)}: {partida.titulo}
            </span>
            <Etiqueta tom="quente">{NOME_DO_NIVEL[partida.nivel]}</Etiqueta>
            <Etiqueta tom={situacao.tom}>{situacao.texto}</Etiqueta>
          </p>
        )}
        {preparando && (
          <Etiqueta tom="azul">
            Antes do plenário: {numeroDoCaso(preparando.casoId)}, {NOME_DO_NIVEL[preparando.nivel]}
          </Etiqueta>
        )}
        {retrato && (
          <fieldset disabled={conexao === 'CAIU'} className="ml-auto flex items-center gap-3">
            <span className="text-sm text-suave">
              {retrato.ia.resumo === 'mista' ? 'IA: cada papel na sua' : 'IA de todos os papéis'}
            </span>
            <SeletorDeIa
              grande
              rotulo="IA de todos os papéis"
              modo={retrato.ia.resumo}
              impedido={impedimentos.length > 0 ? impedimentos.join('\n') : null}
              aoTrocar={(modo) => void executar(() => painelHttp.trocarIa({ modo }))}
            />
          </fieldset>
        )}
      </div>
      {retrato && partida && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-borda px-5 py-2">
          <Trilha estado={estado} retrato={retrato} />
          <Botao
            tamanho="pequeno"
            className="ml-auto"
            disabled={!emJogo || conexao === 'CAIU'}
            title="Encerra a fala de quem está com a palavra. As próximas chamadas usam a IA escolhida."
            onClick={() => void executar(() => painelHttp.pular({ sessaoId: partida.id }))}
          >
            Pular fase
          </Botao>
        </div>
      )}
      {conexao === 'CAIU' && (
        <p role="alert" className="bg-[#45211d] px-5 py-2 text-sm font-medium text-[#f2a593]">
          Este painel perdeu o servidor de {endereco}. O que aparece abaixo é de antes da queda, e os botões
          não funcionam. Se o jogo está aberto em outro endereço, abra /painel nele.
        </p>
      )}
      {(erro || impedimentos.length > 0) && (
        <div className="flex flex-col gap-1 border-t border-borda px-5 py-2">
          {erro && <Recusa>{erro}</Recusa>}
          {impedimentos.length > 0 && (
            <p className="text-sm text-suave">IA real desligada: {impedimentos.join('; ')}.</p>
          )}
        </div>
      )}
    </header>
  );
}

function Trilha({ estado, retrato }: { estado: Estado; retrato: RetratoRecebido }) {
  const agora = useAgora();
  const r = relogios(estado, horaDoJogo({ ...retrato.hora, recebidaEm: retrato.recebidoEm }, agora));
  const encerrada = estado.status === 'ENCERRADA';
  const contagens = [
    r.explicacao && `explicação ${mmss(r.explicacao.restanteMs)}`,
    r.ultimaContestacao && `última contestação ${mmss(r.ultimaContestacao.restanteMs)}`,
  ].filter(Boolean);
  return (
    <>
      <ol className="flex flex-wrap items-center gap-1.5 text-sm">
        {RITO_PROTOTIPO.fases
          .filter((f) => f.ligada)
          .map((f) => {
            const atual = f.id === estado.fase;
            const passou = !atual && estado.fasesOcorridas.includes(f.id);
            return (
              <li
                key={f.id}
                aria-current={atual ? 'step' : undefined}
                className={classes(
                  'flex items-center gap-2 rounded-lg px-2.5 py-1',
                  atual ? 'bg-destaque font-semibold text-tinta' : passou ? 'text-texto' : 'text-suave/70',
                )}
              >
                {passou && <span aria-hidden>✓</span>}
                {NOME_DA_FASE[f.id]}
                {atual && r.fase && (
                  <span className="tabular-nums">
                    {mmss(r.fase.restanteMs)}
                    {r.fase.parado && ' (parado)'}
                  </span>
                )}
              </li>
            );
          })}
      </ol>
      <p className="text-sm text-suave">
        {encerrada
          ? `Veredito: ${estado.veredito === 'ABSOLVIDO' ? 'absolvido' : 'condenado'}`
          : estado.comAPalavra && `Palavra: ${NOME_DO_PARTICIPANTE[estado.comAPalavra]}`}
        {contagens.length > 0 && (
          <span className="ml-3 font-medium text-destaque tabular-nums">{contagens.join(' · ')}</span>
        )}
        {retrato.hora.velocidade !== 1 && (
          <span className="ml-3">relógio {retrato.hora.velocidade}x mais rápido</span>
        )}
      </p>
    </>
  );
}
