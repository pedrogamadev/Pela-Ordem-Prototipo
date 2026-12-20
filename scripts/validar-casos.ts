import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { validarCaso } from '@pela-ordem/contracts';

export const PASTA_CASOS = join(import.meta.dirname, '..', 'cases');

export function lerCasoBruto(pasta: string): unknown {
  return JSON.parse(readFileSync(join(PASTA_CASOS, pasta, 'caso.json'), 'utf8'));
}

function principal(): number {
  const pastas = readdirSync(PASTA_CASOS, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);
  let falhas = 0;
  for (const pasta of pastas) {
    const r = validarCaso(lerCasoBruto(pasta));
    if (r.ok) {
      console.log(`✔ ${pasta}`);
    } else {
      falhas++;
      console.error(`✘ ${pasta}`);
      for (const e of r.erros) console.error(`   - ${e}`);
    }
  }
  console.log(`validar-casos: ${pastas.length - falhas} de ${pastas.length} caso(s) válidos.`);
  return falhas === 0 ? 0 : 1;
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('validar-casos.ts')) {
  process.exitCode = principal();
}
