/**
 * Palavras-chave de JSON Schema que a saída estruturada da Anthropic não aceita (documentação de structured
 * outputs: restrições numéricas, de tamanho de texto e de lista). O Zod continua sendo a validação final:
 * tirar a palavra-chave do schema enviado não muda o que o serviço aceita.
 */
export const PALAVRAS_NAO_ACEITAS = [
  'minimum',
  'maximum',
  'exclusiveMinimum',
  'exclusiveMaximum',
  'multipleOf',
  'minLength',
  'maxLength',
  'minItems',
  'maxItems',
  'uniqueItems',
] as const;

/** Copia o schema sem as palavras-chave indicadas, em qualquer profundidade. `$schema` também sai. */
export function removerPalavras(schema: unknown, palavras: ReadonlySet<string>): unknown {
  if (Array.isArray(schema)) return schema.map((s) => removerPalavras(s, palavras));
  if (!schema || typeof schema !== 'object') return schema;
  const saida: Record<string, unknown> = {};
  for (const [chave, valor] of Object.entries(schema)) {
    if (chave === '$schema' || palavras.has(chave)) continue;
    // Dentro de "properties", as chaves são nomes de campo, não palavras-chave.
    if (chave === 'properties' && valor && typeof valor === 'object' && !Array.isArray(valor)) {
      saida[chave] = Object.fromEntries(
        Object.entries(valor).map(([k, v]) => [k, removerPalavras(v, palavras)]),
      );
      continue;
    }
    saida[chave] = removerPalavras(valor, palavras);
  }
  return saida;
}

/** Tenta achar, na mensagem de um 400, qual palavra-chave do schema a API recusou. */
export function palavraRecusada(mensagem: string, schema: Record<string, unknown>): string | undefined {
  const presentes = new Set<string>();
  const coletar = (s: unknown) => {
    if (Array.isArray(s)) s.forEach(coletar);
    else if (s && typeof s === 'object') {
      for (const [k, v] of Object.entries(s)) {
        presentes.add(k);
        coletar(v);
      }
    }
  };
  coletar(schema);
  const estruturais = new Set([
    'type',
    'properties',
    'required',
    'items',
    'anyOf',
    'enum',
    'additionalProperties',
  ]);
  return [...presentes].find(
    (k) =>
      !estruturais.has(k) &&
      new RegExp(`['"\`]?\\b${k}\\b['"\`]?`).test(mensagem) &&
      /schema|support|keyword|propert/i.test(mensagem),
  );
}
