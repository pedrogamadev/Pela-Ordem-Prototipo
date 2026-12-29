import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  type CasePack,
  CasoDoAlunoSchema,
  CasoResumoSchema,
  type ComandoDoAluno,
  type EventoPublico,
  EventoPublicoSchema,
  HoraSchema,
  type Nivel,
  PrologoDoAlunoSchema,
  type ResultadoDaPartida,
  ResultadoDaPartidaSchema,
  type Situacao,
} from '@pela-ordem/contracts';
import { describe, expect, it, type TestContext } from 'vitest';
import { carregarCaso, idsDosCasos } from '../apps/api/src/casos/carregar.ts';
import { criarLlm } from '../apps/api/src/llm/fabrica.ts';
import { type OpcoesFake, ProvedorFake } from '../apps/api/src/llm/provedores/fake/fake.ts';
import { RelogioReal } from '../apps/api/src/orquestrador/relogio.ts';
import { lerRoteiro, type RoteiroDePartida } from './partida-roteirizada.ts';
import { criarServidorLocal } from './servidor-local.ts';

const pasta = join(import.meta.dirname, 'partidas');
const roteiros = readdirSync(pasta).filter((f) => f.endsWith('.json'));
const { caso } = carregarCaso('01-bar-da-esquina');
const CASO = caso.ficha.id;
const ESPERA_DA_RETENTATIVA_MS = 200;

type Mensagem = { tipo: string; id: string | undefined; dados: unknown };
type Conexao = {
  mensagens: Mensagem[];
  eventos: EventoPublico[];
  bruto: () => string;
  /** Espera uma mensagem que já chegou ou que ainda vai chegar. */
  ate: (condicao: () => boolean, oQue: string) => Promise<void>;
  fim: Promise<void>;
  cair: () => void;
};

/** Um servidor por teste, fechado no fim dele: os testes rodam em paralelo. */
async function subir(
  { onTestFinished }: TestContext,
  o: { velocidade?: number; semente?: number; fake?: OpcoesFake } = {},
) {
  const velocidade = o.velocidade ?? 30;
  const fake = new ProvedorFake(o.fake);
  const { llm, registro } = criarLlm({
    modo: 'fake',
    provedores: [fake],
    ambiente: {},
    esperar: () => new Promise((r) => setTimeout(r, ESPERA_DA_RETENTATIVA_MS)),
  });
  const log: string[] = [];
  const servidor = criarServidorLocal({
    llm,
    registro,
    modo: 'fake',
    relogio: new RelogioReal(velocidade),
    velocidade,
    semente: () => o.semente ?? 1,
    log: (m) => log.push(m),
  });
  onTestFinished(() => servidor.fechar());
  const base = `http://127.0.0.1:${await servidor.ouvir()}`;
  /** Tudo o que saiu pela rede, para o teste de vazamento. */
  const respostas: string[] = [];

  async function pedir(caminho: string, init?: RequestInit) {
    const r = await fetch(base + caminho, init);
    const texto = await r.text();
    respostas.push(texto);
    return { status: r.status, cabecalhos: r.headers, corpo: texto ? JSON.parse(texto) : undefined };
  }
  const enviar = (caminho: string, corpo?: unknown) =>
    pedir(caminho, {
      method: 'POST',
      ...(corpo === undefined
        ? {}
        : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }),
    });
  const comandar = (id: string, cmd: ComandoDoAluno) => enviar(`/sessoes/${id}/comandos`, cmd);

  async function acompanhar(id: string, ultimo?: number): Promise<Conexao> {
    const controle = new AbortController();
    const r = await fetch(`${base}/sessoes/${id}/eventos`, {
      signal: controle.signal,
      ...(ultimo === undefined ? {} : { headers: { 'Last-Event-ID': String(ultimo) } }),
    });
    expect(r.headers.get('content-type')).toContain('text/event-stream');
    const c: Conexao = {
      mensagens: [],
      eventos: [],
      bruto: () => texto,
      ate: (condicao, oQue) =>
        new Promise((ok, falhou) => {
          const limite = setTimeout(() => {
            falhou(new Error(`não chegou: ${oQue}. Último evento: ${JSON.stringify(c.eventos.at(-1))}`));
          }, 15_000);
          const conferir = () => {
            if (!condicao()) return void esperando.push(conferir);
            clearTimeout(limite);
            ok();
          };
          conferir();
        }),
      fim: Promise.resolve(),
      cair: () => controle.abort(),
    };
    let texto = '';
    let esperando: (() => void)[] = [];
    c.fim = (async () => {
      let resto = '';
      const leitor = (r.body as ReadableStream<Uint8Array>).pipeThrough(new TextDecoderStream()).getReader();
      for (;;) {
        const { done, value } = await leitor.read().catch(() => ({ done: true, value: undefined }));
        if (done || value === undefined) return;
        texto += value;
        const blocos = (resto + value).split('\n\n');
        resto = blocos.pop() ?? '';
        for (const bloco of blocos) {
          const campo = (nome: string) =>
            bloco
              .split('\n')
              .find((l) => l.startsWith(`${nome}: `))
              ?.slice(nome.length + 2);
          const dados: unknown = JSON.parse(campo('data') ?? 'null');
          c.mensagens.push({ tipo: campo('event') ?? '', id: campo('id'), dados });
          if (campo('event') === 'evento') c.eventos.push(EventoPublicoSchema.parse(dados));
        }
        const fila = esperando;
        esperando = [];
        for (const f of fila) f();
      }
    })();
    return c;
  }

  async function criar(nivel: Nivel, casoId = CASO): Promise<string> {
    const r = await enviar('/sessoes', { casoId, nivel });
    expect(r.status).toBe(201);
    return r.corpo.id;
  }
  return { base, fake, log, respostas, pedir, enviar, comandar, acompanhar, criar };
}
type Servidor = Awaited<ReturnType<typeof subir>>;

