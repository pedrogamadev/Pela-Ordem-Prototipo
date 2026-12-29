import type { DocumentoDoAluno } from '@pela-ordem/contracts';
import { describe, expect, it } from 'vitest';
import { linhaDoTempo } from './linha-do-tempo.ts';

const doc = (id: string, ...horarios: [quando: string, rotulo: string][]): DocumentoDoAluno => ({
  id,
  tipo: 'OUTRO',
  titulo: `Documento ${id}`,
  tituloCurto: id,
  dataDocumento: '2026-03-16',
  dataJuntada: '2026-03-16',
  assinadoPor: 'Alguém',
  conteudo: '',
  etapa: 'POLICIA',
  pessoas: [],
  horarios: horarios.map(([quando, rotulo]) => ({ quando, rotulo, texto: `segundo ${id}` })),
});
const autos = [
  doc('D1', ['2026-03-14T23:25', 'às 23h25']),
  doc('D2', ['2026-03-14T23:00', 'por volta das 23h']),
  doc('D3', ['2026-03-14T21:40', 'às 21h40'], ['2026-03-14T23:00', 'até perto das 23h']),
  doc('D4'),
];

describe('linha do tempo dos autos', () => {
  it('só mostra o que os documentos lidos dizem', () => {
    expect(linhaDoTempo(autos, [])).toEqual([]);
    expect(linhaDoTempo(autos, ['D4'])).toEqual([]);
    const linha = linhaDoTempo(autos, ['D1']);
    expect(linha.map((p) => p.hora)).toEqual(['23h25']);
    expect(JSON.stringify(linha)).not.toMatch(/D2|D3/);
  });

  it('fica em ordem de hora, qualquer que seja a ordem da leitura', () => {
    expect(linhaDoTempo(autos, ['D1', 'D3', 'D2']).map((p) => p.hora)).toEqual(['21h40', '23h', '23h25']);
  });

  it('junta no mesmo ponto os documentos que falam do mesmo horário, cada um com as suas palavras', () => {
    const onze = linhaDoTempo(autos, ['D3', 'D2']).find((p) => p.hora === '23h');
    expect(onze?.citacoes.map((c) => [c.documentoId, c.rotulo])).toEqual([
      ['D2', 'por volta das 23h'],
      ['D3', 'até perto das 23h'],
    ]);
  });
});
