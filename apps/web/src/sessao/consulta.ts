import type { CasoDoAluno, DocumentoDoAluno, PessoaDosAutos } from '@pela-ordem/contracts';
import { ETAPAS } from '../lib/documentos.ts';

/** O que a aba Autos mostra. */
export type Vista =
  { tipo: 'LISTA' | 'GRIFOS' | 'LINHA_DO_TEMPO' | 'GERAL' | 'CLIENTE' } | { tipo: 'DOCUMENTO'; id: string };

/** A coluna do plenário: qual aba está aberta e onde o aluno parou nos autos. */
export type Consulta = {
  aba: 'ATA' | 'AUTOS';
  vista: Vista;
  /** Só os documentos em que esta pessoa aparece. */
  pessoa: string | null;
  /** Última linha da ata quando o aluno saiu dela. O que vier depois é novo. */
  ataVistaAte: number;
};

export const CONSULTA_INICIAL: Consulta = {
  aba: 'ATA',
  vista: { tipo: 'LISTA' },
  pessoa: null,
  ataVistaAte: 0,
};

/** Volta ao mesmo lugar dos autos em que o aluno parou. */
export const abrirAutos = (c: Consulta, ultimoSeq: number): Consulta =>
  c.aba === 'AUTOS' ? c : { ...c, aba: 'AUTOS', ataVistaAte: ultimoSeq };

export const abrirAta = (c: Consulta): Consulta => ({ ...c, aba: 'ATA' });

export const consultarPessoa = (c: Consulta, pessoa: string | null): Consulta => ({
  ...c,
  vista: { tipo: 'LISTA' },
  pessoa,
});

/** Um documento fora do filtro, aberto por um grifo ou pela linha do tempo, tira o filtro. */
export const abrirDocumento = (c: Consulta, autos: readonly DocumentoDoAluno[], id: string): Consulta => ({
  ...c,
  vista: { tipo: 'DOCUMENTO', id },
  pessoa: documentosDaPessoa(autos, c.pessoa).some((d) => d.id === id) ? c.pessoa : null,
});

/** Na ordem em que a lista mostra: por etapa do processo. */
export function documentosDaPessoa(
  autos: readonly DocumentoDoAluno[],
  pessoa: string | null,
): DocumentoDoAluno[] {
  return ETAPAS.flatMap((etapa) =>
    autos.filter((d) => d.etapa === etapa.id && (pessoa === null || d.pessoas.includes(pessoa))),
  );
}

/** Onde o documento está na lista e quem vem antes e depois. */
export function vizinhos(documentos: readonly DocumentoDoAluno[], id: string) {
  const i = documentos.findIndex((d) => d.id === id);
  return {
    posicao: i + 1,
    total: documentos.length,
    anterior: (i > 0 && documentos[i - 1]?.id) || null,
    proximo: (i >= 0 && documentos[i + 1]?.id) || null,
  };
}

export type Figura = NonNullable<PessoaDosAutos['figura']>;

/** Quem está em cena e aparece em algum documento do nível. */
export function figurasNosAutos({
  autos,
  pessoasDosAutos,
}: Pick<CasoDoAluno, 'autos' | 'pessoasDosAutos'>): Partial<
  Record<Figura, { pessoa: string; documentos: number }>
> {
  return Object.fromEntries(
    pessoasDosAutos.flatMap(({ id, figura }) => {
      const documentos = documentosDaPessoa(autos, id).length;
      return figura && documentos > 0 ? [[figura, { pessoa: id, documentos }]] : [];
    }),
  );
}
