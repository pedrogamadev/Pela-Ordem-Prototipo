import { SegmentoSchema } from '@pela-ordem/contracts';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ErroLlm } from './erros.ts';
import { criarLlm, ErroDeConfiguracao } from './fabrica.ts';
import { FilaPorModelo } from './fila.ts';
import { Orcamento } from './orcamento.ts';
import type { ConfigPerfil } from './perfis.ts';
import type { PedidoLlm } from './porta.ts';
import { custoUsd, PRECOS } from './precos.ts';
import { ErroProvedor } from './provedores/erros.ts';
import { type FalhaProgramada, ProvedorFake } from './provedores/fake/fake.ts';
import type { Gravacao } from './provedores/fake/respostas.ts';
import type { ProvedorLlm, RequisicaoNormalizada } from './provedores/tipos.ts';
import { RegistroLlm } from './registro.ts';

type Perfil = 'objeto' | 'fala';

const RespostaSchema = z.object({ resposta: z.string() });
const GRAVACOES: Record<string, Gravacao> = {
  principal: () => JSON.stringify({ resposta: 'principal' }),
  reserva: () => JSON.stringify({ resposta: 'reserva' }),
  'fala-principal': () =>
    Array.from({ length: 6 }, (_, i) => JSON.stringify({ texto: `Frase ${i + 1}.`, emocao: 'neutro' })).join(
      '\n',
    ),
  'fala-reserva': () => JSON.stringify({ texto: 'Frase da reserva.', emocao: 'neutro' }),
};

const PERFIS: Record<Perfil, ConfigPerfil> = {
  objeto: {
    modelo: 'fake:principal',
    reserva: 'fake:reserva',
    temperatura: 0,
    maxTokens: 100,
    timeoutMs: 1000,
    cache: true,
  },
  fala: {
    modelo: 'fake:fala-principal',
    reserva: 'fake:fala-reserva',
    temperatura: 0,
    maxTokens: 100,
    timeoutMs: 1000,
    cache: false,
  },
};

function montar(
  falhas: FalhaProgramada[] = [],
  extra: { orcamento?: Orcamento; perfis?: Record<Perfil, ConfigPerfil> } = {},
) {
  const fake = new ProvedorFake({ gravacoes: GRAVACOES, falhas, pedaco: 7 });
  const esperas: number[] = [];
  const m = criarLlm<Perfil>({
    modo: 'real',
    perfis: extra.perfis ?? PERFIS,
    provedores: [fake],
    ambiente: {},
    esperar: async (ms) => {
      esperas.push(ms);
    },
    ...(extra.orcamento ? { orcamento: extra.orcamento } : {}),
  });
  return { ...m, fake, esperas };
}

const pedido = (perfil: Perfil = 'objeto'): PedidoLlm<z.ZodType, Perfil> => ({
  perfil,
  nivel: 'MEDIO',
  promptVersao: 'teste.v1',
  sistemaEstavel: 'regras',
  mensagens: [{ papel: 'usuario', texto: 'oi' }],
  saida: perfil === 'objeto' ? RespostaSchema : SegmentoSchema,
  sessaoId: 's1',
});

async function coletar(m: ReturnType<typeof montar>) {
  const segs: unknown[] = [];
  let erro: unknown = null;
  try {
    for await (const s of m.llm.gerarSegmentos(pedido('fala'))) segs.push(s);
  } catch (e) {
    erro = e;
  }
  return { segs, erro };
}

