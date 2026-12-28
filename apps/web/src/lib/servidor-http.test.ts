import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Conexao } from './servidor.ts';
import { servidorHttp } from './servidor-http.ts';

/** O mínimo do EventSource, dirigido pelo teste. */
class FonteFalsa extends EventTarget {
  static readonly CLOSED = 2;
  static criadas: FonteFalsa[] = [];
  readyState = 0;
  constructor() {
    super();
    FonteFalsa.criadas.push(this);
  }
  close() {
    this.readyState = 2;
  }
  mandarHora() {
    this.dispatchEvent(new MessageEvent('hora', { data: '{"agora":0,"velocidade":1}' }));
  }
}

const ultima = () => FonteFalsa.criadas.at(-1) as FonteFalsa;
const acompanhar = () => {
  const conexoes: Conexao[] = [];
  const parar = servidorHttp.acompanhar('s1', {
    aoEvento: () => {},
    aoHora: () => {},
    aoSituacao: () => {},
    aoConexao: (c) => conexoes.push(c),
  });
  ultima().dispatchEvent(new Event('open'));
  return { conexoes, parar };
};

describe('conexão com o servidor', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    FonteFalsa.criadas = [];
    vi.stubGlobal('EventSource', FonteFalsa);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('enquanto a hora chega, a conexão é a mesma', () => {
    const { conexoes, parar } = acompanhar();
    for (let i = 0; i < 10; i++) {
      vi.advanceTimersByTime(15_000);
      ultima().mandarHora();
    }
    expect(conexoes).toEqual(['CONECTADA']);
    expect(FonteFalsa.criadas).toHaveLength(1);
    parar();
  });

  it('queda sem aviso: depois do silêncio, avisa e reconecta', () => {
    const { conexoes, parar } = acompanhar();
    vi.advanceTimersByTime(35_000);
    expect(conexoes).toEqual(['CONECTADA', 'RECONECTANDO']);
    expect(FonteFalsa.criadas).toHaveLength(2);
    ultima().dispatchEvent(new Event('open'));
    expect(conexoes.at(-1)).toBe('CONECTADA');
    parar();
  });

  it('servidor reiniciado: a partida não existe mais', async () => {
    const corpo = JSON.stringify({ codigo: 'SESSAO_NAO_ENCONTRADA', mensagem: 'Sumiu.' });
    vi.stubGlobal('fetch', async () => new Response(corpo, { status: 404 }));
    const { conexoes } = acompanhar();
    ultima().close();
    ultima().dispatchEvent(new Event('error'));
    await vi.waitFor(() => expect(conexoes.at(-1)).toBe('PERDIDA'));
    vi.advanceTimersByTime(120_000);
    expect(FonteFalsa.criadas).toHaveLength(1);
  });

  it('depois de parar, não reconecta', () => {
    acompanhar().parar();
    vi.advanceTimersByTime(120_000);
    expect(FonteFalsa.criadas).toHaveLength(1);
  });
});