const naFase = (c: Conexao, fase: string) => () =>
  c.eventos.some((e) => e.tipo === 'FASE_INICIADA' && e.fase === fase);
const situacao = (c: Conexao) =>
  c.mensagens.findLast((m) => m.tipo === 'situacao')?.dados as Situacao | undefined;
const linhasDoPromotor = (c: Conexao) =>
  c.eventos.filter((e) => e.tipo === 'SEGMENTO_FALADO' && e.autor === 'PROMOTOR');
const minhaVez = (c: Conexao) => () => {
  const palavra = c.eventos.findLast((e) => e.tipo === 'PALAVRA_CONCEDIDA');
  return palavra?.participante === 'DEFESA';
};

/** Joga um roteiro de scripts/partidas/ só com o que o navegador tem: HTTP, SSE e o texto das linhas. */
async function jogarPorHttp(s: Servidor, roteiro: RoteiroDePartida) {
  const { caso } = carregarCaso(roteiro.caso);
  await s.pedir('/saude');
  await s.pedir('/casos');
  await s.pedir(`/casos/${roteiro.caso}/prologo`);
  await s.pedir(`/casos/${roteiro.caso}?nivel=${roteiro.nivel}`);
  const id = await s.criar(roteiro.nivel, roteiro.caso);
  const c = await s.acompanhar(id);
  await c.ate(naFase(c, 'INQUIRICAO'), 'inquirição');
  for (const texto of roteiro.perguntas) {
    await c.ate(minhaVez(c), 'a palavra da defesa');
    const antes = c.eventos.length;
    expect((await s.comandar(id, { tipo: 'PERGUNTAR', texto })).status).toBe(202);
    await c.ate(() => c.eventos.length >= antes + 3 && minhaVez(c)(), `resposta a "${texto}"`);
  }
  expect((await s.comandar(id, { tipo: 'ENCERRAR_MINHA_FALA' })).status).toBe(202);

  for (const i of roteiro.intervencoes) {
    const { quando } = i;
    const alvo = () =>
      'linhaDoPromotor' in quando
        ? linhasDoPromotor(c)[quando.linhaDoPromotor - 1]
        : linhasDoPromotor(c).find((e) =>
            caso.roteiro.some(
              (r) =>
                r.marcador === quando.marcador &&
                r.niveis.includes(roteiro.nivel) &&
                e.tipo === 'SEGMENTO_FALADO' &&
                r.falaRoteirizada === e.texto,
            ),
          );
    await c.ate(() => alvo() !== undefined, `linha de ${JSON.stringify(quando)}`);
    const linhaContestadaSeq = alvo()?.seq ?? 0;
    const pedido = await s.comandar(id, {
      tipo: 'PEDIR_INTERVENCAO',
      intervencao: i.tipo,
      linhaContestadaSeq,
    });
    expect(pedido.status, JSON.stringify(pedido.corpo)).toBe(202);
    const doPedido = () =>
      c.eventos.find((e) => e.tipo === 'INTERVENCAO_PEDIDA' && e.linhaContestadaSeq === linhaContestadaSeq);
    await c.ate(() => doPedido() !== undefined, 'o pedido na ata');
    const intervencaoSeq = doPedido()?.seq ?? 0;
    const explicacao = await s.comandar(id, {
      tipo: 'FUNDAMENTAR_INTERVENCAO',
      intervencaoSeq,
      transcricao: i.texto,
    });
    expect(explicacao.status, JSON.stringify(explicacao.corpo)).toBe(202);
    await c.ate(
      () => c.eventos.some((e) => e.tipo === 'INTERVENCAO_DECIDIDA' && e.intervencaoSeq === intervencaoSeq),
      'a decisão do juiz',
    );
  }

  await c.ate(naFase(c, 'DEFESA'), 'a defesa');
  for (const texto of roteiro.defesa)
    expect((await s.comandar(id, { tipo: 'FALAR', texto })).status).toBe(202);
  expect((await s.comandar(id, { tipo: 'ENCERRAR_MINHA_FALA' })).status).toBe(202);
  await c.ate(() => situacao(c)?.situacao === 'AVALIACAO_PRONTA', 'a avaliação');
  const r = await s.pedir(`/sessoes/${id}/resultado`);
  expect(r.status).toBe(200);
  return { id, c, resultado: r.corpo as ResultadoDaPartida };
}

