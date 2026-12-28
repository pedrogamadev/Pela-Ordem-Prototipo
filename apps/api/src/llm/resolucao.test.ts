import { describe, expect, it } from 'vitest';
import { criarLlm, ErroDeConfiguracao, lerModoIa, NIVEIS_DO_JOGO } from './fabrica.ts';
import { PERFIS } from './perfis.ts';
import { precoDe } from './precos.ts';
import { PROVEDORES_CONHECIDOS, resolverModelo, validarPerfis } from './resolucao.ts';

describe('resolução do modelo de cada perfil', () => {
  it('porNivel vale antes do modelo do perfil', () => {
    expect(resolverModelo(PERFIS.promotor, 'promotor', 'FACIL', { modo: 'real' }).modelo).toBe(
      'anthropic:claude-haiku-5-5',
    );
    expect(resolverModelo(PERFIS.promotor, 'promotor', 'MEDIO', { modo: 'real' }).modelo).toBe(
      'anthropic:claude-sonnet-5-5',
    );
  });

  it('LLM_<PERFIL> no ambiente vale antes de porNivel', () => {
    const r = resolverModelo(PERFIS.promotor, 'promotor', 'FACIL', {
      modo: 'real',
      ambiente: { LLM_PROMOTOR: 'anthropic:claude-sonnet-5-5' },
    });
    expect(r.modelo).toBe('anthropic:claude-sonnet-5-5');
  });

  it('a sobrescrita do eval vale antes do ambiente', () => {
    const r = resolverModelo(PERFIS.juiz, 'juiz', 'MEDIO', {
      modo: 'real',
      ambiente: { LLM_JUIZ: 'anthropic:claude-haiku-5-5' },
      sobrescritas: { juiz: 'anthropic:claude-sonnet-5-5' },
    });
    expect(r.modelo).toBe('anthropic:claude-sonnet-5-5');
  });

  it('a reserva acompanha o perfil e some quando é o próprio modelo', () => {
    expect(resolverModelo(PERFIS.promotor, 'promotor', 'MEDIO', { modo: 'real' }).reserva).toBe(
      'anthropic:claude-haiku-5-5',
    );
    expect(resolverModelo(PERFIS.promotor, 'promotor', 'FACIL', { modo: 'real' }).reserva).toBeUndefined();
  });

  it('com --ia fake, tudo resolve para fake:<perfil>', () => {
    for (const perfil of Object.keys(PERFIS) as (keyof typeof PERFIS)[]) {
      expect(resolverModelo(PERFIS[perfil], perfil, 'MEDIO', { modo: 'fake' })).toEqual({
        modelo: `fake:${perfil}`,
      });
    }
  });
});

