import type { ConversaComCliente } from '@pela-ordem/contracts';
import { describe, expect, it } from 'vitest';
import {
  avancar,
  falaAtual,
  INICIO_DA_CONVERSA,
  perguntar,
  perguntasAbertas,
  temMaisFalas,
} from './conversa.ts';

const conversa: ConversaComCliente = {
  cena: [
    { quem: 'ADVOGADO', texto: 'O que houve?', cenario: 'PARLATORIO', legenda: 'Parlatório' },
    { quem: 'CLIENTE', texto: 'Discuti com ele.', cenario: 'BAR' },
    { quem: 'CLIENTE', texto: 'Não fui eu.', cenario: 'PARLATORIO' },
  ],
  perguntas: [
    { pergunta: 'Alguém viu?', resposta: 'Ninguém.', cenario: 'CASA' },
    { pergunta: 'Conhece a testemunha?', resposta: 'Conheço.', cenario: 'JANELA' },
  ],
};
const noFim = (c: ConversaComCliente) => c.cena.reduce((e) => avancar(c, e), INICIO_DA_CONVERSA);

describe('conversa com o cliente', () => {
  it('as falas vêm na ordem do caso, e avançar depois da última não muda nada', () => {
    let e = INICIO_DA_CONVERSA;
    const textos = [falaAtual(conversa, e).texto];
    while (temMaisFalas(conversa, e)) {
      e = avancar(conversa, e);
      textos.push(falaAtual(conversa, e).texto);
    }
    expect(textos).toEqual(conversa.cena.map((f) => f.texto));
    expect(avancar(conversa, e)).toBe(e);
  });

  it('as perguntas só aparecem depois da última fala', () => {
    expect(perguntasAbertas(conversa, INICIO_DA_CONVERSA)).toEqual([]);
    expect(perguntar(conversa, INICIO_DA_CONVERSA, 0)).toBe(INICIO_DA_CONVERSA);
    expect(perguntasAbertas(conversa, noFim(conversa)).map((p) => p.texto)).toEqual([
      'Alguém viu?',
      'Conhece a testemunha?',
    ]);
  });

  it('perguntar troca a fala e o cenário, em qualquer ordem, e marca a pergunta como feita', () => {
    const e = perguntar(conversa, noFim(conversa), 1);
    expect(falaAtual(conversa, e)).toMatchObject({
      quem: 'CLIENTE',
      texto: 'Conheço.',
      cenario: 'JANELA',
      pergunta: 'Conhece a testemunha?',
    });
    expect(perguntasAbertas(conversa, e).map((p) => p.feita)).toEqual([false, true]);
    expect(perguntar(conversa, e, 1).feitas).toEqual([1]);
    expect(perguntar(conversa, e, 9)).toBe(e);
  });

  it('caso sem perguntas: a cena termina na última fala', () => {
    const semPerguntas = { ...conversa, perguntas: [] };
    const e = noFim(semPerguntas);
    expect(falaAtual(semPerguntas, e).texto).toBe('Não fui eu.');
    expect(temMaisFalas(semPerguntas, e)).toBe(false);
    expect(perguntasAbertas(semPerguntas, e)).toEqual([]);
  });
});