function chaves(valor: unknown, acc: Set<string> = new Set()): Set<string> {
  if (Array.isArray(valor)) for (const v of valor) chaves(v, acc);
  else if (valor && typeof valor === 'object') {
    for (const [k, v] of Object.entries(valor)) {
      acc.add(k);
      chaves(v, acc);
    }
  }
  return acc;
}

const PROIBIDAS =
  /^(verdade|roteiro|falaRoteirizada|reacaoEsperada|fatosCitados|fatoIds?|fiel|relevante|segredos|quandoCede|alegacoes|distorcida|armadilhaId|votos|semente|metricas|avaliadoPor|modelo|uso|.*custo.*|.*tokens?.*)$/i;
const vazou = (corpo: unknown) => [...chaves(corpo)].filter((k) => PROIBIDAS.test(k));

/** Frases que só o servidor conhece. A frase plantada fica de fora: ela é dita no plenário. */
const textosSecretos = (caso: CasePack) => [
  ...caso.verdade.fatos.map((f) => f.descricao),
  ...caso.verdade.linhaDoTempo.map((l) => l.descricao),
  ...caso.roteiro.map((r) => r.reacaoEsperada),
  ...caso.personagens.testemunhas.flatMap((t) =>
    t.segredos.flatMap((s) => [s.descricao, ...Object.values(s.quandoCede)]),
  ),
  ...caso.jurados.map((j) => j.vies),
];

