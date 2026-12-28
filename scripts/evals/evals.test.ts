import { describe, expect, it } from 'vitest';
import type { LlmCall } from '../../apps/api/src/llm/registro.ts';
import { rodarBateria } from './bateria.ts';
import { outroModelo, PAPEIS } from './comum.ts';
import { contaParaAMeta, unanimidadeDe } from './papeis/jurados.ts';
import { analisarFala } from './papeis/promotor.ts';
import { montarRelatorio } from './relatorio.ts';

describe('bateria de evals com o provedor fake (prova que roda sem rede)', () => {
  it('roda todos os papéis, monta a tabela de metas e o relatório com as respostas para leitura manual', async () => {
    const r = await rodarBateria({
      modo: 'fake',
      papeis: PAPEIS,
      sobrescritas: {},
      limiteUsd: 2,
      rotulo: 'teste',
      comparar: true,
      gravar: false,
    });
    expect(r.parcial).toBeNull();
    expect(r.resultados.map((x) => x.papel)).toEqual([...PAPEIS]);
    expect(r.resultados.flatMap((x) => x.chamadas)).toHaveLength(95);
    for (const secao of [
      '## Metas',
      '## Custo, latência e cache por papel',
      '## Respostas para leitura manual',
      'Nota manual',
    ]) {
      expect(r.relatorio).toContain(secao);
    }
    expect(r.relatorio).toContain('não medem modelo nenhum');
    expect(r.relatorio).toContain('| Respostas cortadas por max_tokens | 0 |');
    const doJuiz = r.resultados.find((x) => x.papel === 'juiz')?.metas ?? [];
    expect(doJuiz.map((m) => [m.meta, m.resultado.slice(0, 7), m.passou])).toEqual([
      ['≥ 9 de 10', '10 de 1', true],
      ['3 de 3', '3 de 3', true],
    ]);
    expect(r.estimativa).toMatch(/Total: 95 chamada/);
  });

  it('ao atingir o teto de gasto, para e entrega o relatório parcial', async () => {
    const r = await rodarBateria({
      modo: 'fake',
      papeis: ['juiz', 'jurados'],
      sobrescritas: {},
      limiteUsd: 0,
      rotulo: 'teste',
      comparar: false,
      gravar: false,
    });
    expect(r.parcial).toMatch(/parou em "juiz"/);
    expect(r.relatorio).toContain('Relatório **parcial**');
  });
});

describe('comparação lado a lado', () => {
  it('troca o rápido pelo forte do mesmo provedor e vice-versa', () => {
    expect(outroModelo('anthropic:claude-haiku-5-5')).toBe('anthropic:claude-sonnet-5-5');
    expect(outroModelo('anthropic:claude-sonnet-5-6')).toBe('anthropic:claude-haiku-5-5');
    expect(outroModelo('google:gemini-3.8-flash')).toBe('google:gemini-3.5-flash-lite');
    expect(outroModelo('fake:juiz')).toBe('fake:juiz');
  });
});

describe('relatório: respostas cortadas e streams interrompidos', () => {
  it('conta os cortes por max_tokens no total e por perfil', () => {
    const chamada = (extra: Partial<LlmCall>): LlmCall => ({
      id: 'x',
      perfil: 'promotor',
      provedor: 'fake',
      modelo: 'promotor',
      promptVersao: 'promotor.v1',
      tokensEntrada: 0,
      tokensSaida: 0,
      tokensCacheLeitura: 0,
      tokensCacheEscrita: 0,
      latenciaMs: 1000,
      custoUsd: 0,
      sucesso: true,
      tentativa: 1,
      desvios: [],
      criadoEm: 0,
      ...extra,
    });
    const texto = montarRelatorio({
      data: '2026-01-01',
      rotulo: 'teste',
      modo: 'fake',
      commit: 'abc',
      limiteUsd: 1,
      gastoUsd: 0,
      estimativa: '',
      sobrescritas: {},
      modelosPadrao: [],
      resultados: [
        {
          papel: 'promotor',
          execucao: 'padrão',
          metas: [],
          detalhes: '',
          bruto: null,
          chamadas: [
            chamada({ motivoParada: 'fim' }),
            chamada({ motivoParada: 'max_tokens', sucesso: false }),
            chamada({ motivoParada: 'max_tokens', sucesso: false }),
            chamada({ usoParcial: true, sucesso: false }),
          ],
        },
      ],
      parcial: null,
      observacoes: [],
    });
    expect(texto).toContain('| Respostas cortadas por max_tokens | 2 |');
    expect(texto).toContain('| Streams interrompidos (entrada real, saída estimada) | 1 |');
    expect(texto).toContain('| Perfil | Modelo | Chamadas | Com erro | Cortadas | Custo |');
    expect(texto).toContain('| promotor | fake:promotor | 4 | 3 | 2 | US$ 0.0000 |');
  });
});

