import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { carregarCaso, PASTA_CASOS } from '../apps/api/src/casos/carregar.ts';
import { trechosDe } from '../apps/web/src/sessao/trechos.ts';

describe.each(readdirSync(PASTA_CASOS))('frases dos autos de %s', (id) => {
  const { autos } = carregarCaso(id).caso;

  it.each(autos.map((d) => [d.id, d.conteudo]))('%s: juntas, devolvem o documento inteiro', (_, conteudo) => {
    expect(trechosDe(conteudo).join(' ')).toBe(conteudo.split(/\s+/).join(' '));
  });

  it.each(autos.map((d) => [d.id, d.conteudo]))('%s: nenhuma é um pedaço solto', (_, conteudo) => {
    for (const trecho of trechosDe(conteudo)) expect(trecho.split(' ').length, trecho).toBeGreaterThan(2);
  });
});
