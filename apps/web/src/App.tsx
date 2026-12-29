import { TelaDeAutos } from './features/autos/TelaDeAutos.tsx';
import { TelaDoAviso } from './features/aviso/TelaDoAviso.tsx';
import { TelaDeEscolha } from './features/casos/TelaDeEscolha.tsx';
import { TelaDoCaso } from './features/casos/TelaDoCaso.tsx';
import { TelaDaConversa } from './features/conversa/TelaDaConversa.tsx';
import { TelaDoPlenario } from './features/plenario/TelaDoPlenario.tsx';
import { TelaDoPrologo } from './features/prologo/TelaDoPrologo.tsx';
import { TelaDoVeredito } from './features/veredito/TelaDoVeredito.tsx';
import { useLoja } from './sessao/usar-loja.ts';

export function App() {
  const tela = useLoja((s) => s.tela);
  const caso = useLoja((s) => s.caso);
  const prologo = useLoja((s) => s.prologo);
  const escolhido = useLoja((s) => s.casos?.find((c) => c.id === s.casoId));
  if (tela === 'PLENARIO') return <TelaDoPlenario />;
  if (tela === 'RESULTADO') return <TelaDoVeredito />;
  if (tela === 'CONVERSA' && caso) return <TelaDaConversa caso={caso} />;
  if (tela === 'AVISO') return <TelaDoAviso />;
  if (tela === 'AUTOS' && caso) return <TelaDeAutos caso={caso} />;
  if (tela === 'PROLOGO' && escolhido && prologo) return <TelaDoPrologo caso={escolhido} prologo={prologo} />;
  if (tela === 'CASO' && escolhido) return <TelaDoCaso caso={escolhido} />;
  return <TelaDeEscolha />;
}
