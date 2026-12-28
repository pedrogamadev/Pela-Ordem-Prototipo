import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TextosNaoEnviados } from './TextoNaoEnviado.tsx';

describe('texto que não chegou a tempo', () => {
  it('mostra o texto inteiro e diz que ele não entrou na ata', () => {
    const html = renderToStaticMarkup(
      <TextosNaoEnviados
        textos={[{ chave: 'DEFESA', tipo: 'DEFESA', texto: 'Na dúvida, absolvam.' }]}
        aoDispensar={() => {}}
      />,
    );
    expect(html).toContain('Na dúvida, absolvam.');
    expect(html).toContain('não entrou na ata');
  });
  it('sem texto perdido, não ocupa lugar', () => {
    expect(renderToStaticMarkup(<TextosNaoEnviados textos={[]} aoDispensar={() => {}} />)).toBe('');
  });
});