describe.concurrent('partidas roteirizadas por HTTP e SSE', () => {
  it.for(roteiros)('%s: veredito e pontos esperados, sem vazar nada do caso', async (arquivo, t) => {
    const roteiro = lerRoteiro(join(pasta, arquivo));
    const s = await subir(t, { semente: roteiro.semente });
    const { c, resultado } = await jogarPorHttp(s, roteiro);

    ResultadoDaPartidaSchema.parse(resultado);
    expect(resultado.veredito).toBe(roteiro.esperado.veredito);
    expect(resultado.pontosObtidos).toBe(roteiro.esperado.pontos);
    expect(resultado.pontosPossiveis).toBe(20);
    expect(resultado.avaliacao.situacao).toBe('PRONTA');
    expect(resultado.bastidores).toHaveLength(7);
    expect(resultado.ata.filter((e) => e.tipo === 'PONTOS_CONCEDIDOS')).toHaveLength(
      roteiro.esperado.pontos / 10,
    );

    // Vazamento: todas as respostas HTTP e todas as mensagens do SSE.
    expect(s.respostas.length).toBeGreaterThan(5);
    for (const r of s.respostas) expect(vazou(r ? JSON.parse(r) : null), r.slice(0, 200)).toEqual([]);
    for (const m of c.mensagens) expect(vazou(m.dados), JSON.stringify(m)).toEqual([]);
    const tudo = [...s.respostas, c.bruto()].join('\n');
    for (const t of textosSecretos(carregarCaso(roteiro.caso).caso))
      expect(tudo).not.toContain(JSON.stringify(t).slice(1, -1));

    // Opinião dos jurados, pontos e avaliação da correção: nada antes do veredito.
    const veredito = c.eventos.findIndex((e) => e.tipo === 'VEREDITO_PROFERIDO');
    const antes = chaves(c.eventos.slice(0, veredito));
    for (const k of ['opinioes', 'opiniao', 'pontos', 'correcaoCerta', 'motivo'])
      expect(antes).not.toContain(k);
    expect(c.eventos.findIndex((e) => e.tipo === 'BASTIDORES_LIBERADOS')).toBeGreaterThan(veredito);

    // O custo sai no terminal, não na resposta.
    expect(s.log.join('\n')).toContain('chamada(s)');
  });

  it('a busca por vazamento encontra o que procura (autoteste)', () => {
    expect(vazou({ a: [{ alegacoes: [{ distorcida: true }] }] })).toEqual(['alegacoes', 'distorcida']);
    expect(vazou({ custoUsd: 1, tokensEntrada: 2, semente: 3 })).toHaveLength(3);
    expect(vazou(caso).length).toBeGreaterThan(5);
  });
});

describe.concurrent('SSE', () => {
  it('cair no meio da acusação e voltar com Last-Event-ID não perde nem repete linha', async (t) => {
    const s = await subir(t);
    const id = await s.criar('MEDIO');
    const antes = await s.acompanhar(id);
    await antes.ate(naFase(antes, 'INQUIRICAO'), 'inquirição');
    await s.comandar(id, { tipo: 'ENCERRAR_MINHA_FALA' });
    await antes.ate(() => linhasDoPromotor(antes).length >= 3, '3 linhas do promotor');
    antes.cair();
    await antes.fim;
    const ultimo = antes.eventos.at(-1)?.seq ?? 0;
    // A partida continua sem ninguém ouvindo.
    await new Promise((r) => setTimeout(r, 400));

    const depois = await s.acompanhar(id, ultimo);
    await depois.ate(naFase(depois, 'DEFESA'), 'a defesa');
    const inteira = await s.acompanhar(id);
    await inteira.ate(naFase(inteira, 'DEFESA'), 'a defesa, no reenvio completo');
    expect(depois.eventos[0]?.seq).toBeGreaterThan(ultimo);
    expect([...antes.eventos, ...depois.eventos]).toEqual(inteira.eventos);
    const seqs = inteira.eventos.map((e) => e.seq);
    expect(seqs).toEqual([...new Set(seqs)].sort((a, b) => a - b));
    expect(linhasDoPromotor(inteira).length).toBeGreaterThan(linhasDoPromotor(antes).length + 1);
  });

  it('a 1ª conexão inicia a partida, a hora vem primeiro e sem id, e o id do evento é o seq', async (t) => {
    const s = await subir(t);
    const id = await s.criar('FACIL');
    expect((await s.comandar(id, { tipo: 'PERGUNTAR', texto: 'Oi?' })).corpo.codigo).toBe('SESSAO_INATIVA');
    const c = await s.acompanhar(id);
    await c.ate(naFase(c, 'INQUIRICAO'), 'inquirição');
    expect(c.mensagens[0]).toMatchObject({ tipo: 'hora', id: undefined });
    expect(HoraSchema.parse(c.mensagens[0]?.dados).velocidade).toBe(30);
    for (const m of c.mensagens.filter((x) => x.tipo === 'evento'))
      expect(m.id).toBe(String((m.dados as EventoPublico).seq));
    // Uma 2ª conexão (F5) recebe tudo e não reinicia a partida.
    const outra = await s.acompanhar(id);
    await outra.ate(naFase(outra, 'INQUIRICAO'), 'inquirição');
    expect(outra.eventos).toEqual(c.eventos);
  });
});

