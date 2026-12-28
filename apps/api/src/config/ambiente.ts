import { join } from 'node:path';

/** apps/api/.env, que está no .gitignore. */
export const CAMINHO_ENV = join(import.meta.dirname, '..', '..', '.env');

/**
 * Carrega apps/api/.env com o carregador nativo do Node (sem dotenv). Arquivo ausente não é erro:
 * o CI roda sem chave. Nada daqui é impresso.
 */
export function carregarAmbiente(caminho = CAMINHO_ENV): boolean {
  try {
    process.loadEnvFile(caminho);
    return true;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw new Error(`não foi possível ler ${caminho}: ${(e as Error).message}`);
  }
}

export function temChave(variavel: string): boolean {
  return Boolean(process.env[variavel]?.trim());
}
