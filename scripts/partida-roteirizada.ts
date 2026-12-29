import { readFileSync } from 'node:fs';
import { type CasePack, type EventoInterno, NivelSchema, VereditoSchema } from '@pela-ordem/contracts';
import type { Estado } from '@pela-ordem/engine';
import { z } from 'zod';
import type { AvaliacaoDaPartida } from '../apps/api/src/agentes/avaliador.ts';
import type { VotacaoDosJurados } from '../apps/api/src/agentes/jurados.ts';
import type { LlmPorta } from '../apps/api/src/llm/porta.ts';
import { Partida } from '../apps/api/src/orquestrador/partida.ts';
import type { Relogio } from '../apps/api/src/orquestrador/relogio.ts';

export const CASO_PADRAO = '01-bar-da-esquina';

export const RoteiroDePartidaSchema = z.object({
  descricao: z.string(),
  /** Pasta em cases/. */
  caso: z.string().default(CASO_PADRAO),
  nivel: NivelSchema,
  semente: z.number().int(),
  perguntas: z.array(z.string()),
  intervencoes: z.array(
    z.object({
      /** Dispara na linha da frase plantada por um marcador, ou na n-ésima linha do promotor (1 = a primeira). */
      quando: z.union([
        z.object({ marcador: z.string() }),
        z.object({ linhaDoPromotor: z.number().int().positive() }),
      ]),
      tipo: z.enum(['PELA_ORDEM', 'PROTESTO_EM_ATA']),
      texto: z.string().min(1),
      /** Do começo da linha até o pedido, no relógio do jogo. */
      reacaoSegundos: z.number().nonnegative().default(0),
      /** Do pedido até a explicação. */
      fundamentacaoSegundos: z.number().nonnegative().default(0),
    }),
  ),
  defesa: z.array(z.string().min(1)),
  esperado: z.object({ veredito: VereditoSchema, pontos: z.number().int() }),
});
export type RoteiroDePartida = z.infer<typeof RoteiroDePartidaSchema>;

export function lerRoteiro(caminho: string): RoteiroDePartida {
  return RoteiroDePartidaSchema.parse(JSON.parse(readFileSync(caminho, 'utf8')));
}

export type OpcoesJogo = {
  caso: CasePack;
  casoHash: string;
  llm: LlmPorta;
  relogio: Relogio;
  sessaoId: string;
  aoEvento?: (ev: EventoInterno, estado: Estado) => void;
  aoAviso?: (m: string) => void;
  /**
   * Até onde jogar. 'antes-da-acusacao' devolve a ata no ponto em que o promotor é chamado;
   * 'antes-dos-quesitos', no ponto em que os jurados são chamados.
   */
  ate?: 'antes-da-acusacao' | 'antes-dos-quesitos' | 'veredito' | 'avaliacao';
};

export type ResultadoJogo = {
  partida: Partida;
  votacao?: VotacaoDosJurados;
  avaliacao?: AvaliacaoDaPartida;
};

/** Joga uma partida inteira seguindo o roteiro, com o relógio que vier (virtual nos testes e evals). */
export async function jogarRoteiro(roteiro: RoteiroDePartida, o: OpcoesJogo): Promise<ResultadoJogo> {
  const ate = o.ate ?? 'avaliacao';
  const pendentes = [...roteiro.intervencoes];
  const marcadorDoItem = new Map(o.caso.roteiro.map((r) => [r.id, r.marcador]));
  let linhasDoPromotor = 0;
  let partida: Partida;
  const apos = (segundos: number, fn: () => void) =>
    o.relogio.agendar(o.relogio.agora() + segundos * 1_000, fn);
  const aoEvento = (ev: EventoInterno, estado: Estado) => {
    o.aoEvento?.(ev, estado);
    if (ev.tipo !== 'SEGMENTO_FALADO' || ev.autor !== 'PROMOTOR') return;
    linhasDoPromotor++;
    const marcador = ev.alegacoes
      .map((a) => (a.armadilhaId ? marcadorDoItem.get(a.armadilhaId) : undefined))
      .find(Boolean);
    const i = pendentes.findIndex((p) =>
      'marcador' in p.quando ? p.quando.marcador === marcador : p.quando.linhaDoPromotor === linhasDoPromotor,
    );
    if (i < 0) return;
    const [intervencao] = pendentes.splice(i, 1);
    if (!intervencao) return;
    // Pelo relógio do jogo, e sempre fora do comando em curso.
    apos(intervencao.reacaoSegundos, () => {
      const pedido = partida.pedirIntervencao(intervencao.tipo, ev.seq);
      if (!pedido.ok) {
        o.aoAviso?.(`intervenção recusada: ${pedido.erro.mensagem}`);
        return;
      }
      apos(intervencao.fundamentacaoSegundos, () => {
        const r = partida.fundamentarIntervencao(pedido.pedidoSeq, intervencao.texto);
        if (!r.ok) o.aoAviso?.(`fundamentação recusada: ${r.erro.mensagem}`);
      });
    });
  };
  partida = new Partida({
    caso: o.caso,
    casoHash: o.casoHash,
    nivel: roteiro.nivel,
    semente: roteiro.semente,
    sessaoId: o.sessaoId,
    llm: o.llm,
    relogio: o.relogio,
    aoEvento,
    ...(o.aoAviso ? { aoAviso: o.aoAviso } : {}),
  });
  partida.iniciar();
  for (const pergunta of roteiro.perguntas) {
    if (partida.estado.fase !== 'INQUIRICAO') break;
    const r = await partida.perguntar(pergunta);
    if (!r.ok) o.aoAviso?.(`pergunta recusada: ${r.erro.mensagem}`);
  }
  if (partida.estado.fase === 'INQUIRICAO') partida.encerrarInquiricao();
  if (ate === 'antes-da-acusacao') return { partida };
  await partida.acusacao();
  for (const fala of roteiro.defesa) {
    if (partida.estado.fase !== 'DEFESA') break;
    const r = partida.falar(fala);
    if (!r.ok) o.aoAviso?.(`fala recusada: ${r.erro.mensagem}`);
    await o.relogio.esperar(1_000);
  }
  if (partida.estado.fase === 'DEFESA') partida.encerrarDefesa();
  if (ate === 'antes-dos-quesitos') return { partida };
  const votacao = await partida.quesitos();
  if (ate === 'veredito') return { partida, votacao };
  const avaliacao = await partida.avaliar();
  return { partida, votacao, avaliacao };
}
