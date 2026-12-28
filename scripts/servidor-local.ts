/**
 * PROVISÓRIO. Servidor HTTP em memória que alimenta a tela na máquina local, até a API do M5 existir.
 * As rotas são um subconjunto do contrato do M5 (packages/contracts/src/http.ts). Sem banco, sem login.
 */
import { randomUUID } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  ComandoDoAlunoSchema,
  type ErroHttp as CorpoDeErro,
  type EventoInterno,
  type EventoPublico,
  type Hora,
  type Nivel,
  PedidoDeSessaoSchema,
  paraComandoDoMotor,
  type ResultadoDaPartida,
  type Saude,
  type SessaoCriada,
  type Situacao,
} from '@pela-ordem/contracts';
import { type ErroDeRito, type Estado, projetarPublico } from '@pela-ordem/engine';
import { type CasoCarregado, carregarCaso, PASTA_CASOS } from '../apps/api/src/casos/carregar.ts';
import { casoDoAluno, pontosPossiveis, resumoDoCaso } from '../apps/api/src/casos/visao-do-aluno.ts';
import type { ModoIa } from '../apps/api/src/llm/fabrica.ts';
import type { LlmPorta } from '../apps/api/src/llm/porta.ts';
import { RegistroLlm } from '../apps/api/src/llm/registro.ts';
import { Partida } from '../apps/api/src/orquestrador/partida.ts';
import type { Relogio } from '../apps/api/src/orquestrador/relogio.ts';
import { resumoDaIa } from './terminal/resumo-da-ia.ts';

export type OpcoesDoServidor = {
  llm: LlmPorta & { encerrarSessao(sessaoId: string): void };
  registro: RegistroLlm;
  modo: ModoIa;
  relogio: Relogio;
  /** A mesma do relógio. Vai para a tela, para o cronômetro andar no ritmo do jogo. */
  velocidade: number;
  /** Semente do sorteio dos quesitos, uma por partida. */
  semente: () => number;
  /** Terminal: custo, avisos e o detalhe dos erros. Nada disso vai na resposta. */
  log?: (mensagem: string) => void;
};

type Sessao = {
  id: string;
  carregado: CasoCarregado;
  nivel: Nivel;
  partida: Partida;
  /** O que já saiu para o navegador, na ordem, para reenviar a quem reconecta. */
  publicados: EventoPublico[];
  conexoes: Set<ServerResponse>;
  avaliacao: ResultadoDaPartida['avaliacao'];
  /** Última situação anunciada. */
  situacao: Situacao | null;
  cancelarPrazo: () => void;
};

class ErroHttp extends Error {
  constructor(
    readonly status: number,
    readonly codigo: string,
    mensagem: string,
  ) {
    super(mensagem);
  }
}

const LIMITE_DO_CORPO = 64 * 1024;
const INTERVALO_DA_HORA_MS = 15_000;
const MENSAGEM_DE_INTERRUPCAO =
  'A partida foi interrompida por uma falha no servidor. O detalhe está no terminal.';

const deRito = (e: ErroDeRito) => new ErroHttp(409, e.codigo, e.mensagem);
const parada = (s: Sessao) => s.situacao !== null && s.situacao.situacao !== 'AVALIACAO_PRONTA';

function responder(res: ServerResponse, status: number, corpo?: unknown): void {
  if (corpo === undefined) {
    res.writeHead(status).end();
    return;
  }
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(corpo));
}

function escrever(res: ServerResponse, tipo: 'evento' | 'hora' | 'situacao', dados: unknown, id?: number) {
  res.write(`${id === undefined ? '' : `id: ${id}\n`}event: ${tipo}\ndata: ${JSON.stringify(dados)}\n\n`);
}

/** Corpo que não é JSON é recusado: assim um site aberto no navegador não consegue enviar comando sem CORS. */
function exigirJson(req: IncomingMessage): void {
  const temCorpo =
    Number(req.headers['content-length'] ?? 0) > 0 || req.headers['transfer-encoding'] !== undefined;
  const tipo = req.headers['content-type']?.split(';')[0]?.trim().toLowerCase();
  if (temCorpo && tipo !== 'application/json')
    throw new ErroHttp(415, 'TIPO_DE_CONTEUDO', 'O corpo precisa ser application/json.');
}