describe('LlmServico: retentativas e reserva (gerarObjeto)', () => {
  it('429: repete 2 vezes com espera crescente e responde na 3ª tentativa', async () => {
    const m = montar([{ tipo: 'limite' }, { tipo: 'limite' }]);
    const r = await m.llm.gerarObjeto(pedido());
    expect(r.dado).toEqual({ resposta: 'principal' });
    expect(m.esperas).toEqual([500, 1000]);
    expect(m.registro.chamadas.map((c) => c.sucesso)).toEqual([false, false, true]);
  });

  it('429 três vezes no principal: cai para o modelo reserva', async () => {
    const m = montar([{ tipo: 'limite' }, { tipo: 'servidor' }, { tipo: 'limite' }]);
    const r = await m.llm.gerarObjeto(pedido());
    expect(r.dado).toEqual({ resposta: 'reserva' });
    expect(r.modelo).toBe('fake:reserva');
    expect(m.fake.chamadas).toEqual(['principal', 'principal', 'principal', 'reserva']);
    expect(m.registro.chamadas.at(-1)?.reserva).toBe(true);
  });

  it('timeout conta como falha repetível', async () => {
    const m = montar([{ tipo: 'timeout' }]);
    expect((await m.llm.gerarObjeto(pedido())).dado).toEqual({ resposta: 'principal' });
    expect(m.registro.chamadas[0]?.erro).toMatch(/tempo esgotado/);
  });

  it('sem reserva, depois das retentativas a chamada falha com erro claro', async () => {
    const semReserva = { ...PERFIS, objeto: { ...PERFIS.objeto, reserva: undefined } } as Record<
      Perfil,
      ConfigPerfil
    >;
    const m = montar([{ tipo: 'limite' }, { tipo: 'limite' }, { tipo: 'limite' }], { perfis: semReserva });
    await expect(m.llm.gerarObjeto(pedido())).rejects.toThrow(/falhou no modelo principal/);
  });

  it('recusa do modelo vai direto para a reserva, sem retentar', async () => {
    const m = montar([{ tipo: 'recusa' }]);
    expect((await m.llm.gerarObjeto(pedido())).dado).toEqual({ resposta: 'reserva' });
    expect(m.esperas).toEqual([]);
  });

  it('JSON inválido: 1 nova tentativa no mesmo modelo, sem ir para a reserva', async () => {
    const m = montar([{ tipo: 'json_invalido' }]);
    expect((await m.llm.gerarObjeto(pedido())).dado).toEqual({ resposta: 'principal' });
    expect(m.fake.chamadas).toEqual(['principal', 'principal']);
    expect(m.registro.chamadas[0]?.erro).toMatch(/JSON inválido/);
  });

  it('JSON inválido duas vezes: falha com JSON_INVALIDO', async () => {
    const m = montar([{ tipo: 'json_invalido' }, { tipo: 'json_invalido' }]);
    const erro = await m.llm.gerarObjeto(pedido()).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroLlm);
    expect((erro as ErroLlm).tipo).toBe('JSON_INVALIDO');
  });
});

describe('LlmServico: motivo de parada (gerarObjeto)', () => {
  it('resposta cortada por max_tokens: o corte fica no LlmCall, e não "JSON inválido"', async () => {
    const m = montar([{ tipo: 'corte' }]);
    expect((await m.llm.gerarObjeto(pedido())).dado).toEqual({ resposta: 'principal' });
    expect(m.registro.chamadas[0]).toMatchObject({
      sucesso: false,
      motivoParada: 'max_tokens',
      erro: 'resposta cortada por max_tokens (100)',
    });
    expect(m.registro.chamadas[1]).toMatchObject({ sucesso: true, motivoParada: 'fim' });
  });

  it('a API parou sem cumprir o schema: a resposta não vale, mesmo que passe no Zod', async () => {
    let n = 0;
    class SemSchema extends ProvedorFake {
      override async gerar(req: RequisicaoNormalizada) {
        const r = await super.gerar(req);
        return ++n === 1 ? { ...r, parada: 'schema' as const } : r;
      }
    }
    const { llm, registro } = criarLlm<Perfil>({
      modo: 'real',
      perfis: PERFIS,
      provedores: [new SemSchema({ gravacoes: GRAVACOES })],
      ambiente: {},
    });
    expect((await llm.gerarObjeto(pedido())).dado).toEqual({ resposta: 'principal' });
    expect(registro.chamadas[0]?.erro).toMatch(/JSON inválido: a API parou sem cumprir o schema/);
  });
});

