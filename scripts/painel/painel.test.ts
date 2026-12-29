import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ComandoDoAluno, EventoInterno, Nivel } from '@pela-ordem/contracts';
import {
  ConteudoDaChamadaSchema,
  falhasDoPapel,
  PapelDaIaSchema,
  type PartidaNoPainel,
  type RetratoDoPainel,
  RetratoDoPainelSchema,
} from '@pela-ordem/contracts/painel';
import { describe, expect, it, type TestContext } from 'vitest';
import { criarLlmAlternavel } from '../../apps/api/src/llm/fabrica.ts';
import { contasDoDia, HistoricoDeCusto } from '../../apps/api/src/llm/historico.ts';
import { type OpcoesFake, ProvedorFake } from '../../apps/api/src/llm/provedores/fake/fake.ts';
import type { ProvedorLlm } from '../../apps/api/src/llm/provedores/tipos.ts';
import { RelogioReal } from '../../apps/api/src/orquestrador/relogio.ts';
import { criarServidorLocal } from '../servidor-local.ts';

const CASO = '01-bar-da-esquina';

/** Faz o papel da Anthropic, sem rede: a testemunha responde sempre a mesma coisa. */
const REAL: ProvedorLlm = {
  id: 'anthropic',
  capacidades: { saidaEstruturada: true, cacheExplicito: true, streaming: true },
  gerar: async () => ({
    texto: JSON.stringify({ fala: 'Resposta da IA real.', emocao: 'neutro' }),
    uso: { entrada: 2000, saida: 100, cacheLeitura: 0, cacheEscrita: 0 },
    parada: 'fim',
  }),
  async *stream() {},
};

