import { type CasoCarregado, carregarCaso, idsDosCasos } from '../../apps/api/src/casos/carregar.ts';
import { CASO_PADRAO } from '../partida-roteirizada.ts';

/** O caso de `--caso` ou o do roteiro. Sem nenhum dos dois, o caso 01. */
export function escolherCaso(pedido?: string, doRoteiro?: string): CasoCarregado {
  if (pedido && doRoteiro && pedido !== doRoteiro)
    throw new Error(`o roteiro é do caso ${doRoteiro}, mas --caso pediu ${pedido}`);
  const id = pedido ?? doRoteiro ?? CASO_PADRAO;
  const ids = idsDosCasos();
  if (ids.includes(id)) return carregarCaso(id);
  const lista = ids.map((i) => `  ${i}  ${carregarCaso(i).caso.ficha.titulo}`);
  throw new Error(`o caso "${id}" não existe. Casos disponíveis:\n${lista.join('\n')}`);
}
