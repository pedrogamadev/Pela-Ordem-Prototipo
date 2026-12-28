import { carregarAmbiente, temChave } from '../../../config/ambiente.ts';
import { suiteDeContrato } from '../contrato.ts';
import { ProvedorGoogle } from './google.ts';

carregarAmbiente();

// Usa a cota da conta: roda só por `pnpm test:provedores` e é pulada sem GEMINI_API_KEY em apps/api/.env.
suiteDeContrato('google', {
  criar: () => new ProvedorGoogle(),
  modelo: 'gemini-3.5-flash-lite',
  pular: !temChave('GEMINI_API_KEY'),
});
