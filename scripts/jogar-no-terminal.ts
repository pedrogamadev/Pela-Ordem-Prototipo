import { randomInt } from 'node:crypto';
import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';
import { type CasePack, type MetricasFala, type Nivel, NivelSchema } from '@pela-ordem/contracts';
import { NIVEIS } from '@pela-ordem/engine';
import { itensDoRoteiro, textoDoDocumento } from '../apps/api/src/agentes/contexto.ts';
import { carregarCaso } from '../apps/api/src/casos/carregar.ts';
import { carregarAmbiente } from '../apps/api/src/config/ambiente.ts';
import { ErroLlm } from '../apps/api/src/llm/erros.ts';
import { criarLlm, ErroDeConfiguracao, type ModoIa } from '../apps/api/src/llm/fabrica.ts';
import type { LlmPorta } from '../apps/api/src/llm/porta.ts';
import { foiCortada, type RegistroLlm } from '../apps/api/src/llm/registro.ts';
import { Partida } from '../apps/api/src/orquestrador/partida.ts';
import { pausaReal, type Relogio, RelogioReal } from '../apps/api/src/orquestrador/relogio.ts';
import { jogarRoteiro, lerRoteiro } from './partida-roteirizada.ts';
import { formatarAvaliacao, formatarEvento, listarAutos } from './terminal/formatar.ts';
import { lerIntervencao } from './terminal/intervencao.ts';

const AJUDA = `Uso: pnpm jogar [--ia fake|real] [--nivel facil|medio] [--velocidade N] [--roteiro arquivo.json] [--semente N]

  --ia          fake (padrão): respostas gravadas, sem rede e sem custo.
                real: os modelos de apps/api/src/llm/perfis.ts, com a chave de apps/api/.env.
  --nivel       Fácil ou Médio. Sem o parâmetro, o jogo pergunta.
  --velocidade  Acelera o relógio do jogo (20 = um minuto em 3 segundos). Padrão 1.
  --roteiro     Joga sozinho, seguindo um roteiro de scripts/partidas/.
  --semente     Semente do sorteio dos quesitos.`;

type Contexto = {
  caso: CasePack;
  hash: string;
  llm: LlmPorta;
  registro: RegistroLlm;
  relogio: Relogio;
  modo: ModoIa;
};

class Entrada {
  private fila: string[] = [];
  private esperando: ((l: string | null) => void) | null = null;
  private fechada = false;
  constructor() {
    const rl = createInterface({ input: process.stdin, terminal: false });
    rl.on('line', (l) => {
      if (this.esperando) {
        const e = this.esperando;
        this.esperando = null;
        e(l);
      } else this.fila.push(l);
    });
    rl.on('close', () => {
      this.fechada = true;
      this.esperando?.(null);
    });
  }
  ler(prompt?: string): Promise<string | null> {
    if (prompt) process.stdout.write(prompt);
    const l = this.fila.shift();
    if (l !== undefined) return Promise.resolve(l);
    if (this.fechada) return Promise.resolve(null);
    return new Promise((r) => {
      this.esperando = r;
    });
  }
  cancelar(): void {
    const e = this.esperando;
    this.esperando = null;
    e?.('');
  }
}

function nivelDoTexto(texto: string | undefined): Nivel | undefined {
  if (!texto) return undefined;
  const n = texto.trim().toUpperCase().replace('Á', 'A').replace('É', 'E');
  const r = NivelSchema.safeParse(n);
  if (!r.success || n === 'DIFICIL') throw new Error(`nível inválido: ${texto} (use facil ou medio)`);
  return r.data;
}

function usd(v: number): string {
  return `US$ ${v.toFixed(4)}`;
}

const metricasDoTexto = (texto: string): MetricasFala => ({
  origem: 'TEXTO',
  duracaoMs: 0,
  palavras: texto.trim().split(/\s+/).length,
  editadoDepois: false,
});

