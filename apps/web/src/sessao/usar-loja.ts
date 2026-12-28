import { useEffect, useState } from 'react';
import { useStore } from 'zustand';
import { servidorHttp } from '../lib/servidor-http.ts';
import { horaDoJogo, type Relogios, relogios } from './cronometro.ts';
import { criarLoja, type Loja } from './loja.ts';

const CHAVE = 'pela-ordem:sessao';

/** sessionStorage: sobrevive ao F5 e cada aba tem a sua partida. */
export const loja = criarLoja(servidorHttp, {
  ler: () => sessionStorage.getItem(CHAVE),
  gravar: (id) => sessionStorage.setItem(CHAVE, id),
  apagar: () => sessionStorage.removeItem(CHAVE),
});

export const useLoja = <T>(escolher: (s: Loja) => T): T => useStore(loja, escolher);

const PASSO_DO_RELOGIO_MS = 250;

/** Os cronômetros da partida, atualizados algumas vezes por segundo. */
export function useRelogios(): Relogios {
  const estado = useLoja((s) => s.estado);
  const hora = useLoja((s) => s.hora);
  const [agora, setAgora] = useState(() => performance.now());
  useEffect(() => {
    const t = setInterval(() => setAgora(performance.now()), PASSO_DO_RELOGIO_MS);
    return () => clearInterval(t);
  }, []);
  if (!hora) return { fase: null, explicacao: null };
  return relogios(estado, horaDoJogo(hora, Math.max(agora, hora.recebidaEm)));
}
