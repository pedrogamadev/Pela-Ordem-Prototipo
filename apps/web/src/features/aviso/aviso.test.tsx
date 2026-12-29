import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Aviso } from './TelaDoAviso.tsx';

describe('aviso de ficção', () => {
  const html = renderToStaticMarkup(<Aviso aoAceitar={() => {}} />);

  it('traz a marca, a ficção, a coincidência, os erros da IA e o limite do simulador', () => {
    expect(html.replace(/<[^>]+>/g, '')).toContain('Pela Ordem');
    for (const texto of ['obra de ficção', 'mera coincidência', 'pode cometer erros', 'não substitui'])
      expect(html).toContain(texto);
  });

  it('o único caminho é aceitar: não há como pular', () => {
    const botoes = html.match(/<button.*?<\/button>/gs)?.map((b) => b.replace(/<[^>]+>/g, '').trim());
    expect(botoes).toEqual(['Som ligado', 'Entendi, abrir os autos →']);
  });
});
