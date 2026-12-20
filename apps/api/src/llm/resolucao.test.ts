import { describe, expect, it } from 'vitest';
import { criarLlm, ErroDeConfiguracao, NIVEIS_DO_JOGO } from './fabrica.ts';
import { PERFIS } from './perfis.ts';
import { resolverModelo, validarPerfis } from './resolucao.ts';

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