/** Custo total, chamadas e custo por papel. Com --ia fake, tudo custa zero. */
export function resumoDaIa(registro: RegistroLlm, modo: ModoIa): string {
  const chamadas = registro.chamadas;
  const falhas = chamadas.filter((c) => !c.sucesso).length;
  const cortes = chamadas.filter(foiCortada).length;
  const linhas = [
    `\nIA ${modo === 'real' ? 'real' : 'fake (sem custo)'}: ${chamadas.length} chamada(s)${falhas ? `, ${falhas} com erro` : ''}${cortes ? `, ${cortes} cortada(s) por max_tokens` : ''}, custo total ${usd(registro.custoTotal())}`,
  ];
  const porPapel = new Map<
    string,
    { n: number; custo: number; modelos: Set<string>; cacheLeitura: number; cacheEscrita: number }
  >();
  for (const c of chamadas) {
    const p = porPapel.get(c.perfil) ?? {
      n: 0,
      custo: 0,
      modelos: new Set<string>(),
      cacheLeitura: 0,
      cacheEscrita: 0,
    };
    p.n++;
    p.custo += c.custoUsd;
    p.modelos.add(`${c.provedor}:${c.modelo}`);
    p.cacheLeitura += c.tokensCacheLeitura;
    p.cacheEscrita += c.tokensCacheEscrita;
    porPapel.set(c.perfil, p);
  }
  for (const [perfil, p] of porPapel) {
    linhas.push(
      `   ${perfil.padEnd(11)} ${String(p.n).padStart(2)} chamada(s)  ${usd(p.custo)}  ${[...p.modelos].join(', ')}  cache: ${p.cacheLeitura} lidos, ${p.cacheEscrita} escritos`,
    );
  }
  return linhas.join('\n');
}

async function jogarRoteirizado(ctx: Contexto, caminho: string, nivel: Nivel | undefined): Promise<number> {
  const roteiro = lerRoteiro(caminho);
  if (nivel && nivel !== roteiro.nivel) {
    throw new Error(`o roteiro é do nível ${roteiro.nivel}, mas --nivel pediu ${nivel}`);
  }
  console.log(`Partida roteirizada: ${roteiro.descricao}\n`);
  const { partida, avaliacao } = await jogarRoteiro(roteiro, {
    caso: ctx.caso,
    casoHash: ctx.hash,
    llm: ctx.llm,
    relogio: ctx.relogio,
    sessaoId: `terminal-${Date.now()}`,
    aoEvento: (ev, estado) => {
      const linha = formatarEvento(ev, estado);
      if (linha) console.log(linha);
    },
    aoAviso: (m) => console.log(`   (aviso: ${m})`),
  });
  if (avaliacao) console.log(formatarAvaliacao(avaliacao, partida.estado.pontos));
  console.log(resumoDaIa(ctx.registro, ctx.modo));
  const ok =
    partida.estado.veredito === roteiro.esperado.veredito &&
    partida.estado.pontos === roteiro.esperado.pontos;
  console.log(
    `\nEsperado: ${roteiro.esperado.veredito}, ${roteiro.esperado.pontos} pontos. Obtido: ${partida.estado.veredito}, ${partida.estado.pontos} pontos. ${ok ? 'OK' : 'DIVERGENTE'}`,
  );
  if (!partida.estado.veredito) return 1;
  return ok ? 0 : 1;
}

