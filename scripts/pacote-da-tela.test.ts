import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { beforeAll, describe, expect, it } from 'vitest';
import { carregarCaso, idsDosCasos } from '../apps/api/src/casos/carregar.ts';

const RAIZ = join(import.meta.dirname, '..', 'apps', 'web');

/** Minificador e JSON podem escrever acento e aspas de outro jeito. Sobram só letras e números. */
const normal = (texto: string) =>
  texto
    .replace(/\\u\{?([0-9a-f]{1,6})\}?|\\x([0-9a-f]{2})/gi, (_, u, x) =>
      String.fromCodePoint(Number.parseInt(u ?? x, 16)),
    )
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .toLowerCase();

describe('pacote da tela (o que o navegador baixa)', () => {
  const pacote = new Map<string, string>();
  const quemContem = (texto: string) =>
    [...pacote].flatMap(([nome, conteudo]) => (conteudo.includes(normal(texto).trim()) ? [nome] : []));

  beforeAll(async () => {
    await build({ root: RAIZ, logLevel: 'error' });
    const dist = join(RAIZ, 'dist');
    for (const nome of readdirSync(dist, { recursive: true, encoding: 'utf8' }))
      if (/\.\w+$/.test(nome)) pacote.set(nome, normal(readFileSync(join(dist, nome), 'utf8')));
  }, 60_000);

  it.each(idsDosCasos())('%s: nenhum arquivo traz a fala plantada nem a reação esperada', (id) => {
    const { roteiro } = carregarCaso(id).caso;
    expect(roteiro.length).toBeGreaterThan(0);
    for (const item of roteiro) {
      expect(quemContem(item.falaRoteirizada), item.id).toEqual([]);
      expect(quemContem(item.reacaoEsperada), item.id).toEqual([]);
    }
  });

  it('o painel técnico fica de fora: nem a página, nem as rotas, nem os formatos dele', () => {
    expect([...pacote.keys()].filter((nome) => nome.endsWith('.html'))).toEqual(['index.html']);
    for (const texto of [
      'painel técnico',
      '/painel/eventos',
      '/painel/falhas',
      'Falhar 1 vez',
      'essa falha não vale nesse papel',
    ])
      expect(quemContem(texto), texto).toEqual([]);
  });

  it('a busca encontra um texto que está no pacote (autoteste)', () => {
    expect(quemContem('Os pontos medem a sua técnica. O veredito é dos jurados.')).not.toEqual([]);
  });
});