describe.concurrent('condução das fases', () => {
  it('a 6ª pergunta abre a acusação, e o prazo vencido da defesa leva à votação, sem comando do aluno', async (t) => {
    const s = await subir(t, { velocidade: 600 });
    const id = await s.criar('MEDIO');
    const c = await s.acompanhar(id);
    for (let i = 1; i <= 6; i++) {
      await c.ate(
        () => c.eventos.filter((e) => e.tipo === 'PERGUNTA_FEITA').length === i - 1 && minhaVez(c)(),
        `a vez da pergunta ${i}`,
      );
      expect((await s.comandar(id, { tipo: 'PERGUNTAR', texto: `Pergunta ${i}?` })).status).toBe(202);
    }
    await c.ate(naFase(c, 'ACUSACAO'), 'a acusação');
    await c.ate(() => linhasDoPromotor(c).length > 0, 'a fala do promotor');
    await c.ate(() => situacao(c)?.situacao === 'AVALIACAO_PRONTA', 'o fim da partida');
    const esgotado = c.eventos.find((e) => e.tipo === 'TEMPO_ESGOTADO' && e.fase === 'DEFESA');
    const defesa = c.eventos.find((e) => e.tipo === 'FASE_INICIADA' && e.fase === 'DEFESA');
    expect((esgotado?.em ?? 0) - (defesa?.em ?? 0)).toBeGreaterThanOrEqual(5 * 60_000);
    expect(c.eventos.some((e) => e.tipo === 'VEREDITO_PROFERIDO')).toBe(true);
    // Publicado na ordem em que entrou na ata.
    const seqs = c.eventos.map((e) => e.seq);
    expect(seqs).toEqual([...seqs].sort((a, b) => a - b));
  });

  it('a resposta HTTP da pergunta não espera a testemunha, e a 2ª pergunta é recusada com 409', async (t) => {
    const s = await subir(t, { fake: { atrasoMs: { testemunha: 300 } } });
    const id = await s.criar('MEDIO');
    const c = await s.acompanhar(id);
    await c.ate(minhaVez(c), 'a palavra');
    expect((await s.comandar(id, { tipo: 'PERGUNTAR', texto: 'A senhora viu o rosto?' })).status).toBe(202);
    const segunda = await s.comandar(id, { tipo: 'PERGUNTAR', texto: 'E a hora?' });
    expect(segunda.status).toBe(409);
    expect(segunda.corpo).toEqual({
      codigo: 'AGUARDE_RESPOSTA',
      mensagem: 'A testemunha ainda está respondendo.',
    });
    const respondeu = () => c.eventos.some((e) => e.tipo === 'SEGMENTO_FALADO' && e.autor === 'TESTEMUNHA');
    expect(respondeu()).toBe(false);
    await c.ate(respondeu, 'a resposta da testemunha');
  });

  it('prazo da explicação vencido: indeferida, e a acusação retoma sozinha', async (t) => {
    const s = await subir(t, { velocidade: 200 });
    const id = await s.criar('MEDIO');
    const c = await s.acompanhar(id);
    await c.ate(minhaVez(c), 'a palavra');
    await s.comandar(id, { tipo: 'ENCERRAR_MINHA_FALA' });
    await c.ate(() => linhasDoPromotor(c).length > 0, 'a 1ª linha');
    const linhaContestadaSeq = linhasDoPromotor(c)[0]?.seq ?? 0;
    await s.comandar(id, { tipo: 'PEDIR_INTERVENCAO', intervencao: 'PELA_ORDEM', linhaContestadaSeq });
    await c.ate(() => c.eventos.some((e) => e.tipo === 'FALA_RETOMADA'), 'a retomada');
    expect(c.eventos.find((e) => e.tipo === 'INTERVENCAO_DECIDIDA')).toMatchObject({ decisao: 'INDEFERIDA' });
    await c.ate(naFase(c, 'DEFESA'), 'a defesa');
  });
});

