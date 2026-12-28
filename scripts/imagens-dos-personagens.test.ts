import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { CasePack } from '@pela-ordem/contracts';
import { describe, expect, it } from 'vitest';
import { carregarCaso, PASTA_CASOS } from '../apps/api/src/casos/carregar.ts';
import { enderecoDaImagem, type Papel } from '../apps/web/src/lib/personagens.ts';

const PUBLICO = join(import.meta.dirname, '..', 'apps', 'web', 'public');
const casos = readdirSync(PASTA_CASOS, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name);

/** Nomes como estão no disco: no Windows, abrir o arquivo não acusaria maiúscula trocada. */
const noDisco = new Set(
  readdirSync(PUBLICO, { recursive: true, encoding: 'utf8' }).map((f) => `/${f.replaceAll('\\', '/')}`),
);

const AS_QUATRO = ['neutro', 'nervoso', 'irritado', 'confiante'] as const;

/** Tudo o que a tela pode pedir para um caso. */
function imagensDo({ ficha, personagens, jurados }: CasePack): string[] {
  const mudamDeRosto: Papel[] = ['promotor', ...personagens.testemunhas.map((t) => ({ testemunha: t.id }))];
  const soNeutro: Papel[] = ['juiz', 'reu', 'defesa', ...jurados.map((j) => ({ jurado: j.id }))];
  return [
    ...mudamDeRosto.flatMap((p) => AS_QUATRO.map((e) => enderecoDaImagem(ficha.id, p, e))),
    ...soNeutro.map((p) => enderecoDaImagem(ficha.id, p)),
  ];
}
const faltam = (caso: CasePack, arquivos: ReadonlySet<string>) =>
  imagensDo(caso).filter((endereco) => !arquivos.has(endereco));

describe('ilustrações dos personagens', () => {
  it('a varredura encontra os casos', () => {
    expect(casos).toContain('01-bar-da-esquina');
  });

  it.each(casos)('%s: nenhum personagem, emoção ou jurado sem imagem', (pasta) => {
    expect(faltam(carregarCaso(pasta).caso, noDisco)).toEqual([]);
  });

  it('acusa cada imagem que faltar, e a testemunha que ainda não foi desenhada (autoteste)', () => {
    const { caso } = carregarCaso('01-bar-da-esquina');
    const todas = imagensDo(caso);
    // Promotor e testemunha com 4 cada, juíza, réu, defesa e 7 jurados.
    expect(new Set(todas).size).toBe(18);
    for (const uma of todas) expect(faltam(caso, new Set(todas.filter((i) => i !== uma)))).toEqual([uma]);
    const [marlene] = caso.personagens.testemunhas;
    if (!marlene) throw new Error('caso sem testemunha');
    const comOutra = {
      ...caso,
      personagens: { ...caso.personagens, testemunhas: [marlene, { ...marlene, id: 'outra' }] },
    };
    expect(faltam(comOutra, noDisco)).toHaveLength(4);
  });
});