async function subir(
  { onTestFinished }: TestContext,
  o: { velocidade?: number; fake?: OpcoesFake; chave?: boolean; painel?: boolean } = {},
) {
  const velocidade = o.velocidade ?? 100;
  const pasta = mkdtempSync(join(tmpdir(), 'pela-ordem-'));
  const { historico, ...contas } = contasDoDia({
    origem: 'jogo',
    limiteUsd: 5,
    historico: new HistoricoDeCusto(join(pasta, 'custos.jsonl')),
    registro: { guardarConteudo: true },
  });
  const montado = criarLlmAlternavel({
    modo: 'fake',
    ...contas,
    ambiente: o.chave === false ? {} : { ANTHROPIC_API_KEY: 'presente' },
    provedores: [REAL],
    fake: new ProvedorFake(o.fake),
    esperar: () => new Promise((r) => setTimeout(r, 5)),
  });
  const servidor = criarServidorLocal({
    llm: montado.llm,
    registro: montado.registro,
    modo: 'fake',
    ...(o.painel === false ? {} : { painel: { ...montado, historico } }),
    relogio: new RelogioReal(velocidade),
    velocidade,
    semente: () => 1,
  });
  onTestFinished(async () => {
    await servidor.fechar();
    rmSync(pasta, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${await servidor.ouvir()}`;

  async function pedir(caminho: string, corpo?: unknown) {
    const r = await fetch(
      base + caminho,
      corpo === undefined
        ? {}
        : {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(corpo),
          },
    );
    const texto = await r.text();
    return { status: r.status, corpo: texto ? JSON.parse(texto) : undefined };
  }

  /** Abre um SSE e chama `aoDado` a cada mensagem do tipo pedido. */
  async function ouvir(caminho: string, tipo: string, aoDado: (dados: unknown) => void) {
    const controle = new AbortController();
    const r = await fetch(base + caminho, { signal: controle.signal });
    void (async () => {
      const leitor = (r.body as ReadableStream<Uint8Array>).pipeThrough(new TextDecoderStream()).getReader();
      let resto = '';
      for (;;) {
        const { done, value } = await leitor.read().catch(() => ({ done: true, value: undefined }));
        if (done || value === undefined) return;
        const blocos = (resto + value).split('\n\n');
        resto = blocos.pop() ?? '';
        for (const b of blocos)
          if (b.includes(`event: ${tipo}\n`)) aoDado(JSON.parse(b.slice(b.indexOf('data: ') + 6)));
      }
    })();
    return () => controle.abort();
  }

  /** O painel aberto no segundo monitor: guarda o último retrato e confere o formato de todos. */
  async function abrirPainel() {
    const p = {
      retratos: 0,
      ultimo: null as RetratoDoPainel | null,
      fechar: () => {},
      ate: async (condicao: (r: RetratoDoPainel) => boolean, oQue: string) => {
        for (let i = 0; i < 1000; i++) {
          if (p.ultimo && condicao(p.ultimo)) return p.ultimo;
          await new Promise((r) => setTimeout(r, 10));
        }
        throw new Error(`não chegou: ${oQue}. Último: ${JSON.stringify(p.ultimo)?.slice(0, 600)}`);
      },
      partida: async (condicao: (r: PartidaNoPainel) => boolean, oQue: string) =>
        (await p.ate((r) => r.partida !== null && condicao(r.partida), oQue)).partida as PartidaNoPainel,
    };
    p.fechar = await ouvir('/painel/eventos', 'retrato', (d) => {
      p.ultimo = RetratoDoPainelSchema.parse(d);
      p.retratos++;
    });
    await p.ate(() => true, 'o primeiro retrato');
    return p;
  }

  async function jogar(nivel: Nivel = 'MEDIO') {
    const { id } = (await pedir('/sessoes', { casoId: CASO, nivel })).corpo as { id: string };
    const sair = await ouvir(`/sessoes/${id}/eventos`, 'evento', () => {});
    return {
      id,
      sair,
      comandar: (cmd: ComandoDoAluno) => pedir(`/sessoes/${id}/comandos`, cmd),
      pular: () => pedir('/painel/pular', { sessaoId: id }),
    };
  }
  return { base, pedir, abrirPainel, jogar, historico };
}

const naFase = (fase: string) => (p: PartidaNoPainel) =>
  p.ata.findLast((e) => e.tipo === 'FASE_INICIADA')?.fase === fase;
const daAta = <T extends EventoInterno['tipo']>(p: PartidaNoPainel, tipo: T) =>
  p.ata.filter((e): e is Extract<EventoInterno, { tipo: T }> => e.tipo === tipo);

describe.concurrent('retrato ao vivo', () => {
  it('sem partida: mostra a IA e o custo, e o caso que o jogo abriu', async (t) => {
    const s = await subir(t);
    const p = await s.abrirPainel();
    expect(p.ultimo).toMatchObject({ partida: null, preparando: null, ia: { resumo: 'fake' } });
    expect(p.ultimo?.custo.dias).toHaveLength(7);
    await s.pedir(`/casos/${CASO}?nivel=FACIL`);
    await p.ate((r) => r.preparando?.nivel === 'FACIL', 'o caso aberto');
    await s.jogar('FACIL');
    expect((await p.ate((r) => r.partida !== null, 'a partida')).preparando).toBeNull();
  });

  it('segue a partida: ata interna com o gabarito, chamadas e o jogo conectado', async (t) => {
    const s = await subir(t);
    const p = await s.abrirPainel();
    const j = await s.jogar();
    const aberta = await p.partida(naFase('INQUIRICAO'), 'a inquirição');
    expect(aberta).toMatchObject({ jogoConectado: true, pontosPossiveis: 20, maxChamadas: 60 });
    expect(aberta.gabarito.map((g) => [g.marcador, g.instrumentoCorreto])).toEqual([
      ['T1', 'PELA_ORDEM'],
      ['T2', 'PROTESTO_EM_ATA'],
    ]);
    await j.comandar({ tipo: 'PERGUNTAR', texto: 'A senhora viu o rosto?' });
    const respondeu = await p.partida((x) => x.chamadas.length === 1, 'a chamada da testemunha');
    expect(respondeu.chamadas[0]).toMatchObject({
      papel: 'testemunha',
      modelo: 'fake:testemunha',
      situacao: 'OK',
      custoUsd: 0,
    });
    await j.comandar({ tipo: 'ENCERRAR_MINHA_FALA' });
    const plantada = await p.partida(
      (x) => daAta(x, 'SEGMENTO_FALADO').some((e) => e.alegacoes.some((a) => a.armadilhaId)),
      'a linha plantada',
    );
    const linha = daAta(plantada, 'SEGMENTO_FALADO').find((e) => e.alegacoes.length > 0);
    expect(linha?.texto).toBe(plantada.gabarito[0]?.falaRoteirizada);
    j.sair();
    await p.partida((x) => !x.jogoConectado, 'o jogo desconectado');
  });

  it('mostra a chamada em curso antes de ela terminar', async (t) => {
    const s = await subir(t, { fake: { atrasoMs: { testemunha: 400 } } });
    const p = await s.abrirPainel();
    const j = await s.jogar();
    await p.partida(naFase('INQUIRICAO'), 'a inquirição');
    await j.comandar({ tipo: 'PERGUNTAR', texto: 'E a hora?' });
    const x = await p.partida((r) => r.emAndamento.length > 0, 'a chamada em curso');
    expect(x.emAndamento[0]).toMatchObject({ papel: 'testemunha', situacao: 'RODANDO' });
    expect(x.chamadas).toHaveLength(0);
    await p.partida((r) => r.emAndamento.length === 0 && r.chamadas.length === 1, 'o fim dela');
  });

  it('o comando recusado e o aviso viram problemas, com o motivo', async (t) => {
    const s = await subir(t, { fake: { gravacoes: { testemunha: () => 'lixo' } } });
    const p = await s.abrirPainel();
    const j = await s.jogar();
    await p.partida(naFase('INQUIRICAO'), 'a inquirição');
    expect((await j.comandar({ tipo: 'FALAR', texto: 'Senhores jurados.' })).status).toBe(409);
    await j.comandar({ tipo: 'PERGUNTAR', texto: 'E a hora?' });
    const x = await p.partida((r) => r.problemas.length >= 2, 'os dois problemas');
    expect(x.problemas.map((q) => q.tipo)).toEqual(['RECUSA', 'AVISO']);
    expect(x.problemas[0]?.texto).toMatch(/^DEFESA_SEM_PALAVRA: /);
    expect(x.problemas[1]?.texto).toMatch(/testemunha indisponível.*JSON inválido/);
  });

  it('quem reabre o painel recebe tudo de novo, e fechar não atrapalha a partida', async (t) => {
    const s = await subir(t);
    const p = await s.abrirPainel();
    const j = await s.jogar();
    await p.partida(naFase('INQUIRICAO'), 'a inquirição');
    p.fechar();
    await j.comandar({ tipo: 'ENCERRAR_MINHA_FALA' });
    const outro = await s.abrirPainel();
    const x = await outro.partida((r) => daAta(r, 'SEGMENTO_FALADO').length > 5, 'a ata inteira');
    expect(x.ata.map((e) => e.seq)).toEqual(x.ata.map((_, i) => i + 1));
  });
});

describe.concurrent('troca da IA', () => {
  it('um papel só, no meio da partida: vale na próxima chamada, com custo e no histórico do dia', async (t) => {
    const s = await subir(t);
    const p = await s.abrirPainel();
    const j = await s.jogar();
    await p.partida(naFase('INQUIRICAO'), 'a inquirição');
    expect((await s.pedir('/painel/ia', { modo: 'real', papel: 'testemunha' })).status).toBe(204);
    await p.ate((r) => r.ia.resumo === 'mista', 'a troca');
    expect(p.ultimo?.ia.papeis.find((x) => x.papel === 'testemunha')).toMatchObject({
      modo: 'real',
      modelo: 'anthropic:claude-haiku-5-5',
    });
    expect((await s.pedir('/saude')).corpo.ia).toBe('mista');
    await j.comandar({ tipo: 'PERGUNTAR', texto: 'A senhora viu o rosto?' });
    const x = await p.partida((r) => r.chamadas.length === 1, 'a chamada');
    expect(x.chamadas[0]).toMatchObject({ modelo: 'anthropic:claude-haiku-5-5', situacao: 'OK' });
    expect(x.chamadas[0]?.custoUsd).toBeGreaterThan(0);
    expect(p.ultimo?.custo.dias.at(-1)).toMatchObject({ jogoUsd: x.chamadas[0]?.custoUsd, chamadas: 1 });
    await s.pedir('/painel/ia', { modo: 'fake' });
    expect((await s.pedir('/saude')).corpo.ia).toBe('fake');
  });

  it('sem chave: recusa com 409 e diz o que falta, sem mostrar chave nenhuma', async (t) => {
    const s = await subir(t, { chave: false });
    const p = await s.abrirPainel();
    const r = await s.pedir('/painel/ia', { modo: 'real' });
    expect([r.status, r.corpo.codigo]).toEqual([409, 'IA_REAL_INDISPONIVEL']);
    expect(r.corpo.mensagem).toContain('ANTHROPIC_API_KEY');
    expect(p.ultimo?.ia.impedimentos.length).toBeGreaterThan(0);
  });
});

describe.concurrent('texto da chamada', () => {
  it('traz o prompt e a resposta crua; id desconhecido é 404', async (t) => {
    const s = await subir(t);
    const p = await s.abrirPainel();
    const j = await s.jogar();
    await p.partida(naFase('INQUIRICAO'), 'a inquirição');
    await j.comandar({ tipo: 'PERGUNTAR', texto: 'A senhora viu o rosto?' });
    const x = await p.partida((r) => r.chamadas.length === 1, 'a chamada');
    const c = ConteudoDaChamadaSchema.parse((await s.pedir(`/painel/chamadas/${x.chamadas[0]?.id}`)).corpo);
    expect(c.mensagens.at(-1)?.texto).toContain('A senhora viu o rosto?');
    expect(c.sistemaEstavel).toContain('O que você esconde');
    expect(c.resposta).toContain('Não deu para ver o rosto');
    expect((await s.pedir('/painel/chamadas/llm-999')).status).toBe(404);
  });
});

describe.concurrent('pular fase', () => {
  it('da inquirição ao veredito em três pulos, pelas regras do motor', async (t) => {
    const s = await subir(t, { velocidade: 30 });
    const p = await s.abrirPainel();
    const j = await s.jogar();
    await p.partida(naFase('INQUIRICAO'), 'a inquirição');
    expect((await j.pular()).status).toBe(204);
    await p.partida((x) => daAta(x, 'SEGMENTO_FALADO').some((e) => e.autor === 'PROMOTOR'), 'a acusação');
    expect((await j.pular()).status).toBe(204);
    await p.partida(naFase('DEFESA'), 'a defesa');
    expect((await j.pular()).status).toBe(204);
    const fim = await p.partida((x) => x.situacao?.situacao === 'AVALIACAO_PRONTA', 'a avaliação');
    expect(daAta(fim, 'VOTOS_REGISTRADOS')).toHaveLength(1);
    expect(daAta(fim, 'VEREDITO_PROFERIDO')).toHaveLength(1);
    expect(fim.problemas).toEqual([]);
    // A fala cortada não volta: depois da defesa, o promotor não fala mais.
    const defesa = daAta(fim, 'FASE_INICIADA').find((e) => e.fase === 'DEFESA')?.seq ?? 0;
    expect(daAta(fim, 'SEGMENTO_FALADO').filter((e) => e.seq > defesa)).toEqual([]);
    expect((await j.pular()).corpo.codigo).toBe('NADA_PARA_PULAR');
  });

  it('recusa enquanto a testemunha responde, com intervenção pendente e em partida que não existe', async (t) => {
    const s = await subir(t, { fake: { atrasoMs: { testemunha: 300 } } });
    const p = await s.abrirPainel();
    const j = await s.jogar();
    await p.partida(naFase('INQUIRICAO'), 'a inquirição');
    await j.comandar({ tipo: 'PERGUNTAR', texto: 'E a hora?' });
    expect((await j.pular()).corpo.codigo).toBe('AGUARDE_RESPOSTA');
    await p.partida((x) => x.chamadas.length === 1, 'a resposta');
    await j.pular();
    const x = await p.partida(
      (r) => daAta(r, 'SEGMENTO_FALADO').some((e) => e.autor === 'PROMOTOR'),
      'a 1ª linha do promotor',
    );
    const linha = daAta(x, 'SEGMENTO_FALADO').find((e) => e.autor === 'PROMOTOR')?.seq ?? 0;
    await j.comandar({ tipo: 'PEDIR_INTERVENCAO', intervencao: 'PELA_ORDEM', linhaContestadaSeq: linha });
    expect((await j.pular()).corpo.codigo).toBe('FALA_PAUSADA');
    expect((await s.pedir('/painel/pular', { sessaoId: 'x' })).status).toBe(404);
    await s.pedir(`/sessoes/${j.id}/abandonar`, {});
    expect((await j.pular()).corpo.codigo).toBe('PARTIDA_PARADA');
  });
});

describe.concurrent('simular falha', () => {
  it('uma vez: o jogo se recupera, e o painel mostra as duas tentativas', async (t) => {
    const s = await subir(t);
    const p = await s.abrirPainel();
    const j = await s.jogar();
    await p.partida(naFase('INQUIRICAO'), 'a inquirição');
    await s.pedir('/painel/falhas', { papel: 'testemunha', falha: { tipo: 'limite', fixa: false } });
    await p.ate((r) => r.ia.papeis.some((x) => x.falhas.length > 0), 'a falha armada');
    await j.comandar({ tipo: 'PERGUNTAR', texto: 'E a hora?' });
    const x = await p.partida((r) => r.chamadas.length === 2, 'as duas tentativas');
    expect(x.chamadas.map((c) => c.situacao)).toEqual(['FALHOU', 'OK']);
    expect(p.ultimo?.ia.papeis.every((q) => q.falhas.length === 0)).toBe(true);
  });

  it('fixa nos jurados: a partida é interrompida, e o painel diz por quê', async (t) => {
    const s = await subir(t);
    const p = await s.abrirPainel();
    const j = await s.jogar();
    await p.partida(naFase('INQUIRICAO'), 'a inquirição');
    await s.pedir('/painel/falhas', { papel: 'jurados', falha: { tipo: 'servidor', fixa: true } });
    for (const fase of ['ACUSACAO', 'DEFESA', 'QUESITOS']) {
      await j.pular();
      await p.partida(naFase(fase), fase);
    }
    const x = await p.partida((r) => r.situacao?.situacao === 'INTERROMPIDA', 'a interrupção');
    expect(x.problemas.at(-1)).toMatchObject({ tipo: 'INTERRUPCAO' });
    expect(x.problemas.at(-1)?.texto).toMatch(/jurados.*529/);
  });

  it('só na IA gravada, só o que o papel sabe imitar, e ligar a real desarma', async (t) => {
    const s = await subir(t);
    const p = await s.abrirPainel();
    const simular = (papel: string, falha: unknown) => s.pedir('/painel/falhas', { papel, falha });
    expect((await simular('juiz', { tipo: 'linha_quebrada', fixa: false })).status).toBe(400);
    expect((await simular('promotor', { tipo: 'linha_quebrada', fixa: false })).status).toBe(204);
    expect((await simular('juiz', { tipo: 'recusa', fixa: true })).status).toBe(204);
    await s.pedir('/painel/ia', { modo: 'real', papel: 'juiz' });
    await p.ate((r) => r.ia.resumo === 'mista', 'a troca');
    expect(p.ultimo?.ia.papeis.filter((x) => x.falhas.length > 0).map((x) => x.papel)).toEqual(['promotor']);
    expect((await simular('juiz', { tipo: 'recusa', fixa: true })).corpo.codigo).toBe('SO_NA_GRAVADA');
    expect((await simular('promotor', null)).status).toBe(204);
    await p.ate((r) => r.ia.papeis.every((x) => x.falhas.length === 0), 'tudo desligado');
  });

  it('cada tipo oferecido derruba mesmo a chamada do papel', async (t) => {
    const s = await subir(t, { velocidade: 600 });
    const p = await s.abrirPainel();
    const j = await s.jogar();
    await p.partida(naFase('INQUIRICAO'), 'a inquirição');
    for (const [i, tipo] of falhasDoPapel('testemunha').slice(0, 5).entries()) {
      await s.pedir('/painel/falhas', { papel: 'testemunha', falha: { tipo, fixa: false } });
      const antes = p.ultimo?.partida?.chamadas.length ?? 0;
      await j.comandar({ tipo: 'PERGUNTAR', texto: `Pergunta ${i}?` });
      const x = await p.partida(
        (r) => daAta(r, 'SEGMENTO_FALADO').filter((e) => e.autor === 'TESTEMUNHA').length === i + 1,
        `a resposta depois de ${tipo}`,
      );
      expect(x.chamadas[antes]?.situacao, tipo).toBe('FALHOU');
    }
    expect(PapelDaIaSchema.options.every((q) => falhasDoPapel(q).length >= 7)).toBe(true);
  });
});

describe.concurrent('o painel não vaza para o jogo', () => {
  it('sem a opção, as rotas não existem', async (t) => {
    const s = await subir(t, { painel: false });
    for (const caminho of ['/painel', '/painel/eventos', '/painel/chamadas/llm-1'])
      expect((await s.pedir(caminho)).corpo?.codigo, caminho).toBe('ROTA_NAO_ENCONTRADA');
    for (const caminho of ['/painel/ia', '/painel/falhas', '/painel/pular'])
      expect((await s.pedir(caminho, { modo: 'real' })).status, caminho).toBe(404);
  });

  it('comando sem JSON é recusado, para outro site aberto no navegador não mexer na partida', async (t) => {
    const s = await subir(t);
    const r = await fetch(`${s.base}/painel/ia`, { method: 'POST', body: '{"modo":"real"}' });
    expect(r.status).toBe(415);
    expect((await fetch(`${s.base}/painel/pular`, { method: 'POST' })).status).toBe(400);
    expect((await s.pedir('/painel/ia', { modo: 'outra' })).corpo.codigo).toBe('PEDIDO_INVALIDO');
    expect((await s.pedir('/painel/nada', {})).status).toBe(404);
  });
});