describe('LlmServico: custo de stream interrompido', () => {
  const uso = { entrada: 1000, saida: 1, cacheLeitura: 200, cacheEscrita: 300 };
  const linha = `${JSON.stringify({ texto: 'Senhores jurados.', emocao: 'neutro' })}\n`;
  const preco = PRECOS['anthropic:claude-sonnet-5-5'];
  if (!preco) throw new Error('sem preço');

  /** Provedor pago de mentira: informa a entrada, manda `linhas` linhas e, se `cai`, perde a conexão. */
  function pago(o: { linhas: number; cai: boolean }) {
    const provedor: ProvedorLlm = {
      id: 'anthropic',
      capacidades: { saidaEstruturada: true, cacheExplicito: true, streaming: true },
      gerar: async () => ({ texto: '{}', uso, parada: 'fim' }),
      async *stream() {
        yield { tipo: 'uso', uso };
        for (let i = 0; i < o.linhas; i++) yield { tipo: 'texto', texto: linha };
        if (o.cai) throw new ErroProvedor('conexao', 'caiu');
        yield { tipo: 'fim', uso: { ...uso, saida: 40 }, parada: 'fim' };
      },
    };
    const fala = { ...PERFIS.fala, modelo: 'anthropic:claude-sonnet-5-5', reserva: undefined };
    return criarLlm<Perfil>({
      modo: 'real',
      perfis: { ...PERFIS, objeto: fala, fala } as Record<Perfil, ConfigPerfil>,
      provedores: [provedor],
      ambiente: { ANTHROPIC_API_KEY: 'x' },
      orcamento: new Orcamento(1),
      esperar: async () => {},
    });
  }
  const saidaEstimada = (linhas: number) => 1 + Math.ceil((linhas * linha.length) / 3);

  it('queda no meio da fala: entrada informada e saída estimada entram no LlmCall e no orçamento', async () => {
    const m = pago({ linhas: 3, cai: true });
    await expect(
      (async () => {
        for await (const _ of m.llm.gerarSegmentos(pedido('fala')));
      })(),
    ).rejects.toThrow(/parou depois de 3 segmento/);
    const esperado = custoUsd(preco, { ...uso, saida: saidaEstimada(3) });
    expect(m.registro.chamadas).toHaveLength(1);
    expect(m.registro.chamadas[0]).toMatchObject({
      sucesso: false,
      usoParcial: true,
      tokensEntrada: 1000,
      tokensCacheLeitura: 200,
      tokensCacheEscrita: 300,
      tokensSaida: saidaEstimada(3),
      custoUsd: esperado,
    });
    expect(esperado).toBeGreaterThan(0);
    expect(m.orcamento.gastoUsd).toBeCloseTo(esperado, 12);
  });

  it('cancelamento por quem consome (prazo vencido) também entra na conta', async () => {
    const m = pago({ linhas: 5, cai: false });
    for await (const _ of m.llm.gerarSegmentos(pedido('fala'))) break;
    const esperado = custoUsd(preco, { ...uso, saida: saidaEstimada(1) });
    expect(m.registro.chamadas[0]).toMatchObject({ sucesso: true, usoParcial: true, custoUsd: esperado });
    expect(m.registro.chamadas[0]).not.toHaveProperty('motivoParada');
    expect(m.orcamento.gastoUsd).toBeCloseTo(esperado, 12);
  });

  it('queda antes do 1º segmento: a tentativa perdida também é paga', async () => {
    const m = pago({ linhas: 0, cai: true });
    await expect(
      (async () => {
        for await (const _ of m.llm.gerarSegmentos(pedido('fala')));
      })(),
    ).rejects.toThrow(/falhou/);
    expect(m.registro.chamadas).toHaveLength(2);
    expect(m.orcamento.gastoUsd).toBeCloseTo(2 * custoUsd(preco, uso), 12);
  });

  it('stream que chega ao fim usa o uso final do provedor, sem estimativa', async () => {
    const m = pago({ linhas: 3, cai: false });
    for await (const _ of m.llm.gerarSegmentos(pedido('fala')));
    expect(m.registro.chamadas[0]).toMatchObject({ sucesso: true, tokensSaida: 40, motivoParada: 'fim' });
    expect(m.registro.chamadas[0]).not.toHaveProperty('usoParcial');
  });
});

