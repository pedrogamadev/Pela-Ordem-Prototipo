import type { IncomingMessage, ServerResponse } from 'node:http';
import type { PedidoDeSessao } from '@pela-ordem/contracts';
import {
  type AndamentoDoPainel,
  type ChamadaDoPainel,
  type ConteudoDaChamada,
  PapelDaIaSchema,
  type PartidaNoPainel,
  PuloDeFaseSchema,
  type RetratoDoPainel,
  SimulacaoDeFalhaSchema,
  TrocaDeIaSchema,
} from '@pela-ordem/contracts/painel';
import type { z } from 'zod';
import { itensDoRoteiro } from '../../apps/api/src/agentes/contexto.ts';
import { pontosPossiveis } from '../../apps/api/src/casos/visao-do-aluno.ts';
import type { LlmAlternavel } from '../../apps/api/src/llm/fabrica.ts';
import type { HistoricoDeCusto } from '../../apps/api/src/llm/historico.ts';
import type { PerfilId } from '../../apps/api/src/llm/porta.ts';
import { type AndamentoLlm, foiCortada, type LlmCall } from '../../apps/api/src/llm/registro.ts';
import type { Relogio } from '../../apps/api/src/orquestrador/relogio.ts';
import { abrirSse, ErroHttp, escrever, lerJson, responder } from '../http-local.ts';
import type { Sessao } from '../servidor-local.ts';

/**
 * Painel técnico: acompanha a partida aberta no jogo e troca a IA de cada papel. Mostra custo, prompts e o
 * gabarito, então só existe no servidor local e só quando `pnpm tela` o liga.
 */
export type OpcoesDoPainel = Pick<
  LlmAlternavel<PerfilId>,
  'llm' | 'registro' | 'interruptor' | 'fake' | 'resolver' | 'orcamento'
> & { historico: HistoricoDeCusto };

type Jogo = {
  sessoes: ReadonlyMap<string, Sessao>;
  /** O caso que o jogo abriu e ainda não levou ao plenário. */
  preparando: () => PedidoDeSessao | null;
  /** Encerra a fase em curso ou lança o ErroHttp com o motivo. */
  pularFase: (s: Sessao) => void;
  relogio: Relogio;
  velocidade: number;
};

export type Painel = {
  /** Algo mudou: quem está com o painel aberto recebe um retrato novo. */
  mudou: () => void;
  /** As rotas depois de /painel/. */
  atender: (req: IncomingMessage, res: ServerResponse, partes: string[]) => Promise<void>;
};

/** Junta as mudanças que chegam em rajada (um comando gera vários eventos) num envio só. */
const AGRUPAR_MS = 50;
/**
 * Sem novidade, o retrato vai mesmo assim: acerta o cronômetro e mostra que a conexão está viva. É mais curto que o
 * do jogo porque a tela do painel desiste depois de 12 s de silêncio (apps/web/src/lib/painel-http.ts).
 */
const INTERVALO_MS = 5_000;
const DIAS_NO_PAINEL = 7;

function daChamada(c: LlmCall): ChamadaDoPainel {
  return {
    id: c.id,
    papel: c.perfil,
    modelo: `${c.provedor}:${c.modelo}`,
    promptVersao: c.promptVersao,
    situacao: foiCortada(c) ? 'CORTADA' : c.sucesso ? 'OK' : 'FALHOU',
    tentativa: c.tentativa,
    reserva: c.reserva ?? false,
    criadoEm: c.criadoEm,
    latenciaMs: c.latenciaMs,
    ...(c.latenciaPrimeiroTokenMs === undefined ? {} : { primeiroTextoMs: c.latenciaPrimeiroTokenMs }),
    ...(c.segmentosValidos === undefined
      ? {}
      : { linhas: { validas: c.segmentosValidos, invalidas: c.linhasInvalidas ?? 0 } }),
    tokens: {
      entrada: c.tokensEntrada,
      saida: c.tokensSaida,
      cacheLeitura: c.tokensCacheLeitura,
      cacheEscrita: c.tokensCacheEscrita,
    },
    usoParcial: c.usoParcial ?? false,
    custoUsd: c.custoUsd,
    ...(c.erro ? { erro: c.erro } : {}),
    desvios: c.desvios,
  };
}

const doAndamento = ({ perfil, sessaoId: _, ...a }: AndamentoLlm): AndamentoDoPainel => ({
  ...a,
  papel: perfil,
});

