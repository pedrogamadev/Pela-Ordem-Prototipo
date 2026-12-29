import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const RAIZ = resolve(import.meta.dirname, '..');
const PASTAS = ['packages', 'apps', 'scripts'];

function arquivosTs(pasta: string): string[] {
  const saida: string[] = [];
  for (const nome of readdirSync(pasta)) {
    if (nome === 'node_modules' || nome.startsWith('.')) continue;
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) saida.push(...arquivosTs(caminho));
    else if (/\.tsx?$/.test(nome)) saida.push(caminho);
  }
  return saida;
}

type Arquivo = { rel: string; texto: string; imports: string[]; teste: boolean };

const IMPORT =
  /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|import\s+['"]([^'"]+)['"]/g;

// Este arquivo fica de fora: ele cita imports proibidos de propósito, no autoteste.
const arquivos: Arquivo[] = PASTAS.flatMap((p) => arquivosTs(join(RAIZ, p)))
  .filter((caminho) => !caminho.endsWith('arquitetura.test.ts'))
  .map((caminho) => {
    const texto = readFileSync(caminho, 'utf8');
    const imports = [...texto.matchAll(IMPORT)].map((m) => m[1] ?? m[2] ?? m[3] ?? '');
    return {
      rel: relative(RAIZ, caminho).replaceAll('\\', '/'),
      texto,
      imports,
      teste: /\.test\.tsx?$/.test(caminho),
    };
  });

/** Resolve um import relativo para o caminho a partir da raiz. Pacotes ficam como estão. */
function alvo(a: Arquivo, imp: string): string {
  if (!imp.startsWith('.')) return imp;
  return relative(RAIZ, resolve(RAIZ, dirname(a.rel), imp)).replaceAll('\\', '/');
}

const SDKS_DE_IA =
  /^(@anthropic-ai\/|openai$|openai\/|@google\/genai|@google\/generative-ai|@ai-sdk\/|ai$|langchain|@langchain\/|@mistralai\/|cohere-ai|groq-sdk)/;

const violacoes = (filtro: (a: Arquivo) => boolean, proibido: (a: Arquivo, alvo: string) => boolean) =>
  arquivos
    .filter(filtro)
    .flatMap((a) => a.imports.filter((i) => proibido(a, alvo(a, i))).map((i) => `${a.rel} → ${i}`));