describe('LlmServico: stream em NDJSON (gerarSegmentos)', () => {
  it('libera cada linha válida assim que fecha, mesmo com pedaços cortando a linha no meio', async () => {
    const { segs, erro } = await coletar(montar());
    expect(erro).toBeNull();
    expect(segs).toHaveLength(6);
  });

  it('linha NDJSON quebrada é descartada e contada, e a fala segue', async () => {
    const m = montar([{ tipo: 'linha_quebrada' }]);
    const { segs, erro } = await coletar(m);
    expect(erro).toBeNull();
    expect(segs).toHaveLength(6);
    expect(m.registro.chamadas[0]?.linhasInvalidas).toBe(1);
    expect(m.registro.chamadas[0]?.segmentosValidos).toBe(6);
  });

  it('queda antes do 1º segmento: mais 1 tentativa no mesmo modelo', async () => {
    const m = montar([{ tipo: 'queda_antes' }]);
    const { segs, erro } = await coletar(m);
    expect(erro).toBeNull();
    expect(segs).toHaveLength(6);
    expect(m.fake.chamadas).toEqual(['fala-principal', 'fala-principal']);
  });

  it('timeout antes do 1º segmento duas vezes: vai para a reserva', async () => {
    const m = montar([{ tipo: 'timeout' }, { tipo: 'queda_antes' }]);
    const { segs, erro } = await coletar(m);
    expect(erro).toBeNull();
    expect(segs).toEqual([{ texto: 'Frase da reserva.', emocao: 'neutro' }]);
    expect(m.fake.chamadas).toEqual(['fala-principal', 'fala-principal', 'fala-reserva']);
  });

  it('queda depois de segmentos liberados: não repete e avisa quantos já saíram', async () => {
    const m = montar([{ tipo: 'queda_depois' }]);
    const { segs, erro } = await coletar(m);
    expect(segs).toHaveLength(3);
    expect(erro).toBeInstanceOf(ErroLlm);
    expect((erro as ErroLlm).tipo).toBe('STREAM_INTERROMPIDO');
    expect((erro as ErroLlm).segmentosLiberados).toBe(3);
    expect(m.fake.chamadas).toEqual(['fala-principal']);
    expect(m.registro.chamadas[0]?.sucesso).toBe(false);
  });

  it('fala cortada por max_tokens: não vira sucesso nem linha inválida, e avisa quantos já saíram', async () => {
    const m = montar([{ tipo: 'corte' }]);
    const { segs, erro } = await coletar(m);
    expect(segs).toHaveLength(3);
    expect((erro as ErroLlm).tipo).toBe('STREAM_INTERROMPIDO');
    expect((erro as ErroLlm).segmentosLiberados).toBe(3);
    expect(m.registro.chamadas).toHaveLength(1);
    expect(m.registro.chamadas[0]).toMatchObject({
      sucesso: false,
      motivoParada: 'max_tokens',
      erro: 'resposta cortada por max_tokens (100)',
      linhasInvalidas: 0,
    });
  });

  it('corte antes do 1º segmento (o pensamento gastou o teto): tenta de novo no mesmo modelo', async () => {
    const m = montar([{ tipo: 'corte' }], {
      perfis: { ...PERFIS, fala: { ...PERFIS.fala, modelo: 'fake:fala-reserva' } },
    });
    const { segs, erro } = await coletar(m);
    expect(erro).toBeNull();
    expect(segs).toEqual([{ texto: 'Frase da reserva.', emocao: 'neutro' }]);
    expect(m.registro.chamadas.map((c) => [c.sucesso, c.motivoParada])).toEqual([
      [false, 'max_tokens'],
      [true, 'fim'],
    ]);
  });

  it('registra o tempo até o 1º segmento válido', async () => {
    const m = montar();
    await coletar(m);
    expect(m.registro.chamadas[0]?.latenciaPrimeiroSegmentoMs).toBeTypeOf('number');
  });
});

