import { type PrologoDoAluno, QuadroSchema } from '@pela-ordem/contracts';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { duracaoDaCena } from '../../sessao/prologo.ts';
import { QuadroDaCena } from './Quadros.tsx';
import { Prologo } from './TelaDoPrologo.tsx';

const desenho = (quadro: (typeof QuadroSchema.options)[number], temFotoDaVitima = true) =>
  renderToStaticMarkup(
    <QuadroDaCena quadro={quadro} casoId="01-x" testemunhaId="tereza" temFotoDaVitima={temFotoDaVitima} />,
  );
const cena = {
  quadro: 'ISOLAMENTO',
  dia: '2026-03-14',
  hora: 'por volta das 23h',
  texto: '██████ é encontrado na calçada.',
} as const;
const ver = (cenas: PrologoDoAluno['cenas']) =>
  renderToStaticMarkup(
    <Prologo
      caso={{ id: '01-x', titulo: 'O caso' }}
      prologo={{ cenas, testemunhaId: 'tereza', temFotoDaVitima: false }}
      aoTerminar={() => {}}
    />,
  );

describe('desenhos do prólogo', () => {
  it.each(QuadroSchema.options)('%s tem desenho', (quadro) => {
    expect(desenho(quadro).match(/<(path|rect|circle|image)/g)?.length).toBeGreaterThan(2);
  });

  it('a testemunha aparece uma vez inteira e outra só no rosto, borrada', () => {
    const html = desenho('DEPOIMENTO');
    expect(html.match(/testemunhas\/tereza\/nervoso\.webp/g)).toHaveLength(2);
    expect(html).toMatch(
      /<g clip-path="url\(#depoimento-rosto\)"><image[^>]*filter="url\(#depoimento-borrao\)"/,
    );
  });

  it('o boletim só pede a foto da vítima de quem já foi desenhado', () => {
    expect(desenho('BOLETIM')).toContain('/personagens/01-x/vitima/neutro.webp');
    expect(desenho('BOLETIM', false)).not.toContain('<image');
  });

  it('quem foge é só silhueta: nenhuma ilustração, nem a do réu', () => {
    for (const quadro of ['FUGA', 'MURO', 'DISPARO', 'JANELA', 'BAR'] as const)
      expect(desenho(quadro), quadro).not.toContain('<image');
  });
});

describe('tela do prólogo', () => {
  it('mostra o dia, a hora em destaque e o texto com tarja, e dá para pular desde a primeira cena', () => {
    const html = ver([cena, { ...cena, quadro: 'REU' }]);
    expect(html).toContain('14 de março de 2026 · por volta das');
    expect(html).toMatch(/<strong[^>]*>23h<\/strong>/);
    expect(html).toContain('Pular história');
    expect(html).toContain('Continuar');
    // Na tela a tarja é um retângulo: o caractere não aparece.
    expect(html).not.toContain('█');
  });

  it('o leitor de tela recebe a cena inteira', () => {
    expect(ver([cena])).toMatch(
      /aria-live="polite"[^>]*>14 de março de 2026, por volta das 23h\. censurado é encontrado na calçada\.</,
    );
  });

  it('a barra da cena leva a duração dela: é o fim dessa animação que passa a cena', () => {
    const html = ver([cena, { ...cena, quadro: 'REU' }]);
    expect(html).toMatch(
      new RegExp(`motion-safe:animate-passar" style="animation-duration:${duracaoDaCena(cena)}ms"`),
    );
    expect(html.match(/animate-passar/g)).toHaveLength(1);
  });

  it('cena sem hora mostra o dia no lugar', () => {
    const { hora: _, ...semHora } = cena;
    expect(ver([semHora])).toMatch(/<strong[^>]*>14 de março<\/strong>/);
  });
});