describe('LLM_PROVEDOR escolhe a IA do sistema inteiro', () => {
  const google = { LLM_PROVEDOR: 'google', GEMINI_API_KEY: 'presente' };

  it('troca todos os papéis de provedor; no Google, só o avaliador usa o modelo forte, com o rápido de reserva', () => {
    const o = { modo: 'real', ambiente: google } as const;
    for (const perfil of ['promotor', 'testemunha', 'juiz', 'jurados'] as const)
      for (const nivel of NIVEIS_DO_JOGO)
        expect(resolverModelo(PERFIS[perfil], perfil, nivel, o).modelo).toBe('google:gemini-3.5-flash-lite');
    // Nos jurados o forte é só a reserva: sem os votos, a partida se perde.
    expect(resolverModelo(PERFIS.jurados, 'jurados', 'MEDIO', o).reserva).toBe('google:gemini-3.8-flash');
    expect(resolverModelo(PERFIS.avaliador, 'avaliador', 'MEDIO', o)).toEqual({
      modelo: 'google:gemini-3.8-flash',
      reserva: 'google:gemini-3.5-flash-lite',
    });
    expect(criarLlm({ modo: 'real', ambiente: google, provedores: [] }).modelos).toEqual([
      'google:gemini-3.5-flash-lite',
      'google:gemini-3.8-flash',
    ]);
  });

  it('pede só a chave da IA escolhida', () => {
    expect(validarPerfis(PERFIS, NIVEIS_DO_JOGO, { modo: 'real', ambiente: google })).toEqual([]);
    const erros = validarPerfis(PERFIS, NIVEIS_DO_JOGO, {
      modo: 'real',
      ambiente: { LLM_PROVEDOR: 'google', ANTHROPIC_API_KEY: 'presente' },
    });
    expect(erros.length).toBeGreaterThan(0);
    for (const e of erros) expect(e).toContain('precisa de GEMINI_API_KEY em apps/api/.env');
  });

  it('LLM_<PERFIL> passa por cima da regra do modelo forte', () => {
    const ambiente = { ...google, LLM_PROMOTOR: 'forte' };
    expect(resolverModelo(PERFIS.promotor, 'promotor', 'MEDIO', { modo: 'real', ambiente }).modelo).toBe(
      'google:gemini-3.8-flash',
    );
  });

  it('LLM_<PERFIL> continua valendo para um papel só, e a reserva dele vem do mesmo provedor', () => {
    const o = { modo: 'real', ambiente: { LLM_PROMOTOR: 'google:gemini-3.8-flash' } } as const;
    expect(resolverModelo(PERFIS.promotor, 'promotor', 'MEDIO', o).reserva).toBe(
      'google:gemini-3.5-flash-lite',
    );
    expect(resolverModelo(PERFIS.juiz, 'juiz', 'MEDIO', o).modelo).toBe('anthropic:claude-haiku-5-5');
  });

  it('valor desconhecido diz quais existem', () => {
    expect(
      validarPerfis(PERFIS, NIVEIS_DO_JOGO, { modo: 'real', ambiente: { LLM_PROVEDOR: 'gemini' } }),
    ).toEqual(['LLM_PROVEDOR="gemini" não é uma IA disponível. Em apps/api/.env, use anthropic ou google']);
  });

  it('sem --ia, a IA escolhida liga a real; sem as duas, a gravada; --ia sempre manda', () => {
    expect(lerModoIa(undefined, google)).toBe('real');
    expect(lerModoIa(undefined, {})).toBe('fake');
    expect(lerModoIa(undefined, { LLM_PROVEDOR: ' ' })).toBe('fake');
    expect(lerModoIa('fake', google)).toBe('fake');
    expect(lerModoIa('real', {})).toBe('real');
    expect(() => lerModoIa('gemini', {})).toThrow('--ia precisa ser fake ou real');
  });

  it('todo modelo de todo provedor tem preço', () => {
    for (const [provedor, { modelos }] of Object.entries(PROVEDORES_CONHECIDOS))
      for (const modelo of Object.values(modelos ?? {}))
        expect([modelo, precoDe(`${provedor}:${modelo}`)]).toEqual([modelo, expect.anything()]);
  });
});

describe('validação dos perfis antes de qualquer chamada', () => {
  it('sem chave, diz qual perfil, qual nível e o que falta', () => {
    const erros = validarPerfis(PERFIS, NIVEIS_DO_JOGO, { modo: 'real', ambiente: {} });
    expect(erros).toContain(
      'perfil promotor, nível MEDIO: o modelo anthropic:claude-sonnet-5-5 precisa de ANTHROPIC_API_KEY em apps/api/.env',
    );
    expect(erros).toContain(
      'perfil testemunha, nível FACIL: o modelo anthropic:claude-haiku-5-5 precisa de ANTHROPIC_API_KEY em apps/api/.env',
    );
  });

  it('com a chave, os perfis padrão passam em todos os níveis do jogo', () => {
    expect(
      validarPerfis(PERFIS, NIVEIS_DO_JOGO, { modo: 'real', ambiente: { ANTHROPIC_API_KEY: 'presente' } }),
    ).toEqual([]);
  });

  it('provedor não registrado e modelo sem preço aparecem com perfil e nível', () => {
    const erros = validarPerfis(PERFIS, ['MEDIO'], {
      modo: 'real',
      ambiente: {
        ANTHROPIC_API_KEY: 'presente',
        LLM_JUIZ: 'openai:gpt-x',
        LLM_JURADOS: 'anthropic:claude-opus-5-5',
      },
    });
    expect(erros).toContain(
      'perfil juiz, nível MEDIO: provedor "openai" não registrado (modelo openai:gpt-x)',
    );
    expect(erros).toContain(
      'perfil jurados, nível MEDIO: o modelo anthropic:claude-opus-5-5 não tem preço em apps/api/src/llm/precos.ts',
    );
  });

  it('com --ia fake, nada falta: sem chave e sem custo', () => {
    expect(validarPerfis(PERFIS, NIVEIS_DO_JOGO, { modo: 'fake', ambiente: {} })).toEqual([]);
    expect(() => criarLlm({ modo: 'fake', ambiente: {} })).not.toThrow();
  });

  it('a fábrica não sobe com perfil inválido', () => {
    expect(() => criarLlm({ modo: 'real', ambiente: {} })).toThrow(ErroDeConfiguracao);
  });

  it('cache ligado só na testemunha e no juiz', () => {
    const comCache = Object.entries(PERFIS)
      .filter(([, c]) => c.cache)
      .map(([p]) => p);
    expect(comCache.sort()).toEqual(['juiz', 'testemunha']);
  });
});