describe('LlmServico: limites do provedor', () => {
  const uso = { entrada: 1, saida: 1, cacheLeitura: 0, cacheEscrita: 0 };
  const segmento = `${JSON.stringify({ texto: 'Senhores.', emocao: 'neutro' })}\n`;
  const minuto = () => new ErroProvedor('limite', 'por minuto', 429, undefined, { esperaMs: 21_000 });
  const dia = () => new ErroProvedor('cota', 'do dia', 429);

  /** Cada chamada consome uma falha da lista; sem falha, responde. Guarda o modelo de cada chamada. */
  function comFalhas(falhas: ErroProvedor[], fila?: FilaPorModelo) {
    const modelos: string[] = [];
    const esperas: number[] = [];
    const chamar = (modelo: string) => {
      modelos.push(modelo);
      const falha = falhas.shift();
      if (falha) throw falha;
    };
    const provedor: ProvedorLlm = {
      id: 'fake',
      capacidades: { saidaEstruturada: false, cacheExplicito: false, streaming: true },
      gerar: async (req) => {
        chamar(req.modelo);
        return { texto: '{"resposta":"ok"}', uso, parada: 'fim' };
      },
      async *stream(req) {
        chamar(req.modelo);
        yield { tipo: 'uso', uso };
        yield { tipo: 'texto', texto: segmento };
        yield { tipo: 'fim', uso, parada: 'fim' };
      },
    };
    const m = criarLlm<Perfil>({
      modo: 'real',
      perfis: PERFIS,
      provedores: [provedor],
      ambiente: {},
      esperar: async (ms) => {
        esperas.push(ms);
      },
      ...(fila ? { fila } : {}),
    });
    const falar = async () => {
      for await (const _ of m.llm.gerarSegmentos(pedido('fala')));
    };
    return { ...m, modelos, esperas, falar };
  }

  it('429 por minuto: espera o que o provedor pediu e repete no mesmo modelo, no máximo 2 vezes', async () => {
    const objeto = comFalhas([minuto(), minuto()]);
    await objeto.llm.gerarObjeto(pedido());
    expect(objeto.modelos).toEqual(['principal', 'principal', 'principal']);
    expect(objeto.esperas).toEqual([21_000, 21_000]);

    const fala = comFalhas([minuto(), minuto(), minuto()]);
    await fala.falar();
    expect(fala.modelos).toEqual(['fala-principal', 'fala-principal', 'fala-principal', 'fala-reserva']);
    expect(fala.esperas).toEqual([21_000, 21_000]);
  });

  it('429 do dia: vai para a reserva na hora, sem esperar nem repetir', async () => {
    const objeto = comFalhas([dia()]);
    await objeto.llm.gerarObjeto(pedido());
    expect([objeto.modelos, objeto.esperas]).toEqual([['principal', 'reserva'], []]);

    const fala = comFalhas([dia()]);
    await fala.falar();
    expect([fala.modelos, fala.esperas]).toEqual([['fala-principal', 'fala-reserva'], []]);
  });

  it('a fila segura a chamada que passa do limite do modelo, e a retentativa também ocupa vaga', async () => {
    const m = comFalhas([minuto()], new FilaPorModelo({ 'fake:principal': 2 }));
    await m.llm.gerarObjeto(pedido());
    expect(m.esperas).toEqual([21_000]);
    await m.llm.gerarObjeto(pedido());
    expect(m.esperas).toHaveLength(2);
    expect(m.esperas[1]).toBeGreaterThan(60_000);
  });

  it('registra o tempo até o primeiro texto e o motivo do bloqueio', async () => {
    const recusa = new ErroProvedor('recusa', 'recusou', undefined, undefined, { bloqueio: 'SAFETY' });
    const m = comFalhas([recusa]);
    await m.falar();
    expect(m.registro.chamadas[0]).toMatchObject({ sucesso: false, bloqueio: 'SAFETY' });
    expect(m.registro.chamadas[1]?.latenciaPrimeiroTokenMs).toBeTypeOf('number');
    expect(m.registro.chamadas[1]).not.toHaveProperty('bloqueio');
  });
});