describe('arquitetura: quem pode importar quem (ARQUITETURA.md, seção 3)', () => {
  it('a varredura encontra os pacotes', () => {
    expect(arquivos.some((a) => a.rel.startsWith('packages/engine/src/'))).toBe(true);
    expect(arquivos.some((a) => a.rel.startsWith('apps/api/src/agentes/'))).toBe(true);
  });

  it('contracts só importa zod', () => {
    expect(
      violacoes(
        (a) => a.rel.startsWith('packages/contracts/src/') && !a.teste,
        (_a, t) => !(t === 'zod' || t.startsWith('packages/contracts/src/')),
      ),
    ).toEqual([]);
  });

  it('engine só importa contracts: sem Node, IA, Prisma, relógio ou sorteio', () => {
    expect(
      violacoes(
        (a) => a.rel.startsWith('packages/engine/src/') && !a.teste,
        (_a, t) => !(t === '@pela-ordem/contracts' || t.startsWith('packages/engine/src/')),
      ),
    ).toEqual([]);
    const proibidos = /Date\.now\(|Math\.random\(|new Date\(|process\.|performance\.now\(/;
    const sujos = arquivos
      .filter((a) => a.rel.startsWith('packages/engine/src/') && !a.teste && proibidos.test(a.texto))
      .map((a) => a.rel);
    expect(sujos).toEqual([]);
  });

  it('apps/api não importa apps/web, e apps/web não importa apps/api', () => {
    expect(
      violacoes(
        (a) => a.rel.startsWith('apps/api/'),
        (_a, t) => t.startsWith('apps/web') || t.startsWith('@pela-ordem/web'),
      ),
    ).toEqual([]);
    expect(
      violacoes(
        (a) => a.rel.startsWith('apps/web/'),
        (_a, t) => t.startsWith('apps/api') || t.startsWith('@pela-ordem/api'),
      ),
    ).toEqual([]);
  });

  it('a varredura lê os componentes .tsx de apps/web', () => {
    expect(arquivos.some((a) => a.rel.startsWith('apps/web/src/') && a.rel.endsWith('.tsx'))).toBe(true);
  });

  it('apps/web não importa nada de scripts/', () => {
    expect(
      violacoes(
        (a) => a.rel.startsWith('apps/web/'),
        (_a, t) => t.startsWith('scripts'),
      ),
    ).toEqual([]);
  });

  it('em apps/web, só o painel técnico conhece os formatos do painel: a tela do aluno não os leva', () => {
    const doPainel = (rel: string) =>
      rel.startsWith('apps/web/src/painel/') || rel === 'apps/web/src/lib/painel-http.ts';
    expect(
      violacoes(
        (a) => a.rel.startsWith('apps/web/') && !doPainel(a.rel),
        (_a, t) => t === '@pela-ordem/contracts/painel' || doPainel(t),
      ),
    ).toEqual([]);
  });

  it('em apps/web, só lib/ fala com o servidor: nenhum componente usa fetch ou EventSource direto', () => {
    const rede = /\bfetch\s*\(|\bEventSource\b|\bXMLHttpRequest\b/;
    const diretos = arquivos
      .filter((a) => a.rel.startsWith('apps/web/src/') && !a.rel.startsWith('apps/web/src/lib/'))
      .filter((a) => !a.teste && rede.test(a.texto))
      .map((a) => a.rel);
    expect(diretos).toEqual([]);
  });

  it('agentes só conhecem llm/porta.ts e nenhum SDK de IA', () => {
    expect(
      violacoes(
        (a) => a.rel.startsWith('apps/api/src/agentes/'),
        (_a, t) =>
          (t.startsWith('apps/api/src/llm/') && t !== 'apps/api/src/llm/porta.ts') || SDKS_DE_IA.test(t),
      ),
    ).toEqual([]);
  });

  it('nenhum SDK de IA é importado fora de apps/api/src/llm/provedores/', () => {
    expect(
      violacoes(
        (a) => !a.rel.startsWith('apps/api/src/llm/provedores/'),
        (_a, t) => SDKS_DE_IA.test(t),
      ),
    ).toEqual([]);
  });

  it('o SDK da Anthropic só aparece em apps/api/src/llm/provedores/anthropic/', () => {
    expect(
      violacoes(
        (a) => !a.rel.startsWith('apps/api/src/llm/provedores/anthropic/'),
        (_a, t) => t.startsWith('@anthropic-ai/'),
      ),
    ).toEqual([]);
  });

  it('o SDK do Google só aparece em apps/api/src/llm/provedores/google/', () => {
    expect(
      violacoes(
        (a) => !a.rel.startsWith('apps/api/src/llm/provedores/google/'),
        (_a, t) => t.startsWith('@google/'),
      ),
    ).toEqual([]);
  });

  it('a regra pega um import de SDK fora dos provedores (autoteste da varredura)', () => {
    const falso: Arquivo = {
      rel: 'apps/api/src/agentes/x.ts',
      texto: "import Anthropic from '@anthropic-ai/sdk';",
      imports: ['@anthropic-ai/sdk'],
      teste: false,
    };
    expect(falso.imports.filter((i) => SDKS_DE_IA.test(alvo(falso, i)))).toEqual(['@anthropic-ai/sdk']);
  });

  it('provedores não importam agentes nem sessões', () => {
    expect(
      violacoes(
        (a) => a.rel.startsWith('apps/api/src/llm/provedores/'),
        (_a, t) => t.startsWith('apps/api/src/agentes') || t.startsWith('apps/api/src/sessoes'),
      ),
    ).toEqual([]);
  });
});
