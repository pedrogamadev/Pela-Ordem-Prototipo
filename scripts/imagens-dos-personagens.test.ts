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
function imagensDo({ ficha, personagens, jurados, pessoasDosAutos }: CasePack): string[] {
  const { juiz, promotor, testemunhas } = personagens;
  const mudamDeRosto: Papel[] = [
    { promotor: promotor.id },
    ...testemunhas.map((t) => ({ testemunha: t.id })),
  ];
  const soNeutro: Papel[] = [
    { juiz: juiz.id },
    'reu',
    'defesa',
    // A vítima pode ainda não ter sido desenhada. Quando o caso diz que foi, a imagem precisa existir.
    ...(pessoasDosAutos.some((p) => p.figura === 'VITIMA') ? (['vitima'] as const) : []),
    ...jurados.map((j) => ({ jurado: j.id })),
  ];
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

  it('acusa cada imagem que faltar (autoteste)', () => {
    const { caso } = carregarCaso('01-bar-da-esquina');
    const todas = imagensDo(caso);
    // Promotor e testemunha com 4 cada, juíza, réu, vítima, defesa e 7 jurados.
    expect(new Set(todas).size).toBe(19);
    for (const uma of todas) expect(faltam(caso, new Set(todas.filter((i) => i !== uma)))).toEqual([uma]);
  });

  it('acusa o promotor, o juiz e a testemunha que ainda não foram desenhados (autoteste)', () => {
    const outro = structuredClone(carregarCaso('01-bar-da-esquina').caso);
    outro.personagens.promotor.id = 'outro';
    outro.personagens.juiz.id = 'outra';
    for (const t of outro.personagens.testemunhas) t.id = 'nova';
    expect(faltam(outro, noDisco)).toEqual([
      '/personagens/comum/promotores/outro/neutro.webp',
      '/personagens/comum/promotores/outro/nervoso.webp',
      '/personagens/comum/promotores/outro/irritado.webp',
      '/personagens/comum/promotores/outro/confiante.webp',
      '/personagens/01-bar-da-esquina/testemunhas/nova/neutro.webp',
      '/personagens/01-bar-da-esquina/testemunhas/nova/nervoso.webp',
      '/personagens/01-bar-da-esquina/testemunhas/nova/irritado.webp',
      '/personagens/01-bar-da-esquina/testemunhas/nova/confiante.webp',
      '/personagens/comum/juizes/outra/neutro.webp',
    ]);
  });
});
