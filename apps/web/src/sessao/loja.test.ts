import type { EventoPublico, ResultadoDaPartida } from '@pela-ordem/contracts';
import { describe, expect, it, vi } from 'vitest';
import { ErroDoServidor, type Ouvinte, type PortaDoServidor } from '../lib/servidor.ts';
import { criarLoja, type Memoria } from './loja.ts';

const T = 1_000_000;
const caso = {
  id: '01-teste',
  titulo: 'Teste',
  nivel: 'MEDIO' as const,
  autos: [],
  conversaComCliente: [],
  dicas: { modo: 'QUANDO_PEDIR' as const, itens: [] },
};
const resultado: ResultadoDaPartida = {
  casoId: '01-teste',
  nivel: 'MEDIO',
  ata: [],
  veredito: 'ABSOLVIDO',
  quesitos: [],
  pontosObtidos: 10,
  pontosPossiveis: 20,
  bastidores: [],
  avaliacao: { situacao: 'PENDENTE' },
};
const inquiricao: EventoPublico[] = [
  { seq: 1, em: T, tipo: 'SESSAO_INICIADA', casoId: '01-teste', nivel: 'MEDIO' },
  { seq: 2, em: T, tipo: 'FASE_INICIADA', fase: 'INQUIRICAO', prazoEm: null },
  { seq: 3, em: T, tipo: 'PALAVRA_CONCEDIDA', participante: 'DEFESA' },
];
const veredito: EventoPublico = {
  seq: 40,
  em: T + 5_000,
  tipo: 'VEREDITO_PROFERIDO',
  veredito: 'ABSOLVIDO',
  quesitos: [],
};

function montar(guardada: string | null = null) {
  let salvo = guardada;
  const memoria: Memoria = {
    ler: () => salvo,
    gravar: (id) => {
      salvo = id;
    },
    apagar: () => {
      salvo = null;
    },
  };
  const parar = vi.fn();
  const ouvintes: Ouvinte[] = [];
  const porta = {
    saude: vi.fn(async () => ({ ok: true as const, ia: 'fake' as const })),
    listarCasos: vi.fn(async () => [
      { id: '01-teste', titulo: 'Teste', crime: '', resumo: '', niveis: ['MEDIO' as const], duracaoMin: 25 },
    ]),
    abrirCaso: vi.fn(async () => caso),
    criarSessao: vi.fn(async () => ({ id: 's1' })),
    enviar: vi.fn(async (_id: string, _cmd: unknown) => {}),
    resultado: vi.fn(async () => resultado),
    abandonar: vi.fn(async () => {}),
    acompanhar: vi.fn((_id: string, o: Ouvinte) => {
      ouvintes.push(o);
      return parar;
    }),
  } satisfies PortaDoServidor;
  const loja = criarLoja(porta, memoria, () => 0);
  const chegar = (...eventos: EventoPublico[]) => {
    for (const ev of eventos) ouvintes.at(-1)?.aoEvento(ev);
  };
  return { loja, porta, parar, chegar, ouvinte: () => ouvintes.at(-1) as Ouvinte, salvo: () => salvo };
}

async function jogando() {
  const m = montar();
  await m.loja.getState().iniciar();
  await m.loja.getState().lerAutos();
  await m.loja.getState().entrarNoPlenario();
  m.ouvinte().aoHora({ agora: T, velocidade: 1 });
  m.chegar(...inquiricao);
  return m;
}

