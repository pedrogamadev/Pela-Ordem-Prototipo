import type { DocumentoDoAluno } from '@pela-ordem/contracts';
import { describe, expect, it } from 'vitest';
import {
  abrirAta,
  abrirAutos,
  abrirDocumento,
  CONSULTA_INICIAL,
  consultarPessoa,
  documentosDaPessoa,
  figurasNosAutos,
  vizinhos,
} from './consulta.ts';

const doc = (id: string, etapa: DocumentoDoAluno['etapa'], ...pessoas: string[]) =>
  ({ id, etapa, pessoas }) as DocumentoDoAluno;
const autos = [
  doc('D1', 'JUSTICA', 'tereza', 'reu'),
  doc('D2', 'POLICIA', 'tereza'),
  doc('D3', 'PERICIA', 'reu'),
];
const ids = (documentos: DocumentoDoAluno[]) => documentos.map((d) => d.id);

describe('documentos de uma pessoa', () => {
  it('na ordem da lista, por etapa, e todos quando não há filtro', () => {
    expect(ids(documentosDaPessoa(autos, null))).toEqual(['D2', 'D3', 'D1']);
    expect(ids(documentosDaPessoa(autos, 'tereza'))).toEqual(['D2', 'D1']);
    expect(documentosDaPessoa(autos, 'ninguem')).toEqual([]);
  });

  it('só quem está em cena e aparece em algum documento pode ser consultado', () => {
    const pessoasDosAutos = [
      { id: 'tereza', nome: 'Tereza', quem: 'Testemunha', figura: 'TESTEMUNHA' as const },
      { id: 'promotor', nome: 'Promotor', quem: 'Promotor', figura: 'PROMOTOR' as const },
      { id: 'reu', nome: 'Vizinho', quem: 'Vizinho' },
    ];
    expect(figurasNosAutos({ autos, pessoasDosAutos })).toEqual({
      TESTEMUNHA: { pessoa: 'tereza', documentos: 2 },
    });
  });
});

describe('anterior e próximo', () => {
  it('param nas pontas', () => {
    const lista = documentosDaPessoa(autos, null);
    expect(vizinhos(lista, 'D2')).toEqual({ posicao: 1, total: 3, anterior: null, proximo: 'D3' });
    expect(vizinhos(lista, 'D3')).toMatchObject({ posicao: 2, anterior: 'D2', proximo: 'D1' });
    expect(vizinhos(lista, 'D1')).toEqual({ posicao: 3, total: 3, anterior: 'D3', proximo: null });
  });

  it('respeitam o filtro', () => {
    expect(vizinhos(documentosDaPessoa(autos, 'tereza'), 'D2')).toMatchObject({ total: 2, proximo: 'D1' });
  });
});

describe('abas da coluna', () => {
  it('voltar aos autos mostra o documento em que o aluno parou', () => {
    const lendo = abrirDocumento(abrirAutos(CONSULTA_INICIAL, 5), autos, 'D3');
    const devolta = abrirAutos(abrirAta(lendo), 9);
    expect(devolta).toMatchObject({ aba: 'AUTOS', vista: { tipo: 'DOCUMENTO', id: 'D3' }, ataVistaAte: 9 });
  });

  it('com os autos já abertos, a contagem de linhas novas não recomeça', () => {
    expect(abrirAutos(abrirAutos(CONSULTA_INICIAL, 5), 9).ataVistaAte).toBe(5);
  });

  it('consultar uma pessoa filtra a lista, e abrir um documento dela mantém o filtro', () => {
    const filtrada = consultarPessoa(abrirAutos(CONSULTA_INICIAL, 5), 'tereza');
    expect(filtrada).toMatchObject({ vista: { tipo: 'LISTA' }, pessoa: 'tereza' });
    expect(abrirDocumento(filtrada, autos, 'D1').pessoa).toBe('tereza');
    expect(abrirDocumento(filtrada, autos, 'D3').pessoa).toBeNull();
  });
});