describe.concurrent('erros e falhas', () => {
  it('formato único: 400, 404, 409 e 415, sem cabeçalho CORS', async (t) => {
    const s = await subir(t);
    const casos: [number, string, Promise<{ status: number; corpo: unknown; cabecalhos: Headers }>][] = [
      [404, 'ROTA_NAO_ENCONTRADA', s.pedir('/nada')],
      [404, 'CASO_NAO_ENCONTRADO', s.pedir('/casos/nao-existe?nivel=FACIL')],
      [404, 'CASO_NAO_ENCONTRADO', s.pedir('/casos/nao-existe/prologo')],
      [400, 'NIVEL_INVALIDO', s.pedir(`/casos/${CASO}`)],
      [400, 'NIVEL_INVALIDO', s.pedir(`/casos/${CASO}?nivel=DIFICIL`)],
      [400, 'PEDIDO_INVALIDO', s.enviar('/sessoes', { casoId: CASO })],
      [400, 'NIVEL_INVALIDO', s.enviar('/sessoes', { casoId: CASO, nivel: 'DIFICIL' })],
      [404, 'SESSAO_NAO_ENCONTRADA', s.pedir('/sessoes/x/eventos')],
      [404, 'SESSAO_NAO_ENCONTRADA', s.pedir('/sessoes/x/resultado')],
      [
        415,
        'TIPO_DE_CONTEUDO',
        s.pedir('/sessoes', { method: 'POST', body: JSON.stringify({ casoId: CASO, nivel: 'FACIL' }) }),
      ],
      [
        400,
        'JSON_INVALIDO',
        s.pedir('/sessoes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' }),
      ],
    ];
    for (const [status, codigo, pedido] of casos) {
      const r = await pedido;
      expect(r.status, codigo).toBe(status);
      expect(r.corpo).toEqual({ codigo, mensagem: expect.any(String) });
      expect(r.cabecalhos.get('access-control-allow-origin')).toBeNull();
    }
    const id = await s.criar('MEDIO');
    expect((await s.pedir(`/sessoes/${id}/resultado`)).corpo.codigo).toBe('SEM_VEREDITO');
    // Comando do sistema não entra pela porta do aluno.
    const sistema = await s.enviar(`/sessoes/${id}/comandos`, { tipo: 'EXPIRAR_TEMPO', fase: 'DEFESA' });
    expect([sistema.status, sistema.corpo.codigo]).toEqual([400, 'COMANDO_INVALIDO']);
  });

  it('falha só no avaliador: o veredito aparece e a avaliação fica FALHOU', async (t) => {
    const s = await subir(t, { velocidade: 600, fake: { gravacoes: { avaliador: () => 'lixo' } } });
    const id = await s.criar('FACIL');
    const c = await s.acompanhar(id);
    await c.ate(minhaVez(c), 'a palavra');
    await s.comandar(id, { tipo: 'ENCERRAR_MINHA_FALA' });
    await c.ate(() => situacao(c)?.situacao === 'AVALIACAO_PRONTA', 'o fim da avaliação');
    const r = await s.pedir(`/sessoes/${id}/resultado`);
    expect(r.corpo.avaliacao).toEqual({ situacao: 'FALHOU' });
    expect(r.corpo.veredito).toMatch(/ABSOLVIDO|CONDENADO/);
  });

  it('falha que impede a partida: INTERROMPIDA com mensagem genérica, e o servidor continua de pé', async (t) => {
    const s = await subir(t, { velocidade: 600, fake: { gravacoes: { jurados: () => 'segredo interno' } } });
    const id = await s.criar('FACIL');
    const c = await s.acompanhar(id);
    await c.ate(minhaVez(c), 'a palavra');
    await s.comandar(id, { tipo: 'ENCERRAR_MINHA_FALA' });
    await c.ate(() => situacao(c)?.situacao === 'INTERROMPIDA', 'a interrupção');
    expect(situacao(c)?.mensagem).toMatch(/interrompida/);
    const semFalas = JSON.stringify(c.mensagens.filter((m) => m.tipo !== 'evento'));
    expect(semFalas).not.toMatch(/JSON|jurados|segredo|at .*\.ts/);
    expect(s.log.join('\n')).toMatch(/interrompida[\s\S]*jurados/);
    expect((await s.comandar(id, { tipo: 'ENCERRAR_MINHA_FALA' })).status).toBe(409);
    expect((await s.pedir('/saude')).status).toBe(200);
    // Quem recarrega a página fica sabendo.
    const outra = await s.acompanhar(id);
    await outra.ate(() => situacao(outra)?.situacao === 'INTERROMPIDA', 'a situação no reenvio');
  });

  it('abandonar: encerra o SSE e não sai nenhuma chamada nova de IA, nem retentativa', async (t) => {
    const s = await subir(t, {
      fake: { falhas: [{ modelo: 'testemunha', tipo: 'servidor' }], atrasoMs: { testemunha: 5 } },
    });
    const id = await s.criar('MEDIO');
    const c = await s.acompanhar(id);
    await c.ate(minhaVez(c), 'a palavra');
    await s.comandar(id, { tipo: 'PERGUNTAR', texto: 'A senhora viu o rosto?' });
    // A 1ª tentativa já falhou e a 2ª ainda espera: o abandono chega antes.
    expect(s.fake.chamadas).toEqual(['testemunha']);
    expect((await s.enviar(`/sessoes/${id}/abandonar`)).status).toBe(204);
    await c.fim;
    expect(situacao(c)?.situacao).toBe('ABANDONADA');
    await new Promise((r) => setTimeout(r, ESPERA_DA_RETENTATIVA_MS * 2));
    expect(s.fake.chamadas).toEqual(['testemunha']);
    expect((await s.comandar(id, { tipo: 'PERGUNTAR', texto: 'E agora?' })).corpo.codigo).toBe(
      'PARTIDA_PARADA',
    );
    expect((await s.enviar(`/sessoes/${id}/abandonar`)).status).toBe(204);
  });

  it('abandonar no meio da acusação: a fala para, e a defesa e os jurados não são chamados', async (t) => {
    const s = await subir(t, { velocidade: 100 });
    const id = await s.criar('MEDIO');
    const c = await s.acompanhar(id);
    await c.ate(minhaVez(c), 'a palavra');
    await s.comandar(id, { tipo: 'ENCERRAR_MINHA_FALA' });
    await c.ate(() => linhasDoPromotor(c).length >= 2, '2 linhas do promotor');
    await s.enviar(`/sessoes/${id}/abandonar`);
    await c.fim;
    await new Promise((r) => setTimeout(r, 900));
    expect(s.fake.chamadas).toEqual(['promotor']);
    expect(naFase(c, 'DEFESA')()).toBe(false);
  });
});

