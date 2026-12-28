import { defineConfig } from 'vitest/config';

// Suíte do CI: sem chave e sem rede. Testes contra provedores reais ficam em *.real.test.ts
// e rodam só por `pnpm test:provedores`.
export default defineConfig({
  test: {
    include: ['packages/*/src/**/*.test.ts', 'apps/*/src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'],
    exclude: ['**/node_modules/**', '**/*.real.test.ts'],
    passWithNoTests: true,
  },
});
