import { useEffect, useReducer } from 'react';
import { useStore } from 'zustand';
import { servidorHttp } from '../lib/servidor-http.ts';
import { horaDoJogo, type Relogios, relogios } from './cronometro.ts';
import { criarLoja, type Loja } from './loja.ts';

const CHAVE = 'pela-ordem:sessao';
const CHAVE_DOS_LIDOS = 'pela-ordem:lidos';
const CHAVE_DOS_GRIFOS = 'pela-ordem:grifos';
const CHAVE_DO_AVISO = 'pela-ordem:aviso';

const lerLista = (chave: string) => sessionStorage.getItem(chave)?.split(' ').filter(Boolean) ?? [];
const gravarLista = (chave: string, ids: string[]) => sessionStorage.setItem(chave, ids.join(' '));

/**
 * sessionStorage: sobrevive ao F5 e cada aba tem a sua partida. Só o aviso fica no localStorage: ele vale para
 * as próximas partidas.
 */
export const loja = criarLoja(servidorHttp, {
  ler: () => sessionStorage.getItem(CHAVE),
  gravar: (id) => sessionStorage.setItem(CHAVE, id),
  lerLidos: () => lerLista(CHAVE_DOS_LIDOS),
  gravarLidos: (ids) => gravarLista(CHAVE_DOS_LIDOS, ids),
  lerGrifos: () => lerLista(CHAVE_DOS_GRIFOS),
  gravarGrifos: (ids) => gravarLista(CHAVE_DOS_GRIFOS, ids),
  apagar: () => {
    for (const chave of [CHAVE, CHAVE_DOS_LIDOS, CHAVE_DOS_GRIFOS]) sessionStorage.removeItem(chave);
  },
  avisoConhecido: () => localStorage.getItem(CHAVE_DO_AVISO) === '1',
  gravarAvisoConhecido: () => localStorage.setItem(CHAVE_DO_AVISO, '1'),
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