describe('LlmServico: limites, cache e custo', () => {
  it('a folga para o modelo pensar entra na estimativa que protege o orçamento', async () => {
    const chamar = (tokensParaPensar: number) => {
      const provedor: ProvedorLlm = {
        id: 'anthropic',
        capacidades: { saidaEstruturada: true, cacheExplicito: false, streaming: true, tokensParaPensar },
        gerar: async () => ({
          texto: '{}',
          uso: { entrada: 1, saida: 1, cacheLeitura: 0, cacheEscrita: 0 },
          parada: 'fim',
        }),
        async *stream() {},
      };
      const objeto = { ...PERFIS.objeto, modelo: 'anthropic:claude-sonnet-5-5', reserva: undefined };
      const { llm } = criarLlm<Perfil>({
        modo: 'real',
        perfis: { objeto, fala: objeto } as Record<Perfil, ConfigPerfil>,
        provedores: [provedor],
        ambiente: { ANTHROPIC_API_KEY: 'x' },
        orcamento: new Orcamento(0.1),
      });
      return llm.gerarObjeto({ ...pedido('objeto'), saida: z.object({}) });
    };
    await expect(chamar(0)).resolves.toMatchObject({ dado: {} });
    // 100 mil tokens de saída a US$ 10 por milhão passam do teto de US$ 0,10.
    await expect(chamar(100_000)).rejects.toMatchObject({ tipo: 'ORCAMENTO_ESGOTADO' });
  });

  it('orçamento em memória: ao atingir, a chamada falha com erro claro, sem chamar o provedor', async () => {
    const m = montar([], { orcamento: new Orcamento(0) });
    // O fake custa zero; um gasto anterior basta para esgotar um orçamento zerado.
    m.orcamento.somar(0.01);
    const erro = await m.llm.gerarObjeto(pedido()).catch((e: unknown) => e);
    expect((erro as ErroLlm).tipo).toBe('ORCAMENTO_ESGOTADO');
    expect((erro as ErroLlm).fatal).toBe(true);
    expect((erro as Error).message).toMatch(/Orçamento de IA esgotado/);
    expect(m.fake.chamadas).toEqual([]);
  });

  it('teto de 60 chamadas por partida', async () => {
    const m = montar();
    for (let i = 0; i < 60; i++) await m.llm.gerarObjeto(pedido());
    const erro = await m.llm.gerarObjeto(pedido()).catch((e: unknown) => e);
    expect((erro as ErroLlm).tipo).toBe('LIMITE_DE_CHAMADAS');
  });

  it('cache por perfil: liga só no perfil com cache e só em provedor com cache explícito', async () => {
    const vistos: RequisicaoNormalizada[] = [];
    class FakeComCache extends ProvedorFake {
      override readonly capacidades = { saidaEstruturada: false, cacheExplicito: true, streaming: true };
      override async gerar(req: RequisicaoNormalizada) {
        vistos.push(req);
        return super.gerar(req);
      }
      override stream(req: RequisicaoNormalizada) {
        vistos.push(req);
        return super.stream(req);
      }
    }
    const fake = new FakeComCache({ gravacoes: GRAVACOES });
    const { llm } = criarLlm<Perfil>({ modo: 'real', perfis: PERFIS, provedores: [fake], ambiente: {} });
    await llm.gerarObjeto(pedido('objeto'));
    for await (const _ of llm.gerarSegmentos(pedido('fala'))) break;
    expect(vistos.map((r) => r.cache)).toEqual([true, false]);
  });

  it('custo com escrita e leitura de cache, na tabela de preços', () => {
    const haiku = PRECOS['anthropic:claude-haiku-5-5'];
    if (!haiku) throw new Error('sem preço');
    const uso = { entrada: 1_000_000, saida: 1_000_000, cacheLeitura: 1_000_000, cacheEscrita: 1_000_000 };
    expect(custoUsd(haiku, uso)).toBeCloseTo(0.1 + 0.5 + 0.01 + 0.125, 10);
    expect(PRECOS['anthropic:claude-sonnet-5-5']).toEqual({
      entrada: 2,
      saida: 10,
      cacheLeitura: 0.1,
      cacheEscrita: 2.5,
    });
    expect(PRECOS['anthropic:claude-sonnet-5-6']).toEqual({
      entrada: 2,
      saida: 10,
      cacheLeitura: 0.1,
      cacheEscrita: 2.5,
    });
  });

  it('a validação dos perfis para antes da 1ª chamada quando falta preço', () => {
    const semPreco = { ...PERFIS, objeto: { ...PERFIS.objeto, modelo: 'anthropic:claude-inexistente' } };
    expect(() =>
      criarLlm<Perfil>({
        modo: 'real',
        perfis: semPreco,
        provedores: [new ProvedorFake()],
        registro: new RegistroLlm(),
        ambiente: { ANTHROPIC_API_KEY: 'x' },
      }),
    ).toThrow(ErroDeConfiguracao);
  });
});
