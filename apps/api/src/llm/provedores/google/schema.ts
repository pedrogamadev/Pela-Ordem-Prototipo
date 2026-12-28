/** O que o `responseJsonSchema` do Gemini aceita (referência da API). O resto do JSON Schema não vai. */
const PALAVRAS_ACEITAS = new Set([
  '$id',
  '$defs',
  '$ref',
  '$anchor',
  'type',
  'format',
  'title',
  'description',
  'enum',
  'items',
  'prefixItems',
  'minItems',
  'maxItems',
  'minimum',
  'maximum',
  'anyOf',
  'oneOf',
  'properties',
  'additionalProperties',
  'required',
]);

/** Dentro destas, as chaves são nomes escolhidos por nós, não palavras-chave. */
const COM_NOMES_LIVRES = new Set(['properties', '$defs']);

type Objeto = Record<string, unknown>;
const ehObjeto = (v: unknown): v is Objeto => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Deixa só as palavras aceitas e grava a ordem dos campos em `propertyOrdering`: o juiz precisa escrever o
 * motivo antes da decisão. O Zod continua sendo a validação final.
 */
export function adaptarSchema(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(adaptarSchema);
  if (!ehObjeto(schema)) return schema;
  const saida: Objeto = {};
  for (const [chave, valor] of Object.entries(schema)) {
    if (!PALAVRAS_ACEITAS.has(chave)) continue;
    saida[chave] =
      COM_NOMES_LIVRES.has(chave) && ehObjeto(valor)
        ? Object.fromEntries(Object.entries(valor).map(([nome, v]) => [nome, adaptarSchema(v)]))
        : adaptarSchema(valor);
  }
  if (ehObjeto(schema.properties)) saida.propertyOrdering = Object.keys(schema.properties);
  return saida;
}
