import { readdirSync } from 'node:fs';
import { join } from 'node:path';

const pasta = join(import.meta.dirname, '..', 'cases');
const casos = readdirSync(pasta, { withFileTypes: true }).filter((d) => d.isDirectory());
console.log(`validar-casos: ${casos.length} caso(s) encontrados.`);
