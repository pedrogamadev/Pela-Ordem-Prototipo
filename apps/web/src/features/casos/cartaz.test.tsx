import type { CasoResumo } from '@pela-ordem/contracts';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Cartaz } from './Cartaz.tsx';

const caso: CasoResumo = {
  id: '01-x',
  titulo: 'O caso',
  crime: 'Homicídio simples',
  resumo: 'Alguém morreu.',
  niveis: [
    { nivel: 'FACIL', documentos: 8 },
    { nivel: 'MEDIO', documentos: 12 },
  ],
  duracaoMin: 25,
  personagens: {
    juiz: { id: 'juiza-x', nome: 'Dra. Juíza', cargo: 'Juíza' },
    promotor: { id: 'promotor-x', nome: 'Dr. Promotor', cargo: 'Promotor' },
    reu: { nome: 'Fulano Réu' },
  },
};
const ver = (humor: 'neutro' | 'confiante' = 'neutro') =>
  renderToStaticMarkup(<Cartaz caso={caso} humorDoPromotor={humor} />);

describe('cartaz do caso', () => {
  it('mostra só o réu, o promotor e o juiz', () => {
    const pastas = [...ver().matchAll(/src="([^"]+)\/[^/"]+\.webp"/g)].map((m) => m[1]);
    expect([...new Set(pastas)].sort()).toEqual([
      '/personagens/01-x/reu',
      '/personagens/comum/juizes/juiza-x',
      '/personagens/comum/promotores/promotor-x',
    ]);
  });

  it('nome e papel de cada um estão escritos: a ilustração é só decoração', () => {
    const html = ver();
    for (const texto of ['Fulano Réu', 'seu cliente', 'Dr. Promotor', 'Dra. Juíza', 'O caso', 'Homicídio'])
      expect(html).toContain(texto);
    expect(html).not.toMatch(/alt="[^"]/);
  });

  it.each(['Promotor', 'Promotora'] as const)('quem acusa aparece como "%s, contra você"', (cargo) => {
    const { personagens } = caso;
    const outro = { ...caso, personagens: { ...personagens, promotor: { ...personagens.promotor, cargo } } };
    const html = renderToStaticMarkup(<Cartaz caso={outro} humorDoPromotor="neutro" />);
    expect(html).toContain(`>${cargo}, contra você<`);
    expect(html).toContain('>Presidente do júri<');
  });
});
