import type {
  ConteudoDaChamada,
  PuloDeFase,
  RetratoDoPainel,
  SimulacaoDeFalha,
  TrocaDeIa,
} from '@pela-ordem/contracts/painel';
import { BASE, ESPERA_PARA_RECONECTAR_MS, enviarJson, pedir } from './servidor-http.ts';

/**
 * O servidor manda um retrato pelo menos a cada 5 s. Se o processo dele for morto à força, o Windows não avisa o
 * navegador: é por este silêncio que o painel descobre, em vez de seguir dizendo que está ao vivo.
 */
const SILENCIO_MAXIMO_MS = 12_000;

export type ConexaoDoPainel = 'CONECTANDO' | 'AO_VIVO' | 'CAIU';

export const painelHttp = {
  trocarIa: (corpo: TrocaDeIa) => enviarJson<void>('/painel/ia', corpo),
  simularFalha: (corpo: SimulacaoDeFalha) => enviarJson<void>('/painel/falhas', corpo),
  pular: (corpo: PuloDeFase) => enviarJson<void>('/painel/pular', corpo),
  conteudo: (chamadaId: string) =>
    pedir<ConteudoDaChamada>(`/painel/chamadas/${encodeURIComponent(chamadaId)}`),

  /** Recebe o retrato a cada mudança, e insiste até o servidor voltar. Devolve como parar. */
  acompanhar(aoRetrato: (r: RetratoDoPainel) => void, aoConexao: (c: ConexaoDoPainel) => void): () => void {
    let fonte: EventSource | null = null;
    let espera: ReturnType<typeof setTimeout> | undefined;
    let vigia: ReturnType<typeof setTimeout> | undefined;

    const recomecar = (daquiA: number) => {
      fonte?.close();
      clearTimeout(vigia);
      clearTimeout(espera);
      aoConexao('CAIU');
      espera = setTimeout(conectar, daquiA);
    };
    const conectar = () => {
      const nova = new EventSource(`${BASE}/painel/eventos`);
      fonte = nova;
      const sinalDeVida = () => {
        clearTimeout(vigia);
        vigia = setTimeout(() => recomecar(0), SILENCIO_MAXIMO_MS);
      };
      sinalDeVida();
      nova.addEventListener('retrato', (m) => {
        sinalDeVida();
        aoConexao('AO_VIVO');
        aoRetrato(JSON.parse(m.data) as RetratoDoPainel);
      });
      nova.addEventListener('error', () => recomecar(ESPERA_PARA_RECONECTAR_MS));
    };

    conectar();
    return () => {
      clearTimeout(espera);
      clearTimeout(vigia);
      fonte?.close();
    };
  },
};
