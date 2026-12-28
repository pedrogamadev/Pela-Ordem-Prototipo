import { carregarAmbiente, temChave } from '../../../config/ambiente.ts';
import { suiteDeContrato } from '../contrato.ts';
import { ProvedorAnthropic } from './anthropic.ts';

carregarAmbiente();

// Gasta crédito: roda só por `pnpm test:provedores` e é pulada sem ANTHROPIC_API_KEY em apps/api/.env.
suiteDeContrato('anthropic', {
  criar: () => new ProvedorAnthropic(),
  modelo: 'claude-haiku-5-5',
  pular: !temChave('ANTHROPIC_API_KEY'),
});
