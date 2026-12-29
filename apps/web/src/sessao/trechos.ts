import type { DocumentoDoAluno } from '@pela-ordem/contracts';

/** Uma frase de um documento: o que dá para grifar e citar. O id é o que fica guardado. */
export type Trecho = { id: string; documento: DocumentoDoAluno; texto: string };

const FIM_DE_FRASE = /([.;!?])[”"')]*\s+/g;
/** Depois destas, o ponto não encerra a frase. Uma letra só é inicial de nome: "J. Nunes". */
const ABREVIACAO = /(?:^|[\s(])(?:\p{L}|arts?|fls?|incs?|drs?|dras?|srs?|sras?|profa?|av|del)\.$/iu;
const COMECA_FRASE = /^[\p{Lu}\d“"'(-]/u;

/** As frases de um documento, na ordem. O ponto e vírgula também separa: é como se escreve um depoimento. */
export function trechosDe(conteudo: string): string[] {
  const trechos: string[] = [];
  let inicio = 0;
  for (const corte of conteudo.matchAll(FIM_DE_FRASE)) {
    const fim = corte.index + corte[0].length;
    const antes = conteudo.slice(inicio, corte.index + 1);
    const soAbreviou =
      corte[1] === '.' && (ABREVIACAO.test(antes) || !COMECA_FRASE.test(conteudo.slice(fim)));
    if (soAbreviou) continue;
    trechos.push(conteudo.slice(inicio, fim).trim());
    inicio = fim;
  }
  const resto = conteudo.slice(inicio).trim();
  return resto ? [...trechos, resto] : trechos;
}

/** "D11:1" é a segunda frase do D11. */
export const idDoTrecho = (documentoId: string, indice: number) => `${documentoId}:${indice}`;

/** Os grifos na ordem dos autos, e não na ordem em que foram feitos. Id que não existe mais é ignorado. */
export function trechosGrifados(autos: readonly DocumentoDoAluno[], grifos: readonly string[]): Trecho[] {
  return autos.flatMap((documento) =>
    trechosDe(documento.conteudo)
      .map((texto, i) => ({ id: idDoTrecho(documento.id, i), documento, texto }))
      .filter((t) => grifos.includes(t.id)),
  );
}