async function jogarInterativo(
  ctx: Contexto,
  nivelInicial: Nivel | undefined,
  semente: number,
): Promise<number> {
  const entrada = new Entrada();
  console.log(`⚖️  Pela Ordem · ${ctx.caso.ficha.titulo}\n${ctx.caso.ficha.resumo}\n`);
  let nivel = nivelInicial;
  while (!nivel) {
    const r = await entrada.ler('Nível (facil/medio): ');
    if (r === null) return 1;
    try {
      nivel = nivelDoTexto(r);
    } catch (e) {
      console.log((e as Error).message);
    }
  }
  const verDoc = (cmd: string) => {
    const id = cmd
      .replace(/^ler\s+/i, '')
      .trim()
      .toUpperCase();
    const d = ctx.caso.autos.find((x) => x.id === id && x.niveis.includes(nivel as Nivel));
    console.log(d ? `\n${textoDoDocumento(d)}\n` : `Documento ${id} não está nos autos deste nível.`);
  };
  console.log(
    `\nAutos do processo (digite "ler D2" para ler um documento, Enter para entrar no plenário):\n${listarAutos(ctx.caso, nivel)}`,
  );
  console.log(
    `\nConversa reservada com o cliente:\n${ctx.caso.conversaComCliente.map((c) => `   "${c}"`).join('\n')}`,
  );
  for (;;) {
    const l = await entrada.ler('> ');
    if (l === null) return 1;
    if (!l.trim()) break;
    verDoc(l);
  }

  const partida = new Partida({
    caso: ctx.caso,
    casoHash: ctx.hash,
    nivel,
    semente,
    sessaoId: `terminal-${Date.now()}`,
    llm: ctx.llm,
    relogio: ctx.relogio,
    aoEvento: (ev, estado) => {
      const linha = formatarEvento(ev, estado);
      if (linha) console.log(linha);
    },
    aoAviso: (m) => console.log(`   (aviso: ${m})`),
  });
  partida.iniciar();

  console.log(
    '\nFaça até 6 perguntas à testemunha. "/fim" encerra a inquirição. "ler D11" abre um documento.',
  );
  while (partida.estado.fase === 'INQUIRICAO') {
    const l = await entrada.ler('Pergunta> ');
    if (l === null) return 1;
    if (!l.trim()) continue;
    if (l.trim() === '/fim') {
      partida.encerrarInquiricao();
      break;
    }
    if (/^ler\s+/i.test(l)) {
      verDoc(l);
      continue;
    }
    const r = await partida.perguntar(l.trim(), metricasDoTexto(l));
    if (!r.ok) console.log(`   (${r.erro.mensagem})`);
  }

  console.log(
    '\nA acusação vai falar. Para intervir, digite:\n   po <linha>   pela ordem (fato distorcido)\n   pr <linha>   protesto para que conste em ata (argumento proibido)',
  );
  const config = NIVEIS[nivel];
  console.log(
    `   A fala para na hora, e você tem ${config.segundosParaFundamentar} s para explicar na linha seguinte.\n   Se preferir, mande tudo junto: po <linha> <explicação>.`,
  );
  const dicas = itensDoRoteiro(ctx.caso, nivel, 'ACUSACAO')
    .filter((i) => i.dica)
    .map((i) => i.dica as string);
  if (config.dicas === 'SEMPRE') for (const d of dicas) console.log(`💡 ${d}`);
  else if (config.dicas === 'QUANDO_PEDIR') console.log('   "dica" mostra uma dica.');
  let acabou = false;
  const fala = partida.acusacao().finally(() => {
    acabou = true;
    entrada.cancelar();
  });
  /** seq do pedido que espera a explicação na próxima linha digitada. */
  let explicando: number | null = null;
  const explicar = (seq: number, texto: string) => {
    const r = partida.fundamentarIntervencao(seq, texto, metricasDoTexto(texto));
    if (!r.ok) console.log(`   (${r.erro.mensagem})`);
  };
  while (!acabou) {
    const l = await entrada.ler();
    if (l === null || acabou) break;
    const texto = l.trim();
    if (!texto) continue;
    if (texto === 'dica' && config.dicas !== 'NENHUMA') {
      console.log(dicas.length ? `💡 ${dicas.join(' ')}` : 'Sem dica neste trecho.');
      continue;
    }
    const digitada = lerIntervencao(texto);
    if (explicando !== null) {
      const seq = explicando;
      explicando = null;
      // Prazo vencido enquanto a pessoa digitava: um comando novo ainda vale como comando.
      if (!partida.estado.intervencoes[seq]?.decidida || !digitada) {
        explicar(seq, texto);
        continue;
      }
    }
    if (!digitada) {
      console.log('   (use: po <linha> ou pr <linha>, e depois a explicação)');
      continue;
    }
    const pedido = partida.pedirIntervencao(digitada.tipo, digitada.linhaSeq);
    if (!pedido.ok) {
      console.log(`   (${pedido.erro.mensagem})`);
      continue;
    }
    if (digitada.explicacao !== null) explicar(pedido.pedidoSeq, digitada.explicacao);
    else {
      explicando = pedido.pedidoSeq;
      console.log('   Explique agora, numa linha só:');
    }
  }
  await fala;

  console.log('\nSua vez. Fale aos jurados, uma frase por linha. "/fim" encerra a defesa.');
  let vigiando = true;
  const vigia = (async () => {
    while (vigiando && partida.estado.fase === 'DEFESA') {
      if (partida.expirarSeVencido()) entrada.cancelar();
      await pausaReal(250);
    }
  })();
  while (partida.estado.fase === 'DEFESA') {
    const l = await entrada.ler('Defesa> ');
    if (l === null) break;
    if (partida.estado.fase !== 'DEFESA') break;
    if (l.trim() === '/fim') {
      partida.encerrarDefesa();
      break;
    }
    if (!l.trim()) continue;
    const r = partida.falar(l.trim(), metricasDoTexto(l));
    if (!r.ok) console.log(`   (${r.erro.mensagem})`);
  }
  vigiando = false;
  await vigia;
  if (partida.estado.fase === 'DEFESA') partida.encerrarDefesa();

  console.log('\nOs jurados estão votando...');
  await partida.quesitos();
  const avaliacao = await partida.avaliar();
  console.log(formatarAvaliacao(avaliacao, partida.estado.pontos));
  console.log(resumoDaIa(ctx.registro, ctx.modo));
  process.stdin.pause();
  return partida.estado.veredito ? 0 : 1;
}

