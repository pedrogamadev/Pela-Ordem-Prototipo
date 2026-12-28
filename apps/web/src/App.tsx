import { TelaDeAutos } from './features/autos/TelaDeAutos.tsx';
import { TelaDeEscolha } from './features/casos/TelaDeEscolha.tsx';
import { TelaDoPlenario } from './features/plenario/TelaDoPlenario.tsx';
import { TelaDoVeredito } from './features/veredito/TelaDoVeredito.tsx';
import { useLoja } from './sessao/usar-loja.ts';

export function App() {
  const tela = useLoja((s) => s.tela);
  const caso = useLoja((s) => s.caso);
  if (tela === 'PLENARIO') return <TelaDoPlenario />;
  if (tela === 'RESULTADO') return <TelaDoVeredito />;
  if (tela === 'AUTOS' && caso) return <TelaDeAutos caso={caso} />;
  return <TelaDeEscolha />;
}
