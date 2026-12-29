import type { DocumentoDoAluno } from '@pela-ordem/contracts';

export type Citacao = {
  documentoId: string;
  titulo: string;
  tituloCurto: string;
  rotulo: string;
  texto: string;
};
export type PontoDaLinha = { quando: string; hora: string; dia: string; citacoes: Citacao[] };

/** "2026-03-14T21:40" vira "21h40", e a hora cheia vira "23h". */
function horaBr(quando: string): string {
  const [hora, minuto] = quando.slice(11, 16).split(':');
  return `${Number(hora)}h${minuto === '00' ? '' : minuto}`;
}

/**
 * Os horários que os documentos já lidos citam, em ordem. Documento fechado não põe nada aqui: a linha
 * ajuda a cruzar o que o aluno leu, e não lê por ele.
 */
export function linhaDoTempo(autos: readonly DocumentoDoAluno[], lidos: readonly string[]): PontoDaLinha[] {
  const pontos = new Map<string, Citacao[]>();
  for (const d of autos) {
    if (!lidos.includes(d.id)) continue;
    for (const h of d.horarios) {
      const citacoes = pontos.get(h.quando) ?? [];
      const { id: documentoId, titulo, tituloCurto } = d;
      citacoes.push({ documentoId, titulo, tituloCurto, rotulo: h.rotulo, texto: h.texto });
      pontos.set(h.quando, citacoes);
    }
  }
  return [...pontos]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([quando, citacoes]) => ({
      quando,
      hora: horaBr(quando),
      dia: `${quando.slice(8, 10)}/${quando.slice(5, 7)}`,
      citacoes,
    }));
}
