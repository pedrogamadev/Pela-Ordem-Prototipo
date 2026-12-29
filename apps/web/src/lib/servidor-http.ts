import type { ErroHttp } from '@pela-ordem/contracts';
import { ErroDoServidor, type PortaDoServidor } from './servidor.ts';

/** O Vite encaminha /api para o servidor local. */
export const BASE = '/api';
export const ESPERA_PARA_RECONECTAR_MS = 2_000;
/** O servidor manda a hora a cada 15 s. Dois silêncios seguidos = conexão morta que ninguém fechou. */
const SILENCIO_MAXIMO_MS = 35_000;

function lerErro(status: number, texto: string): ErroDoServidor {
  try {
    const corpo = JSON.parse(texto) as Partial<ErroHttp>;
    if (corpo.codigo && corpo.mensagem) return new ErroDoServidor(status, corpo.codigo, corpo.mensagem);
  } catch {
    // Não veio do servidor do jogo (proxy fora do ar, por exemplo).
  }
  return new ErroDoServidor(status, 'SEM_RESPOSTA', 'O servidor não respondeu. Tente de novo.');
}

export async function pedir<T>(caminho: string, init?: RequestInit): Promise<T> {
  let resposta: Response;
  let texto: string;
  try {
    resposta = await fetch(BASE + caminho, init);
    texto = await resposta.text();
  } catch {
    throw new ErroDoServidor(0, 'SEM_CONEXAO', 'Sem conexão com o servidor. Tente de novo.');
  }
  if (!resposta.ok) throw lerErro(resposta.status, texto);
  return (texto ? JSON.parse(texto) : undefined) as T;
}

export const enviarJson = <T>(caminho: string, corpo: unknown) =>
  pedir<T>(caminho, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  });

export const servidorHttp: PortaDoServidor = {
  saude: () => pedir('/saude'),
  listarCasos: () => pedir('/casos'),
  abrirPrologo: (casoId) => pedir(`/casos/${encodeURIComponent(casoId)}/prologo`),
  abrirCaso: (casoId, nivel) => pedir(`/casos/${encodeURIComponent(casoId)}?nivel=${nivel}`),
  criarSessao: (casoId, nivel) => enviarJson('/sessoes', { casoId, nivel }),
  enviar: (sessaoId, comando) => enviarJson(`/sessoes/${sessaoId}/comandos`, comando),
  resultado: (sessaoId) => pedir(`/sessoes/${sessaoId}/resultado`),
  abandonar: (sessaoId) => pedir(`/sessoes/${sessaoId}/abandonar`, { method: 'POST' }),

  acompanhar(sessaoId, ouvinte) {
    let fonte: EventSource | null = null;
    let espera: ReturnType<typeof setTimeout> | undefined;
    let vigia: ReturnType<typeof setTimeout> | undefined;
    let parado = false;

    const conectar = () => {
      const nova = new EventSource(`${BASE}/sessoes/${sessaoId}/eventos`);
      fonte = nova;
      const sinalDeVida = () => {
        clearTimeout(vigia);
        vigia = setTimeout(() => {
          // Queda sem aviso: o navegador acha que ainda está conectado. A ata volta inteira, e o store ignora
          // o que já tem.
          nova.close();
          ouvinte.aoConexao('RECONECTANDO');
          conectar();
        }, SILENCIO_MAXIMO_MS);
      };
      const ouvir = <T>(tipo: string, fn: (dados: T) => void) =>
        nova.addEventListener(tipo, (m) => {
          sinalDeVida();
          fn(JSON.parse(m.data) as T);
        });
      sinalDeVida();
      ouvir('evento', ouvinte.aoEvento);
      ouvir('hora', ouvinte.aoHora);
      ouvir('situacao', ouvinte.aoSituacao);
      nova.addEventListener('open', () => ouvinte.aoConexao('CONECTADA'));
      nova.addEventListener('error', () => {
        if (parado) return;
        ouvinte.aoConexao('RECONECTANDO');
        // Queda de rede: o próprio navegador reconecta e manda o Last-Event-ID.
        if (nova.readyState !== EventSource.CLOSED) return;
        clearTimeout(vigia);
        void conferirSeExiste();
      });
    };

    /** O servidor recusou o stream. 404 = a partida sumiu; o resto é passageiro. */
    const conferirSeExiste = async () => {
      const erro = await servidorHttp.resultado(sessaoId).then(
        () => null,
        (e: unknown) => e,
      );
      if (parado) return;
      if (erro instanceof ErroDoServidor && erro.codigo === 'SESSAO_NAO_ENCONTRADA')
        ouvinte.aoConexao('PERDIDA');
      else espera = setTimeout(conectar, ESPERA_PARA_RECONECTAR_MS);
    };

    conectar();
    return () => {
      parado = true;
      clearTimeout(espera);
      clearTimeout(vigia);
      fonte?.close();
    };
  },
};