async function lerJson(req: IncomingMessage): Promise<unknown> {
  const pedacos: Buffer[] = [];
  let tamanho = 0;
  for await (const pedaco of req as AsyncIterable<Buffer>) {
    tamanho += pedaco.length;
    if (tamanho > LIMITE_DO_CORPO)
      throw new ErroHttp(413, 'CORPO_GRANDE', 'O texto enviado é grande demais.');
    pedacos.push(pedaco);
  }
  try {
    return JSON.parse(Buffer.concat(pedacos).toString('utf8'));
  } catch {
    throw new ErroHttp(400, 'JSON_INVALIDO', 'O corpo não é um JSON válido.');
  }
}

function resultado(s: Sessao): ResultadoDaPartida {
  const { ata, estado } = s.partida;
  const publica = ata.map((ev) => projetarPublico(ev, estado)).filter((ev) => ev !== null);
  const veredito = publica.find((ev) => ev.tipo === 'VEREDITO_PROFERIDO');
  if (!veredito) throw new ErroHttp(409, 'SEM_VEREDITO', 'O resultado só existe depois do veredito.');
  return {
    casoId: s.carregado.caso.ficha.id,
    nivel: s.nivel,
    ata: publica,
    veredito: veredito.veredito,
    quesitos: veredito.quesitos,
    pontosObtidos: estado.pontos,
    pontosPossiveis: pontosPossiveis(s.carregado.caso, s.nivel),
    bastidores: publica.find((ev) => ev.tipo === 'BASTIDORES_LIBERADOS')?.opinioes ?? [],
    avaliacao: s.avaliacao,
  };
}

export type ServidorLocal = {
  /** Só em 127.0.0.1. Porta 0 pega uma livre. Devolve a porta usada. */
  ouvir: (porta?: number) => Promise<number>;
  fechar: () => Promise<void>;
};

