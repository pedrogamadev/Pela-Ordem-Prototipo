import { describe, expect, it } from 'vitest';
import type { Acoes } from './acoes.ts';
import { juntarAoRascunho, ondeCitar, textoDaCitacao } from './citacao.ts';

const laudo = { titulo: 'Laudo oftalmológico (prova P3)', dataDocumento: '2026-07-02' };

describe('citação', () => {
  it('traz o título completo, a data e a frase', () => {
    expect(textoDaCitacao(laudo, 'Miopia de -3,50.')).toBe(
      'Nos autos, Laudo oftalmológico (prova P3), de 02/07/2026: “Miopia de -3,50.”',
    );
  });

  it('a frase que acaba em ponto e vírgula fecha com ponto', () => {
    expect(textoDaCitacao(laudo, 'que não deu para ver o rosto;')).toMatch(
      /: “que não deu para ver o rosto”\.$/,
    );
  });

  it('entra no fim do rascunho, sem apagar nada', () => {
    expect(juntarAoRascunho('', 'C.')).toBe('C. ');
    expect(juntarAoRascunho('A senhora usa óculos?', 'C.')).toBe('A senhora usa óculos? C. ');
    expect(juntarAoRascunho('Senhores jurados,\n', 'C.')).toBe('Senhores jurados,\nC. ');
  });
});

describe('onde dá para citar', () => {
  const nada: Acoes = {
    perguntar: false,
    encerrarInquiricao: false,
    contestar: {},
    explicar: null,
    falar: false,
    encerrarDefesa: false,
  };

  it('o botão diz em que campo a citação entra', () => {
    expect(ondeCitar({ ...nada, perguntar: true }, false)).toEqual({
      rotulo: 'Citar na pergunta',
      bloqueio: null,
    });
    expect(ondeCitar({ ...nada, explicar: 12 }, false).rotulo).toBe('Citar na explicação');
    expect(ondeCitar({ ...nada, falar: true }, false).rotulo).toBe('Citar na defesa');
  });

  it('sem campo aberto, ou com o prazo no fim, diz por que não dá', () => {
    expect(ondeCitar(nada, false).bloqueio).toContain('sua vez');
    expect(ondeCitar({ ...nada, contestar: { 8: ['PELA_ORDEM'] } }, false).bloqueio).toContain('conteste');
    expect(ondeCitar({ ...nada, explicar: 12 }, true).bloqueio).toBe('O tempo acabou.');
  });
});
