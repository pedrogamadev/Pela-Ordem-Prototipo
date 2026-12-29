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

  it('o foco começa no título, e não no botão: um Enter a mais na conversa não aceita o aviso', () => {
    expect(html).toMatch(/<h1[^>]*tabindex="-1"/i);
    expect(html).not.toMatch(/autofocus/i);
  });

  it('o botão entra junto com o texto: não dá para clicar no que ainda não apareceu', () => {
    const aceitar = html.match(/<button[^>]*>Entendi/)?.[0];
    expect(aceitar).toBeDefined();
    expect(aceitar).not.toContain('animate-');
  });

  it('quem já conhece o aviso o vê inteiro de uma vez, com o mesmo texto', () => {
    const conhecido = renderToStaticMarkup(<Aviso direto aoAceitar={() => {}} />);
    const texto = (h: string) => h.replace(/<[^>]+>/g, '');
    expect(html).toContain('animate-');
    expect(conhecido).not.toContain('animate-');
    expect(texto(conhecido)).toBe(texto(html));
  });
});
