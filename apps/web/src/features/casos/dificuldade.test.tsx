import type { Nivel } from '@pela-ordem/contracts';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CartaoDoNivel } from './TelaDoCaso.tsx';

const ver = (nivel: Nivel, documentos = 8, marcado = false) =>
  renderToStaticMarkup(
    <CartaoDoNivel nivel={nivel} documentos={documentos} marcado={marcado} aoEscolher={() => {}} />,
  );
const nomesDasLinhas = (html: string) => [...html.matchAll(/text-suave">([^<]+)</g)].map((m) => m[1]);

describe('cartão da dificuldade', () => {
  it('todos os níveis têm as mesmas linhas, na mesma ordem', () => {
    const doFacil = nomesDasLinhas(ver('FACIL'));
    expect(doFacil).toHaveLength(5);
    for (const nivel of ['MEDIO', 'DIFICIL'] as const) expect(nomesDasLinhas(ver(nivel))).toEqual(doFacil);
  });

  it('mostra o número de documentos do caso, e o ritmo em palavras', () => {
    expect(ver('FACIL', 8)).toContain('8 documentos, importantes marcados');
    expect(ver('FACIL')).toContain('devagar');
    expect(ver('MEDIO', 15)).toContain('15 documentos, sem marca');
    expect(ver('MEDIO')).not.toContain('palavras por minuto');
  });

  it('só o Fácil é indicado para a primeira partida', () => {
    expect(ver('FACIL')).toContain('Bom para a primeira partida');
    for (const nivel of ['MEDIO', 'DIFICIL'] as const) expect(ver(nivel)).not.toContain('primeira partida');
  });

  it('o rosto de quem acusa fica só no cartaz', () => {
    expect(ver('MEDIO')).not.toContain('<img');
  });

  it('a opção marcada é um radio marcado, e não só uma cor', () => {
    expect(ver('MEDIO', 8, true)).toMatch(/<input[^>]*type="radio"[^>]*checked/);
    expect(ver('MEDIO', 8, false)).not.toMatch(/<input[^>]*checked=/);
  });
});
