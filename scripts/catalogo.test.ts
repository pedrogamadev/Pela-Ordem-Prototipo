import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PASTA_CASOS } from '../apps/api/src/casos/carregar.ts';
import { EM_BREVE } from '../apps/web/src/features/casos/em-breve.ts';

/** O número é o que a pessoa vê: "02-x" e "02-y" seriam dois "Caso 02". */
const numero = (id: string) => id.split('-')[0];

describe('casos em breve', () => {
  it('nenhum repete o número de um caso que já existe: ao cadastrar o caso, apague a linha de em-breve.ts', () => {
    const cadastrados = readdirSync(PASTA_CASOS).map(numero);
    expect(cadastrados).toContain('01');
    expect(EM_BREVE.filter((c) => cadastrados.includes(numero(c.id))).map((c) => c.id)).toEqual([]);
  });

  it('cada um tem o seu número, no formato das pastas de cases/', () => {
    for (const { id } of EM_BREVE) expect(id).toMatch(/^\d{2}(-[a-z]+)+$/);
    expect(new Set(EM_BREVE.map((c) => numero(c.id))).size).toBe(EM_BREVE.length);
  });
});
