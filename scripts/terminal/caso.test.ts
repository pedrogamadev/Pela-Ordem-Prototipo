import { describe, expect, it } from 'vitest';
import { idsDosCasos } from '../../apps/api/src/casos/carregar.ts';
import { escolherCaso } from './caso.ts';

const escolhido = (...a: Parameters<typeof escolherCaso>) => escolherCaso(...a).caso.ficha.id;

describe('pnpm jogar --caso', () => {
  it('sem --caso vale o do roteiro e, sem roteiro, o caso 01', () => {
    expect(escolhido()).toBe('01-bar-da-esquina');
    expect(escolhido(undefined, '02-vigia-da-fabrica')).toBe('02-vigia-da-fabrica');
    expect(escolhido('02-vigia-da-fabrica')).toBe('02-vigia-da-fabrica');
  });

  it('id inexistente mostra todos os casos, com o título', () => {
    expect(() => escolherCaso('99-nada')).toThrow(/"99-nada" não existe/);
    for (const id of idsDosCasos()) expect(() => escolherCaso('99-nada')).toThrow(id);
    expect(() => escolherCaso('99-nada')).toThrow(/O bar da esquina[\s\S]*O vigia da fábrica/);
    // Nunca vira caminho de arquivo.
    expect(() => escolherCaso('../cases/01-bar-da-esquina')).toThrow(/não existe/);
  });

  it('--caso diferente do caso do roteiro é erro, em vez de jogar o roteiro no caso errado', () => {
    expect(() => escolherCaso('01-bar-da-esquina', '02-vigia-da-fabrica')).toThrow(/o roteiro é do caso 02/);
  });
});