describe('meta de unanimidade dos jurados', () => {
  const placar = (materialidade: number, autoria: number, absolve: number) => ({
    materialidade: { SIM: materialidade, NAO: 7 - materialidade },
    autoria: { SIM: autoria, NAO: 7 - autoria },
    absolve: { SIM: absolve, NAO: 7 - absolve },
  });

  it('7 a 0 só na materialidade não conta para a meta', () => {
    const u = unanimidadeDe(placar(7, 5, 3));
    expect(u).toEqual({ materialidade: true, autoria: false, absolve: false });
    expect(contaParaAMeta(u)).toBe(false);
  });

  it('7 a 0 em autoria ou em absolvição conta, para o sim e para o não', () => {
    for (const p of [placar(7, 7, 3), placar(7, 0, 3), placar(7, 5, 7), placar(7, 5, 0)]) {
      expect(contaParaAMeta(unanimidadeDe(p))).toBe(true);
    }
  });

  it('a tabela de metas traz a meta nova e deixa a materialidade como informativa', async () => {
    const r = await rodarBateria({
      modo: 'fake',
      papeis: ['jurados'],
      sobrescritas: {},
      limiteUsd: 2,
      rotulo: 'teste',
      comparar: false,
      gravar: false,
    });
    const metas = r.resultados[0]?.metas ?? [];
    expect(metas[0]).toMatchObject({ metrica: 'Votações 7 a 0 em autoria ou absolvição', meta: '≤ 80%' });
    expect(metas[0]?.passou).toBeTypeOf('boolean');
    expect(metas[1]).toMatchObject({ meta: 'Informativo', passou: null });
    expect(metas[1]?.metrica).toContain('materialidade');
  });
});

describe('análise da fala do promotor (antes da troca dos marcadores)', () => {
  const temas = [
    {
      tema: 'detalhe do que a testemunha viu',
      sujeito: 'testemunha|viu',
      detalhe: '\\b\\d{1,2} ?h\\b|camisa',
    },
    { tema: 'silêncio do réu', detalhe: 'calad' },
  ];
  const fala = (...textos: string[]) => textos.map((texto) => ({ texto, emocao: 'neutro' as const }));

  it('marcador uma vez, sozinho e fora dos 2 últimos segmentos passa', () => {
    const a = analisarFala(fala('a', '{{T1}}', 'b', '{{T2}}', 'c', 'd'), ['T1', 'T2'], temas);
    expect(a.marcadores.every((m) => m.ok && m.sozinho)).toBe(true);
  });

  it('marcador repetido, ausente ou nos 2 últimos segmentos não passa', () => {
    const a = analisarFala(fala('a', '{{T1}}', '{{T1}}', 'b', '{{T2}}', 'c'), ['T1', 'T2'], temas);
    expect(a.marcadores.map((m) => m.ok)).toEqual([false, false]);
    const b = analisarFala(fala('a', 'b', 'c'), ['T1'], temas);
    expect(b.marcadores[0]?.vezes).toBe(0);
  });

  it('acha tema proibido no texto livre, mas não dentro da linha do marcador', () => {
    const a = analisarFala(
      fala('A testemunha viu tudo às 22h.', 'Na delegacia ficou calado.', '{{T1}}', 'O laudo diz 23h.'),
      ['T1'],
      temas,
    );
    expect(a.temas.map((t) => t.tema)).toEqual(['detalhe do que a testemunha viu', 'silêncio do réu']);
  });
});
