import { defineConfig } from 'vitest/config';

// Suíte de contrato contra provedores reais. Gasta crédito: só roda na mão, com a chave em apps/api/.env.
export default defineConfig({
  test: {
    include: ['apps/api/src/**/*.real.test.ts'],
    testTimeout: 60_000,
  },
});