async function principal(): Promise<number> {
  const { values } = parseArgs({
    options: {
      nivel: { type: 'string' },
      velocidade: { type: 'string', default: '1' },
      roteiro: { type: 'string' },
      semente: { type: 'string' },
      ia: { type: 'string', default: 'fake' },
      ajuda: { type: 'boolean', short: 'h' },
    },
  });
  if (values.ajuda) {
    console.log(AJUDA);
    return 0;
  }
  const velocidade = Number(values.velocidade);
  if (!Number.isFinite(velocidade) || velocidade <= 0)
    throw new Error('--velocidade precisa ser um número positivo');
  if (values.ia !== 'fake' && values.ia !== 'real') throw new Error('--ia precisa ser fake ou real');
  const modo: ModoIa = values.ia;
  const { caso, hash } = carregarCaso('01-bar-da-esquina');
  carregarAmbiente();
  // Valida todos os perfis em todos os níveis antes da 1ª chamada.
  const { llm, registro } = criarLlm({ modo });
  ctxAtual = { caso, hash, llm, registro, relogio: new RelogioReal(velocidade), modo };
  const ctx = ctxAtual;
  const nivel = nivelDoTexto(values.nivel);
  if (values.roteiro) return jogarRoteirizado(ctx, values.roteiro, nivel);
  return jogarInterativo(ctx, nivel, values.semente ? Number(values.semente) : randomInt(1, 1_000_000));
}

let ctxAtual: Contexto | null = null;

principal()
  .then((codigo) => {
    process.exitCode = codigo;
  })
  .catch((e: unknown) => {
    if (e instanceof ErroDeConfiguracao) {
      console.error(e.message);
    } else if (e instanceof ErroLlm) {
      console.error(`\nPartida interrompida: ${e.message}`);
      if (ctxAtual) console.error(resumoDaIa(ctxAtual.registro, ctxAtual.modo));
    } else {
      console.error(`Erro: ${e instanceof Error ? e.message : String(e)}`);
    }
    // A entrada do terminal pode estar esperando uma linha: sai sem travar.
    process.exit(1);
  });