describe('store da partida', () => {
  it('guarda os eventos e reduz com o evolve; seq repetido é ignorado e seq pulado é normal', async () => {
    const { loja, chegar } = await jogando();
    chegar(...inquiricao, { seq: 9, em: T, tipo: 'PERGUNTA_FEITA', numero: 1, texto: 'Oi?' });
    chegar({ seq: 9, em: T, tipo: 'PERGUNTA_FEITA', numero: 1, texto: 'Oi?' });
    expect(loja.getState().eventos.map((e) => e.seq)).toEqual([1, 2, 3, 9]);
    expect(loja.getState().estado).toMatchObject({ fase: 'INQUIRICAO', perguntas: 1, ultimoSeq: 9 });
  });

  it('clique duplo não envia duas vezes, nem entre a resposta HTTP e a chegada do evento', async () => {
    const { loja, porta, chegar } = await jogando();
    const { enviar } = loja.getState();
    const primeiro = enviar({ tipo: 'PERGUNTAR', texto: 'Oi?' });
    expect(await enviar({ tipo: 'PERGUNTAR', texto: 'Oi?' })).toBe(false);
    await Promise.resolve();
    await Promise.resolve();
    // O servidor já respondeu 202, mas a linha ainda não chegou pelo SSE.
    expect(loja.getState().enviando).toBe(true);
    chegar({ seq: 4, em: T, tipo: 'PERGUNTA_FEITA', numero: 1, texto: 'Oi?' });
    expect(await primeiro).toBe(true);
    expect(loja.getState().enviando).toBe(false);
    expect(porta.enviar).toHaveBeenCalledTimes(1);
    expect(porta.enviar.mock.calls[0]?.[1]).toMatchObject({
      comandoId: expect.stringMatching(/^[0-9a-f-]{36}$/),
    });
  });

  it('comando recusado: devolve false e guarda a mensagem do servidor', async () => {
    const { loja, porta } = await jogando();
    porta.enviar.mockRejectedValueOnce(new ErroDoServidor(409, 'AGUARDE_RESPOSTA', 'Aguarde a resposta.'));
    expect(await loja.getState().enviar({ tipo: 'PERGUNTAR', texto: 'Oi?' })).toBe(false);
    expect(loja.getState()).toMatchObject({ enviando: false, recusa: 'Aguarde a resposta.' });
  });

  it('F5 no meio da partida: volta ao plenário e descobre o caso pela ata', async () => {
    const { loja, porta, chegar, ouvinte } = montar('s1');
    await loja.getState().iniciar();
    expect(loja.getState()).toMatchObject({ tela: 'PLENARIO', sessaoId: 's1' });
    ouvinte().aoHora({ agora: T + 9_000, velocidade: 1 });
    chegar(...inquiricao);
    await vi.waitFor(() => expect(loja.getState().caso).toEqual(caso));
    expect(porta.abrirCaso).toHaveBeenCalledWith('01-teste', 'MEDIO');
    expect(loja.getState().tela).toBe('PLENARIO');
  });

  it('F5 depois do veredito: vai direto ao resultado', async () => {
    const { loja, chegar, ouvinte } = montar('s1');
    await loja.getState().iniciar();
    ouvinte().aoHora({ agora: T + 60_000, velocidade: 1 });
    chegar(...inquiricao, veredito);
    expect(loja.getState().tela).toBe('RESULTADO');
    await vi.waitFor(() => expect(loja.getState().resultado).toEqual(resultado));
  });

  it('veredito ao vivo: fica no plenário, para os votos abrirem um a um', async () => {
    const { loja, chegar } = await jogando();
    chegar(veredito);
    expect(loja.getState().tela).toBe('PLENARIO');
  });

  it('avaliação pronta: busca o resultado de novo e para de acompanhar', async () => {
    const { loja, porta, parar, ouvinte } = await jogando();
    loja.getState().mostrarResultado();
    await vi.waitFor(() => expect(loja.getState().resultado?.avaliacao.situacao).toBe('PENDENTE'));
    porta.resultado.mockResolvedValueOnce({ ...resultado, avaliacao: { situacao: 'FALHOU' } });
    parar.mockClear();
    ouvinte().aoSituacao({ situacao: 'AVALIACAO_PRONTA' });
    expect(parar).toHaveBeenCalled();
    await vi.waitFor(() => expect(loja.getState().resultado?.avaliacao.situacao).toBe('FALHOU'));
  });

  it('sair: chama abandonar, esquece a partida e volta à escolha', async () => {
    const { loja, porta, salvo } = await jogando();
    expect(salvo()).toBe('s1');
    await loja.getState().sairDaPartida();
    expect(porta.abandonar).toHaveBeenCalledWith('s1');
    expect(salvo()).toBeNull();
    expect(loja.getState()).toMatchObject({ tela: 'ESCOLHA', sessaoId: null, eventos: [] });
  });
});