export function criarServidorLocal(o: OpcoesDoServidor): ServidorLocal {
  const log = o.log ?? (() => {});
  const casos = new Map(readdirSync(PASTA_CASOS).map((id) => [id, carregarCaso(id)]));
  const sessoes = new Map<string, Sessao>();

  const anunciar = (s: Sessao, situacao: Situacao) => {
    s.situacao = situacao;
    for (const c of s.conexoes) escrever(c, 'situacao', situacao);
  };

  /** Para de chamar a IA e de vigiar prazos. O que a partida ainda produzir não é mais publicado. */
  const parar = (s: Sessao, situacao: Situacao) => {
    const emAndamento = s.situacao === null;
    anunciar(s, situacao);
    o.llm.encerrarSessao(s.id);
    s.cancelarPrazo();
    s.partida.abandonar();
    if (emAndamento) contarCusto(s);
  };

  const contarCusto = (s: Sessao) => {
    const daSessao = new RegistroLlm();
    daSessao.chamadas.push(...o.registro.daSessao(s.id));
    log(resumoDaIa(daSessao, o.modo));
  };

  const interromper = (s: Sessao, e: unknown) => {
    if (parada(s)) return;
    log(`Partida ${s.id} interrompida: ${e instanceof Error ? (e.stack ?? e.message) : String(e)}`);
    parar(s, { situacao: 'INTERROMPIDA', mensagem: MENSAGEM_DE_INTERRUPCAO });
  };

  /** Fora do comando em curso, para nada entrar na ata antes de os eventos dele serem publicados. */
  const emSegundoPlano = (s: Sessao, passo: () => Promise<void> | void) => {
    Promise.resolve()
      .then(() => (parada(s) ? undefined : passo()))
      .catch((e: unknown) => interromper(s, e));
  };

  const vigiarDefesa = (s: Sessao) => {
    const { fase, prazoEm } = s.partida.estado;
    if (fase !== 'DEFESA' || prazoEm === null || s.partida.expirarSeVencido()) return;
    s.cancelarPrazo = o.relogio.agendar(prazoEm, () => emSegundoPlano(s, () => vigiarDefesa(s)));
  };

  const votarEAvaliar = async (s: Sessao) => {
    await s.partida.quesitos();
    if (parada(s)) return;
    try {
      const { dado } = await s.partida.avaliar();
      s.avaliacao = {
        situacao: 'PRONTA',
        rubrica: dado.rubrica,
        comentarios: dado.comentarios,
        resumo: dado.resumo,
      };
    } catch (e) {
      log(`Partida ${s.id} sem avaliação: ${(e as Error).message}`);
      s.avaliacao = { situacao: 'FALHOU' };
    }
    if (parada(s)) return;
    anunciar(s, { situacao: 'AVALIACAO_PRONTA' });
    contarCusto(s);
  };

  const aoEvento = (s: Sessao, ev: EventoInterno, estado: Estado) => {
    if (parada(s)) return;
    const publico = projetarPublico(ev, estado);
    if (publico) {
      s.publicados.push(publico);
      for (const c of s.conexoes) escrever(c, 'evento', publico, publico.seq);
    }
    if (ev.tipo !== 'FASE_INICIADA') return;
    s.cancelarPrazo();
    if (ev.fase === 'ACUSACAO') emSegundoPlano(s, () => s.partida.acusacao());
    if (ev.fase === 'DEFESA') emSegundoPlano(s, () => vigiarDefesa(s));
    if (ev.fase === 'QUESITOS') emSegundoPlano(s, () => votarEAvaliar(s));
  };

  const criarSessao = (corpo: unknown): SessaoCriada => {
    const r = PedidoDeSessaoSchema.safeParse(corpo);
    if (!r.success) throw new ErroHttp(400, 'PEDIDO_INVALIDO', 'Informe o caso e o nível.');
    const carregado = casoPedido(r.data.casoId);
    const { nivel } = r.data;
    exigirNivel(carregado, nivel);
    const id = randomUUID();
    const s: Sessao = {
      id,
      carregado,
      nivel,
      partida: new Partida({
        caso: carregado.caso,
        casoHash: carregado.hash,
        nivel,
        semente: o.semente(),
        sessaoId: id,
        llm: o.llm,
        relogio: o.relogio,
        aoEvento: (ev, estado) => aoEvento(s, ev, estado),
        aoAviso: (m) => log(`Partida ${id}: ${m}`),
      }),
      publicados: [],
      conexoes: new Set(),
      avaliacao: { situacao: 'PENDENTE' },
      situacao: null,
      cancelarPrazo: () => {},
    };
    sessoes.set(id, s);
    return { id };
  };

  const acompanhar = (s: Sessao, req: IncomingMessage, res: ServerResponse) => {
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store' });
    const enviarHora = () => {
      const hora: Hora = { agora: o.relogio.agora(), velocidade: o.velocidade };
      escrever(res, 'hora', hora);
    };
    enviarHora();
    const ultimo = Number(req.headers['last-event-id']) || 0;
    for (const ev of s.publicados) if (ev.seq > ultimo) escrever(res, 'evento', ev, ev.seq);
    if (s.situacao) escrever(res, 'situacao', s.situacao);
    if (s.situacao?.situacao === 'ABANDONADA') {
      res.end();
      return;
    }
    const batida = setInterval(enviarHora, INTERVALO_DA_HORA_MS);
    s.conexoes.add(res);
    res.on('error', () => {});
    res.on('close', () => {
      clearInterval(batida);
      s.conexoes.delete(res);
    });
    if (s.partida.estado.status !== 'NAO_INICIADA') return;
    try {
      s.partida.iniciar();
    } catch (e) {
      interromper(s, e);
    }
  };

  const comandar = async (s: Sessao, corpo: unknown): Promise<void> => {
    const r = ComandoDoAlunoSchema.safeParse(corpo);
    if (!r.success) throw new ErroHttp(400, 'COMANDO_INVALIDO', 'O comando enviado não é válido.');
    if (parada(s)) throw new ErroHttp(409, 'PARTIDA_PARADA', 'Esta partida não está mais em andamento.');
    if (r.data.tipo !== 'PERGUNTAR') {
      const feito = s.partida.comandar(paraComandoDoMotor(r.data));
      if (!feito.ok) throw deRito(feito.erro);
      return;
    }
    const antes = s.partida.ata.length;
    const resposta = s.partida.perguntar(r.data.texto, r.data.metricas);
    // A pergunta entra na ata na hora. Se entrou, a resposta HTTP não espera a testemunha.
    if (s.partida.ata.length === antes) {
      const recusa = await resposta;
      if (!recusa.ok) throw deRito(recusa.erro);
      return;
    }
    resposta
      .then((fim) => {
        if (!fim.ok) throw new Error(`resposta da testemunha recusada: ${fim.erro.mensagem}`);
      })
      .catch((e: unknown) => interromper(s, e));
  };

  const abandonar = (s: Sessao) => {
    if (s.situacao?.situacao !== 'ABANDONADA') parar(s, { situacao: 'ABANDONADA' });
    for (const c of s.conexoes) c.end();
  };

  const casoPedido = (id: string): CasoCarregado => {
    const c = casos.get(id);
    if (!c) throw new ErroHttp(404, 'CASO_NAO_ENCONTRADO', 'Este caso não existe.');
    return c;
  };

  const exigirNivel = ({ caso }: CasoCarregado, nivel: string | null): Nivel => {
    const n = caso.ficha.niveis.find((x) => x === nivel);
    if (!n) throw new ErroHttp(400, 'NIVEL_INVALIDO', 'Este caso não tem esse nível.');
    return n;
  };

  const sessaoPedida = (id: string): Sessao => {
    const s = sessoes.get(id);
    if (!s) throw new ErroHttp(404, 'SESSAO_NAO_ENCONTRADA', 'Esta partida não existe mais no servidor.');
    return s;
  };

  const rotear = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const url = new URL(req.url ?? '/', 'http://local');
    const [recurso, id, acao, ...resto] = url.pathname.split('/').slice(1);
    exigirJson(req);
    if (resto.length === 0) {
      switch (`${req.method} ${[recurso, id && ':id', acao].filter(Boolean).join('/')}`) {
        case 'GET saude': {
          const saude: Saude = { ok: true, ia: o.modo };
          return responder(res, 200, saude);
        }
        case 'GET casos':
          return responder(
            res,
            200,
            [...casos.values()].map((c) => resumoDoCaso(c.caso)),
          );
        case 'GET casos/:id': {
          const c = casoPedido(id ?? '');
          return responder(res, 200, casoDoAluno(c.caso, exigirNivel(c, url.searchParams.get('nivel'))));
        }
        case 'POST sessoes':
          return responder(res, 201, criarSessao(await lerJson(req)));
        case 'GET sessoes/:id/eventos':
          return acompanhar(sessaoPedida(id ?? ''), req, res);
        case 'POST sessoes/:id/comandos':
          await comandar(sessaoPedida(id ?? ''), await lerJson(req));
          return responder(res, 202);
        case 'GET sessoes/:id/resultado':
          return responder(res, 200, resultado(sessaoPedida(id ?? '')));
        case 'POST sessoes/:id/abandonar':
          abandonar(sessaoPedida(id ?? ''));
          return responder(res, 204);
      }
    }
    throw new ErroHttp(404, 'ROTA_NAO_ENCONTRADA', 'Rota não encontrada.');
  };

  const servidor = createServer((req, res) => {
    rotear(req, res).catch((e: unknown) => {
      const erro =
        e instanceof ErroHttp ? e : new ErroHttp(500, 'ERRO_INTERNO', 'Erro no servidor. Tente de novo.');
      if (erro !== e) log(`${req.method} ${req.url}: ${e instanceof Error ? e.stack : String(e)}`);
      req.resume();
      if (res.headersSent) return void res.end();
      const corpo: CorpoDeErro = { codigo: erro.codigo, mensagem: erro.message };
      responder(res, erro.status, corpo);
    });
  });

  return {
    ouvir: (porta = 0) =>
      new Promise((pronto, falhou) => {
        servidor.once('error', falhou);
        servidor.listen(porta, '127.0.0.1', () => pronto((servidor.address() as AddressInfo).port));
      }),
    fechar: () =>
      new Promise((pronto) => {
        for (const s of sessoes.values()) {
          s.situacao ??= { situacao: 'ABANDONADA' };
          s.cancelarPrazo();
          s.partida.abandonar();
        }
        servidor.close(() => pronto());
        servidor.closeAllConnections();
      }),
  };
}
