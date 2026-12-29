import type { DocumentoDoAluno } from '@pela-ordem/contracts';
import { describe, expect, it } from 'vitest';
import { idDoTrecho, trechosDe, trechosGrifados } from './trechos.ts';

describe('frases de um documento', () => {
  it('separa no ponto, com número e vírgula no meio', () => {
    expect(trechosDe('Miopia de -3,50 nos dois olhos. Acuidade: 20/200. Óculos desde 2019.')).toEqual([
      'Miopia de -3,50 nos dois olhos.',
      'Acuidade: 20/200.',
      'Óculos desde 2019.',
    ]);
  });

  it('separa no ponto e vírgula, como num depoimento', () => {
    expect(trechosDe('Que é dono do bar; que separou os dois; que não lembra a roupa.')).toEqual([
      'Que é dono do bar;',
      'que separou os dois;',
      'que não lembra a roupa.',
    ]);
  });

  it.each([
    'Pronuncio o réu como incurso no art. 121, caput, do Código Penal.',
    'Consta das fls. 12 e 13 do processo.',
    'O laudo é do Dr. Caio Fernandes e da Dra. Sônia Matos.',
    'Foi chamado por J. Nunes, morador da Av. Brasil, nº 210.',
  ])('abreviação não encerra a frase: %s', (frase) => {
    expect(trechosDe(frase)).toEqual([frase]);
  });

  it('texto vazio não tem frase', () => {
    expect(trechosDe('')).toEqual([]);
  });
});

describe('grifos', () => {
  const doc = (id: string, conteudo: string) => ({ id, conteudo }) as DocumentoDoAluno;
  const autos = [doc('D1', 'Um. Dois.'), doc('D2', 'Três. Quatro.')];

  it('saem na ordem dos autos, com o texto de cada um', () => {
    const lista = trechosGrifados(autos, [idDoTrecho('D2', 1), idDoTrecho('D1', 0)]);
    expect(lista.map((t) => [t.id, t.documento.id, t.texto])).toEqual([
      ['D1:0', 'D1', 'Um.'],
      ['D2:1', 'D2', 'Quatro.'],
    ]);
  });

  it('um id que não existe mais é ignorado', () => {
    expect(trechosGrifados(autos, ['D1:9', 'D7:0', ''])).toEqual([]);
  });
});