export function criarPainel(o: OpcoesDoPainel, jogo: Jogo): Painel {
  const conexoes = new Set<ServerResponse>();
  let agendado = false;

  const seguida = (): Sessao | undefined => {
    const todas = [...jogo.sessoes.values()];
    return todas.findLast((s) => s.conexoes.size > 0) ?? todas.at(-1);
  };

  const daPartida = (s: Sessao): PartidaNoPainel => {
    const { caso } = s.carregado;
    return {
      id: s.id,
      casoId: caso.ficha.id,
      titulo: caso.ficha.titulo,
      nivel: s.nivel,
      jogoConectado: s.conexoes.size > 0,
      situacao: s.situacao,
      pontosPossiveis: pontosPossiveis(caso, s.nivel),
      maxChamadas: o.llm.maxChamadasPorSessao,
      ata: s.partida.ata,
      gabarito: itensDoRoteiro(caso, s.nivel, 'ACUSACAO').map((i) => ({
        id: i.id,
        marcador: i.marcador,
        tipo: i.tipo,
        falaRoteirizada: i.falaRoteirizada,
        instrumentoCorreto: i.instrumentoCorreto,
        reacaoEsperada: i.reacaoEsperada,
        ...(i.baseLegal ? { baseLegal: i.baseLegal } : {}),
      })),
      jurados: caso.jurados.map(({ id, nome }) => ({ id, nome })),
      chamadas: o.registro.daSessao(s.id).map(daChamada),
      emAndamento: [...o.registro.emAndamento.values()].filter((a) => a.sessaoId === s.id).map(doAndamento),
      problemas: s.problemas,
    };
  };

  const retrato = (): RetratoDoPainel => {
    const s = seguida();
    const preparando = jogo.preparando();
    const nivel = s?.nivel ?? preparando?.nivel ?? 'MEDIO';
    return {
      em: Date.now(),
      hora: { agora: jogo.relogio.agora(), velocidade: jogo.velocidade },
      ia: {
        resumo: o.interruptor.resumo,
        impedimentos: [...o.interruptor.impedimentos],
        papeis: PapelDaIaSchema.options.map((papel) => ({
          papel,
          modo: o.interruptor.modoDe(papel),
          modelo: o.resolver(papel, nivel).modelo,
          falhas: o.fake.falhasProgramadas
            .filter((f) => f.modelo === papel)
            .map((f) => ({ tipo: f.tipo, fixa: f.fixa ?? false })),
        })),
      },
      custo: { limiteDoDiaUsd: o.orcamento.limiteUsd, dias: o.historico.porDia(DIAS_NO_PAINEL) },
      preparando,
      partida: s ? daPartida(s) : null,
    };
  };

  const enviar = () => {
    agendado = false;
    if (conexoes.size === 0) return;
    const r = retrato();
    for (const c of conexoes) escrever(c, 'retrato', r);
  };

  const mudou = () => {
    if (agendado || conexoes.size === 0) return;
    agendado = true;
    setTimeout(enviar, AGRUPAR_MS);
  };
  o.registro.aoMudar = mudou;

  const acompanhar = (res: ServerResponse) => {
    abrirSse(res);
    escrever(res, 'retrato', retrato());
    const batida = setInterval(() => escrever(res, 'retrato', retrato()), INTERVALO_MS);
    conexoes.add(res);
    res.on('close', () => {
      clearInterval(batida);
      conexoes.delete(res);
    });
  };

  const conteudo = (id: string): ConteudoDaChamada => {
    const c = o.registro.conteudoDe(id);
    if (!c)
      throw new ErroHttp(404, 'CHAMADA_NAO_ENCONTRADA', 'O texto desta chamada não está mais na memória.');
    const { modelo: _m, temperatura: _t, ...pedido } = c.pedido;
    return { ...pedido, resposta: c.resposta };
  };

  const ler = async <S extends z.ZodType>(req: IncomingMessage, schema: S): Promise<z.infer<S>> => {
    const r = schema.safeParse(await lerJson(req));
    if (!r.success) throw new ErroHttp(400, 'PEDIDO_INVALIDO', 'O painel enviou um pedido que não é válido.');
    return r.data;
  };

  const trocarIa = async (req: IncomingMessage) => {
    const { modo, papel } = await ler(req, TrocaDeIaSchema);
    if (modo === 'real' && o.interruptor.impedimentos.length > 0)
      throw new ErroHttp(409, 'IA_REAL_INDISPONIVEL', o.interruptor.impedimentos.join('; '));
    o.interruptor.trocar(modo, papel);
    // A falha é da IA gravada: deixá-la armada num papel real só confundiria na volta.
    if (modo === 'real') for (const p of papel ? [papel] : PapelDaIaSchema.options) o.fake.limparFalhas(p);
  };

  const simularFalha = async (req: IncomingMessage) => {
    const { papel, falha } = await ler(req, SimulacaoDeFalhaSchema);
    if (falha && o.interruptor.modoDe(papel) === 'real')
      throw new ErroHttp(409, 'SO_NA_GRAVADA', 'Só dá para simular falha num papel com a IA gravada.');
    o.fake.limparFalhas(papel);
    if (falha) o.fake.programarFalha({ modelo: papel, ...falha });
  };

  const pular = async (req: IncomingMessage) => {
    const s = jogo.sessoes.get((await ler(req, PuloDeFaseSchema)).sessaoId);
    if (!s) throw new ErroHttp(404, 'SESSAO_NAO_ENCONTRADA', 'Esta partida não existe mais no servidor.');
    jogo.pularFase(s);
  };

  const COMANDOS: Record<string, (req: IncomingMessage) => Promise<void>> = {
    ia: trocarIa,
    falhas: simularFalha,
    pular,
  };

  return {
    mudou,
    async atender(req, res, [recurso = '', id, ...resto]) {
      const comando = COMANDOS[recurso];
      if (req.method === 'GET' && recurso === 'eventos' && id === undefined) return acompanhar(res);
      if (req.method === 'GET' && recurso === 'chamadas' && id !== undefined && resto.length === 0)
        return responder(res, 200, conteudo(id));
      if (req.method !== 'POST' || !comando || id !== undefined)
        throw new ErroHttp(404, 'ROTA_NAO_ENCONTRADA', 'Rota não encontrada.');
      await comando(req);
      mudou();
      responder(res, 204);
    },
  };
}
