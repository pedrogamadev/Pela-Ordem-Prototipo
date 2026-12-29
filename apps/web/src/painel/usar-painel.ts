import type { RetratoDoPainel } from '@pela-ordem/contracts/painel';
import { useCallback, useEffect, useReducer, useState } from 'react';
import { type ConexaoDoPainel, painelHttp } from '../lib/painel-http.ts';
import { mensagemDoErro } from '../lib/servidor.ts';

/** O último retrato e quando ele chegou, no relógio desta janela. */
export type RetratoRecebido = RetratoDoPainel & { recebidoEm: number };

export function usePainel() {
  const [retrato, setRetrato] = useState<RetratoRecebido | null>(null);
  const [conexao, setConexao] = useState<ConexaoDoPainel>('CONECTANDO');
  const [erro, setErro] = useState<string | null>(null);

  useEffect(
    () => painelHttp.acompanhar((r) => setRetrato({ ...r, recebidoEm: performance.now() }), setConexao),
    [],
  );

  /** Roda um comando do painel. Se o servidor recusar, o motivo fica à vista até o próximo. */
  const executar = useCallback(async (comando: () => Promise<void>) => {
    setErro(null);
    try {
      await comando();
    } catch (e) {
      setErro(mensagemDoErro(e));
    }
  }, []);

  return { retrato, conexao, erro, executar };
}
export type Executar = ReturnType<typeof usePainel>['executar'];

const PASSO_MS = 200;

/** Redesenha quem conta tempo, sem redesenhar o painel inteiro. */
export function useAgora(): number {
  const [, redesenhar] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    const t = setInterval(redesenhar, PASSO_MS);
    return () => clearInterval(t);
  }, []);
  return performance.now();
}

/** Que horas são no relógio de parede do servidor, que é o das chamadas de IA. */
export const horaDoServidor = (r: Pick<RetratoRecebido, 'em' | 'recebidoEm'>, agora: number) =>
  r.em + (agora - r.recebidoEm);
