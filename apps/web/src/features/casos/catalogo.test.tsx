import type { CasoResumo } from '@pela-ordem/contracts';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Catalogo } from './Catalogo.tsx';
import { EM_BREVE } from './em-breve.ts';

const pronto: CasoResumo = {
  id: '01-x',
  titulo: 'O caso pronto',
  crime: 'Homicídio simples (CP, art. 121, caput)',
  resumo: 'Alguém morreu.',
  niveis: [{ nivel: 'FACIL', documentos: 8 }],
  duracaoMin: 25,
  personagens: {
    juiz: { id: 'juiza-x', nome: 'Dra. Juíza', cargo: 'Juíza' },
    promotor: { id: 'promotor-x', nome: 'Dr. Promotor', cargo: 'Promotor' },
    reu: { nome: 'Fulano Réu' },
  },
};
const cartoes = renderToStaticMarkup(<Catalogo casos={[pronto]} aoEscolher={() => {}} />).match(
  /<li.*?<\/li>/gs,
);
const [doPronto = '', ...futuros] = cartoes ?? [];

describe('catálogo de casos', () => {
  it('primeiro o caso que dá para jogar, depois os que estão em breve', () => {
    expect(futuros).toHaveLength(EM_BREVE.length);
    for (const texto of ['Caso 01', 'O caso pronto', 'Alguém morreu.', 'Homicídio simples', 'Abrir o caso'])
      expect(doPronto).toContain(texto);
    for (const quem of ['01-x/reu', 'comum/promotores/promotor-x', 'comum/juizes/juiza-x'])
      expect(doPronto).toContain(`/personagens/${quem}/neutro.webp`);
    expect(doPronto).not.toContain('aria-disabled');
    expect(doPronto).not.toContain('Em breve');
  });

  it.each(EM_BREVE.map((caso, i) => ({ ...caso, i })))(
    '$titulo: resumo, "Em breve" e só silhueta, sem convite para abrir',
    ({ i, titulo, resumo, etiqueta }) => {
      const html = futuros[i];
      for (const texto of ['Em breve', titulo, resumo, etiqueta, 'aria-disabled="true"'])
        expect(html).toContain(texto);
      expect(html).not.toContain('<img');
      expect(html).not.toContain('Abrir o caso');
      // Todo caso anunciado tem a sua cena.
      expect(html).toContain('<svg');
    },
  );

  it('o desenho não entra no nome lido do cartão', () => {
    for (const html of [doPronto, ...futuros])
      expect(html).toMatch(/<button[^>]*><span aria-hidden="true"[^>]*aspect-video/);
  });
});
