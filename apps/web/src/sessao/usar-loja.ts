import { useEffect, useReducer } from 'react';
import { useStore } from 'zustand';
import { servidorHttp } from '../lib/servidor-http.ts';
import { horaDoJogo, type Relogios, relogios } from './cronometro.ts';
import { criarLoja, type Loja } from './loja.ts';

const CHAVE = 'pela-ordem:sessao';
const CHAVE_DOS_LIDOS = 'pela-ordem:lidos';

/** sessionStorage: sobrevive ao F5 e cada aba tem a sua partida. */
export const loja = criarLoja(servidorHttp, {
  ler: () => sessionStorage.getItem(CHAVE),
  gravar: (id) => sessionStorage.setItem(CHAVE, id),
  lerLidos: () => sessionStorage.getItem(CHAVE_DOS_LIDOS)?.split(' ').filter(Boolean) ?? [],
  gravarLidos: (ids) => sessionStorage.setItem(CHAVE_DOS_LIDOS, ids.join(' ')),
  apagar: () => {
    sessionStorage.removeItem(CHAVE);
    sessionStorage.removeItem(CHAVE_DOS_LIDOS);
  },
});

export const useLoja = <T>(escolher: (s: Loja) => T): T => useStore(loja, escolher);

const PASSO_DO_RELOGIO_MS = 250;

/** Os cronômetros da partida, atualizados algumas vezes por segundo. */
export function useRelogios(): Relogios {
  const estado = useLoja((s) => s.estado);
  const hora = useLoja((s) => s.hora);
  const [, redesenhar] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    const t = setInterval(redesenhar, PASSO_DO_RELOGIO_MS);
    return () => clearInterval(t);
  }, []);
  if (!hora) return { fase: null, explicacao: null, ultimaContestacao: null };
  return relogios(estado, horaDoJogo(hora, performance.now()));
}
