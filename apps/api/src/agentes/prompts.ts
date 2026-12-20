import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const PASTA = join(import.meta.dirname, 'prompts');
const lidos = new Map<string, string>();

/**
 * Lê prompts/<agente>.v<n>.md. O .md é versionado em CRLF; aqui vira LF, para o bloco estável ser byte a byte
 * igual em Windows e Linux (cache de prompt é por prefixo exato).
 */
export function carregarPrompt(versao: string): string {
  const pronto = lidos.get(versao);
  if (pronto) return pronto;
  const texto = readFileSync(join(PASTA, `${versao}.md`), 'utf8')
    .replace(/\r\n/g, '\n')
    .trim();
  lidos.set(versao, texto);
  return texto;
}