describe.concurrent('o que o aluno lê antes do plenário', () => {
  it('lista de casos e autos por nível: importante só no Fácil, dicas com o modo do nível', async (t) => {
    const s = await subir(t);
    const lista = (await s.pedir('/casos')).corpo;
    expect(lista.map((c: unknown) => CasoResumoSchema.parse(c).id)).toEqual(idsDosCasos());
    const prologo = PrologoDoAlunoSchema.parse((await s.pedir(`/casos/${CASO}/prologo`)).corpo);
    expect(prologo.cenas).toHaveLength(caso.prologo.cenas.length);
    const facil = CasoDoAlunoSchema.parse((await s.pedir(`/casos/${CASO}?nivel=FACIL`)).corpo);
    const medio = CasoDoAlunoSchema.parse((await s.pedir(`/casos/${CASO}?nivel=MEDIO`)).corpo);
    expect(facil.autos.filter((d) => d.importante).length).toBeGreaterThan(0);
    expect(medio.autos.every((d) => !('importante' in d))).toBe(true);
    expect(medio.autos.length).toBeGreaterThan(facil.autos.length);
    expect([facil.dicas.modo, medio.dicas.modo]).toEqual(['SEMPRE', 'QUANDO_PEDIR']);
    expect(facil.conversaComCliente).toEqual(caso.conversaComCliente);
    // A frase plantada só existe no plenário, dita pelo promotor.
    for (const r of caso.roteiro) expect(s.respostas.join('\n')).not.toContain(r.falaRoteirizada);
    expect(await s.pedir('/saude')).toMatchObject({ status: 200, corpo: { ok: true, ia: 'fake' } });
  });
});
