import { CenarioSchema, type ConversaComCliente } from '@pela-ordem/contracts';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FundoDaConversa } from './Cenarios.tsx';
import { Conversa } from './TelaDaConversa.tsx';

const personagens = {
  juiz: { id: 'juiza-x', nome: 'Dra. Juíza', cargo: 'Juíza' as const },
  promotor: { id: 'promotor-x', nome: 'Dr. Promotor', cargo: 'Promotor' as const },
  reu: { nome: 'Fulano Réu' },
  testemunha: { id: 'tereza', nome: 'Tereza' },
};
const ver = (conversaComCliente: ConversaComCliente) =>
  renderToStaticMarkup(
    <Conversa caso={{ id: '01-x', personagens, conversaComCliente }} aoTerminar={() => {}} />,
  );
const fala = { quem: 'CLIENTE', texto: 'Não fui eu.', cenario: 'PARLATORIO' } as const;
const pergunta = { pergunta: 'Alguém viu?', resposta: 'Ninguém.', cenario: 'CASA' } as const;

describe('cena da conversa com o cliente', () => {
  it('só o advogado e o réu estão na cena, e dá para pular desde a primeira fala', () => {
    const html = ver({ cena: [fala, { ...fala, texto: 'Eu juro.' }], perguntas: [pergunta] });
    expect([...html.matchAll(/src="([^"]+)"/g)].map((m) => m[1])).toEqual([
      '/personagens/01-x/reu/neutro.webp',
      '/personagens/comum/defesa/neutro.webp',
    ]);
    expect(html).toContain('Pular conversa');
    expect(html).not.toContain('Alguém viu?');
    expect(html).not.toContain('Ler os autos');
  });

  it('o leitor de tela recebe a fala inteira, sem esperar as letras', () => {
    expect(ver({ cena: [fala], perguntas: [] })).toMatch(/aria-live="polite"[^>]*>Não fui eu\.</);
  });

  it('na última fala, oferece as perguntas e os autos', () => {
    const html = ver({ cena: [fala], perguntas: [pergunta] });
    expect(html).toContain('Alguém viu?');
    expect(html).toContain('Ler os autos');
    expect(html).not.toContain('Ninguém.');
  });

  it('caso sem perguntas: vai direto aos autos', () => {
    const html = ver({ cena: [fala], perguntas: [] });
    expect(html).toContain('Ler os autos');
    expect(html).not.toContain('Quer perguntar');
  });

  it('todo cenário que um caso pode pedir tem desenho', () => {
    for (const c of CenarioSchema.options) {
      const html = renderToStaticMarkup(<FundoDaConversa cenarios={[c]} atual={c} />);
      expect(html.match(/<(path|rect|circle)/g)?.length, c).toBeGreaterThan(5);
    }
  });
});
