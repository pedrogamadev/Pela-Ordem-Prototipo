import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// O endereço do servidor (proxy de /api) entra por quem sobe a tela: scripts/tela.ts.
export default defineConfig({
  plugins: [react(), tailwindcss()],
});
