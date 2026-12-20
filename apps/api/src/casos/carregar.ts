import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type CasePack, validarCaso } from '@pela-ordem/contracts';

export const PASTA_CASOS = join(import.meta.dirname, '..', '..', '..', '..', 'cases');

export type CasoCarregado = { caso: CasePack; hash: string };

/** Lê, valida e calcula o hash do caso. A sessão grava id, versão e hash. */
export function carregarCaso(id: string): CasoCarregado {
  const texto = readFileSync(join(PASTA_CASOS, id, 'caso.json'), 'utf8');
  const r = validarCaso(JSON.parse(texto));
  if (!r.ok) throw new Error(`caso ${id} inválido:\n${r.erros.join('\n')}`);
  return { caso: r.caso, hash: createHash('sha256').update(texto).digest('hex').slice(0, 16) };
}
