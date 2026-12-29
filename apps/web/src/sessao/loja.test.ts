import type { EventoPublico, PrologoDoAluno, ResultadoDaPartida, Saude } from '@pela-ordem/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErroDoServidor, type Ouvinte, type PortaDoServidor } from '../lib/servidor.ts';
import { criarLoja, type Memoria } from './loja.ts';
import { ANTECEDENCIA_DO_ENVIO_MS } from './rascunho.ts';

const T = 1_000_000;
const caso = {
  id: '01-teste',
  titulo: 'Teste',
  crime: '',
  resumo: '',
  nivel: 'MEDIO' as const,
  personagens: {
    juiz: { id: 'juiza', nome: 'Juíza', cargo: 'Juíza' as const },
    promotor: { id: 'promotor', nome: 'Promotor', cargo: 'Promotor' as const },
    reu: { nome: 'Réu' },
    testemunha: { id: 'tereza', nome: 'Tereza' },
  },
  autos: [],
  pessoasDosAutos: [],
  conversaComCliente: {
    cena: [{ quem: 'CLIENTE' as const, texto: 'Não fui eu.', cenario: 'PARLATORIO' as const }],
    perguntas: [],
  },
  dicas: { modo: 'QUANDO_PEDIR' as const, itens: [] },
};
const prologo: PrologoDoAluno = {
  cenas: [{ quadro: 'BAR', dia: '2026-03-14', texto: 'Dois homens discutem.' }],
  testemunhaId: 'tereza',
  temFotoDaVitima: false,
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

function montar(
  guardada: string | null = null,
  agoraLocal: () => number = () => 0,
  lidosGuardados: string[] = [],
  grifosGuardados: string[] = [],
) {
  let salvo = guardada;
  let lidos = lidosGuardados;
  let grifos = grifosGuardados;
  let avisoConhecido = false;
  const memoria: Memoria = {
    ler: () => salvo,
    gravar: (id) => {
      salvo = id;
    },
    lerLidos: () => lidos,
    gravarLidos: (ids) => {
      lidos = ids;
    },
    lerGrifos: () => grifos,
    gravarGrifos: (ids) => {
      grifos = ids;
    },
    apagar: () => {
      salvo = null;
      lidos = [];
      grifos = [];
    },
    avisoConhecido: () => avisoConhecido,
    gravarAvisoConhecido: () => {
      avisoConhecido = true;
    },
  };
  const parar = vi.fn();
  const ouvintes: Ouvinte[] = [];
  const porta = {
    saude: vi.fn(async (): Promise<Saude> => ({ ok: true, ia: 'fake' })),
    listarCasos: vi.fn(async () => [
      {
        id: '01-teste',
        titulo: 'Teste',
        crime: '',
        resumo: '',
        niveis: [{ nivel: 'MEDIO' as const, documentos: 1 }],
        duracaoMin: 25,
        personagens: {
          juiz: caso.personagens.juiz,
          promotor: caso.personagens.promotor,
          reu: caso.personagens.reu,
        },
      },
    ]),
    abrirPrologo: vi.fn(async () => prologo),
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
  const loja = criarLoja(porta, memoria, agoraLocal);
  const chegar = (...eventos: EventoPublico[]) => {
    for (const ev of eventos) ouvintes.at(-1)?.aoEvento(ev);
  };
  return {
    loja,
    porta,
    parar,
    chegar,
    ouvinte: () => ouvintes.at(-1) as Ouvinte,
    salvo: () => salvo,
    lidos: () => lidos,
    grifos: () => grifos,
  };
}

async function jogando() {
  const m = montar();
  await m.loja.getState().iniciar();
  await m.loja.getState().conversarComCliente();
  m.loja.getState().lerAutos();
  await m.loja.getState().entrarNoPlenario();
  m.ouvinte().aoHora({ agora: T, velocidade: 1 });
  m.chegar(...inquiricao);
  return m;
}

describe('antes do plenário', () => {
  it('escolha, conversa com o cliente, autos: o caso é buscado uma vez só', async () => {
    const { loja, porta } = montar();
    await loja.getState().iniciar();
    expect(loja.getState().tela).toBe('ESCOLHA');
    await loja.getState().conversarComCliente();
    expect(loja.getState()).toMatchObject({ tela: 'CONVERSA', caso });
    loja.getState().lerAutos();
    expect(loja.getState().tela).toBe('AVISO');
    loja.getState().aceitarAviso();
    expect(loja.getState().tela).toBe('AUTOS');
    loja.getState().reverConversa();
    expect(loja.getState().tela).toBe('CONVERSA');
    expect(porta.abrirCaso).toHaveBeenCalledTimes(1);
  });

  it('o aviso de ficção aparece uma vez por partida: rever a conversa volta direto aos autos', async () => {
    const { loja } = montar();
    await loja.getState().iniciar();
    await loja.getState().conversarComCliente();
    loja.getState().lerAutos();
    loja.getState().aceitarAviso();
    loja.getState().reverConversa();
    loja.getState().lerAutos();
    expect(loja.getState().tela).toBe('AUTOS');

    // Outra partida: o aviso volta.
    loja.getState().voltarAoCaso();
    await loja.getState().conversarComCliente();
    loja.getState().lerAutos();
    expect(loja.getState().tela).toBe('AVISO');
  });

  it('da segunda partida em diante o aviso já é conhecido, mesmo depois de sair da partida', async () => {
    const { loja } = await jogando();
    expect(loja.getState()).toMatchObject({ avisoVisto: false, avisoConhecido: false });
    loja.getState().aceitarAviso();
    await loja.getState().sairDaPartida();

    await loja.getState().conversarComCliente();
    loja.getState().lerAutos();
    expect(loja.getState()).toMatchObject({ tela: 'AVISO', avisoConhecido: true });
  });

  it('se a história não carregar, o caso abre direto na dificuldade, sem falha', async () => {
    const { loja, porta } = montar();
    await loja.getState().iniciar();
    porta.abrirPrologo.mockRejectedValueOnce(new ErroDoServidor(0, 'SEM_REDE', 'Sem conexão.'));
    await loja.getState().escolherCaso('01-teste');
    expect(loja.getState()).toMatchObject({ tela: 'CASO', casoId: '01-teste', prologo: null, falha: null });
  });

  it('caso que não abre: continua na escolha, com o motivo', async () => {
    const { loja, porta } = montar();
    await loja.getState().iniciar();
    porta.abrirCaso.mockRejectedValueOnce(new ErroDoServidor(0, 'SEM_REDE', 'Sem conexão.'));
    await loja.getState().conversarComCliente();
    expect(loja.getState()).toMatchObject({ tela: 'ESCOLHA', falha: 'Sem conexão.', carregando: false });
  });

  it('a IA trocada no painel aparece ao conferir, e sem servidor fica a última que se sabia', async () => {
    const { loja, porta } = montar();
    await loja.getState().iniciar();
    expect(loja.getState().ia).toBe('fake');
    porta.saude.mockResolvedValueOnce({ ok: true, ia: 'mista' });
    await loja.getState().conferirIa();
    expect(loja.getState().ia).toBe('mista');
    porta.saude.mockRejectedValueOnce(new ErroDoServidor(0, 'SEM_REDE', 'Sem conexão.'));
    await loja.getState().conferirIa();
    expect(loja.getState()).toMatchObject({ ia: 'mista', falha: null });
  });

  it('escolher um caso passa a história, depois abre a página dele, e dá para voltar ao catálogo', async () => {
    const { loja, porta } = montar();
    await loja.getState().iniciar();
    await loja.getState().escolherCaso('01-teste');
    expect(loja.getState()).toMatchObject({ tela: 'PROLOGO', casoId: '01-teste', prologo });
    loja.getState().verDificuldade();
    expect(loja.getState()).toMatchObject({ tela: 'CASO', casoId: '01-teste' });
    loja.getState().voltarParaEscolha();
    expect(loja.getState().tela).toBe('ESCOLHA');
    expect(porta.abrirCaso).not.toHaveBeenCalled();
  });

  it('caso que não abre: continua na página dele com o motivo, que não segue para o catálogo', async () => {
    const { loja, porta } = montar();
    await loja.getState().iniciar();
    await loja.getState().escolherCaso('01-teste');
    loja.getState().verDificuldade();
    porta.abrirCaso.mockRejectedValueOnce(new ErroDoServidor(0, 'SEM_REDE', 'Sem conexão.'));
    await loja.getState().conversarComCliente();
    expect(loja.getState()).toMatchObject({ tela: 'CASO', falha: 'Sem conexão.' });
    loja.getState().voltarParaEscolha();
    expect(loja.getState()).toMatchObject({ tela: 'ESCOLHA', falha: null });
  });

  it('sem a lista de casos, voltar mantém a falha: é ela que oferece tentar de novo', async () => {
    const { loja, porta } = montar();
    porta.listarCasos.mockRejectedValueOnce(new ErroDoServidor(0, 'SEM_REDE', 'Sem conexão.'));
    await loja.getState().iniciar();
    loja.getState().voltarParaEscolha();
    expect(loja.getState()).toMatchObject({ casos: null, falha: 'Sem conexão.' });
  });

  it('voltar dos autos: página do mesmo caso, com o mesmo nível e sem os lidos', async () => {
    const { loja, lidos } = montar();
    await loja.getState().iniciar();
    await loja.getState().escolherCaso('01-teste');
    loja.getState().escolherNivel('MEDIO');
    await loja.getState().conversarComCliente();
    loja.getState().lerAutos();
    loja.getState().marcarLido('D1');
    loja.getState().voltarAoCaso();
    expect(loja.getState()).toMatchObject({
      tela: 'CASO',
      casoId: '01-teste',
      nivel: 'MEDIO',
      caso: null,
      lidos: [],
    });
    expect(lidos()).toEqual([]);
  });

  it('jogar de novo: esquece a partida e volta à página do caso', async () => {
    const { loja, salvo } = await jogando();
    loja.getState().voltarAoCaso();
    expect(loja.getState()).toMatchObject({ tela: 'CASO', casoId: '01-teste', sessaoId: null, eventos: [] });
    expect(salvo()).toBeNull();
  });

  it('documento lido conta uma vez, na ordem, e vale também depois de rever a conversa', async () => {
    const { loja, lidos } = montar();
    await loja.getState().iniciar();
    await loja.getState().conversarComCliente();
    for (const id of ['D2', 'D1', 'D2']) loja.getState().marcarLido(id);
    loja.getState().reverConversa();
    expect(loja.getState().lidos).toEqual(['D2', 'D1']);
    expect(lidos()).toEqual(['D2', 'D1']);
  });

  it('os lidos entram no plenário, sobrevivem ao F5 e somem na partida seguinte', async () => {
    const m = await jogando();
    m.loja.getState().marcarLido('D5');
    expect(m.loja.getState()).toMatchObject({ tela: 'PLENARIO', lidos: ['D5'] });

    const depois = montar('s1', () => 0, m.lidos());
    await depois.loja.getState().iniciar();
    expect(depois.loja.getState()).toMatchObject({ tela: 'PLENARIO', lidos: ['D5'] });

    depois.loja.getState().voltarParaEscolha();
    expect(depois.loja.getState().lidos).toEqual([]);
    expect(depois.lidos()).toEqual([]);
  });

  it('o grifo liga e desliga, sobrevive ao F5 e some na partida seguinte', async () => {
    const m = await jogando();
    for (const id of ['D5:0', 'D2:3', 'D5:0']) m.loja.getState().alternarGrifo(id);
    expect(m.loja.getState().grifos).toEqual(['D2:3']);

    const depois = montar('s1', () => 0, [], m.grifos());
    await depois.loja.getState().iniciar();
    expect(depois.loja.getState()).toMatchObject({ tela: 'PLENARIO', grifos: ['D2:3'] });

    depois.loja.getState().voltarParaEscolha();
    expect(depois.loja.getState().grifos).toEqual([]);
    expect(depois.grifos()).toEqual([]);
  });

  it('abrir o caso de novo começa sem os grifos da vez anterior', async () => {
    const { loja, grifos } = montar();
    await loja.getState().iniciar();
    await loja.getState().conversarComCliente();
    loja.getState().alternarGrifo('D2:3');
    await loja.getState().conversarComCliente();
    expect(loja.getState().grifos).toEqual([]);
    expect(grifos()).toEqual([]);
  });
});

describe('abertura da sessão', () => {
  const fala = (seq: number, texto: string): EventoPublico => ({
    seq,
    em: T,
    tipo: 'SEGMENTO_FALADO',
    autor: 'JUIZ',
    texto,
    emocao: 'neutro',
    destacar: false,
  });
  const ata: EventoPublico[] = [
    { seq: 1, em: T, tipo: 'SESSAO_INICIADA', casoId: '01-teste', nivel: 'MEDIO' },
    { seq: 2, em: T, tipo: 'FASE_INICIADA', fase: 'ABERTURA', prazoEm: null },
    fala(3, 'Declaro aberta a sessão.'),
    fala(4, 'Com a palavra, a defesa.'),
    { seq: 5, em: T, tipo: 'FASE_INICIADA', fase: 'INQUIRICAO', prazoEm: null },
    { seq: 6, em: T, tipo: 'PALAVRA_CONCEDIDA', participante: 'DEFESA' },
  ];
  async function entrando() {
    const m = montar();
    await m.loja.getState().iniciar();
    await m.loja.getState().conversarComCliente();
    await m.loja.getState().entrarNoPlenario();
    return m;
  }

  it('entrar no plenário começa por ela, uma fala por vez, até o jogo começar', async () => {
    const { loja, chegar } = await entrando();
    expect(loja.getState()).toMatchObject({ tela: 'PLENARIO', abertura: 0 });
    // Ainda sem a ata: não há o que dizer, e ela não termina antes da hora.
    loja.getState().seguirAbertura();
    expect(loja.getState().abertura).toBe(0);

    chegar(...ata);
    for (const esperado of [1, 2, null, null]) {
      loja.getState().seguirAbertura();
      expect(loja.getState().abertura).toBe(esperado);
    }
  });

  it('dá para pular a qualquer momento', async () => {
    const { loja, chegar } = await entrando();
    chegar(...ata);
    loja.getState().pularAbertura();
    expect(loja.getState()).toMatchObject({ tela: 'PLENARIO', abertura: null });
  });

  it('o F5 volta direto ao jogo, sem repetir a abertura', async () => {
    const { loja, chegar } = montar('s1');
    await loja.getState().iniciar();
    chegar(...ata);
    expect(loja.getState()).toMatchObject({ tela: 'PLENARIO', abertura: null });
  });
});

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

describe('envio automático perto do prazo', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const MIN = 60_000;
  const defesa: EventoPublico[] = [
    { seq: 1, em: T, tipo: 'SESSAO_INICIADA', casoId: '01-teste', nivel: 'MEDIO' },
    { seq: 20, em: T, tipo: 'FASE_INICIADA', fase: 'DEFESA', prazoEm: T + 5 * MIN },
    { seq: 21, em: T, tipo: 'PALAVRA_CONCEDIDA', participante: 'DEFESA' },
  ];
  const explicando: EventoPublico[] = [
    { seq: 1, em: T, tipo: 'SESSAO_INICIADA', casoId: '01-teste', nivel: 'MEDIO' },
    { seq: 2, em: T, tipo: 'FASE_INICIADA', fase: 'ACUSACAO', prazoEm: T + 5 * MIN },
    { seq: 3, em: T, tipo: 'PALAVRA_CONCEDIDA', participante: 'ACUSACAO' },
    {
      seq: 5,
      em: T,
      tipo: 'INTERVENCAO_PEDIDA',
      intervencao: 'PELA_ORDEM',
      linhaContestadaSeq: 4,
      prazoFundamentacaoEm: T + 45_000,
    },
    { seq: 6, em: T, tipo: 'FALA_PAUSADA', participante: 'ACUSACAO' },
  ];
  const falou = (seq: number, texto: string): EventoPublico => ({ seq, em: T, tipo: 'FALA_DO_ALUNO', texto });
  const votacao: EventoPublico = { seq: 30, em: T, tipo: 'FASE_INICIADA', fase: 'QUESITOS', prazoEm: null };
  const tarde = new ErroDoServidor(409, 'PRAZO_ESGOTADO', 'O tempo da defesa acabou.');

  async function comPrazo(eventos: EventoPublico[], velocidade = 1) {
    const m = montar(null, () => Date.now());
    await m.loja.getState().iniciar();
    await m.loja.getState().entrarNoPlenario();
    m.ouvinte().aoHora({ agora: T, velocidade });
    m.chegar(...eventos);
    const enviados = () => m.porta.enviar.mock.calls.map(([, cmd]) => cmd);
    const estado = () => m.loja.getState();
    return { ...m, enviados, estado };
  }

  it('defesa: envia o texto do campo 1,5 s antes do prazo, uma única vez', async () => {
    const { enviados, estado, chegar, ouvinte } = await comPrazo(defesa);
    estado().escrever('  Na dúvida, absolvam. ');
    await vi.advanceTimersByTimeAsync(5 * MIN - ANTECEDENCIA_DO_ENVIO_MS - 1);
    expect(enviados()).toEqual([]);
    expect(estado().noLimite).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(enviados()).toEqual([expect.objectContaining({ tipo: 'FALAR', texto: 'Na dúvida, absolvam.' })]);
    chegar(falou(22, 'Na dúvida, absolvam.'));
    // A hora do servidor chega de novo e refaz a conta do prazo: não pode disparar outra vez.
    ouvinte().aoHora({ agora: T + 5 * MIN - 1_400, velocidade: 1 });
    await vi.advanceTimersByTimeAsync(MIN);
    chegar(votacao);
    expect(enviados()).toHaveLength(1);
    expect(estado()).toMatchObject({ rascunho: '', noLimite: false, naoEnviados: [] });
  });

  it('a antecedência é em tempo de parede: no jogo 4 vezes mais rápido, o envio sai 1,5 s antes do fim real', async () => {
    const { enviados, estado } = await comPrazo(defesa, 4);
    estado().escrever('Absolvam.');
    await vi.advanceTimersByTimeAsync((5 * MIN) / 4 - ANTECEDENCIA_DO_ENVIO_MS - 1);
    expect(enviados()).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(enviados()).toHaveLength(1);
  });

  it('explicação: envia para o pedido certo antes de o prazo dela vencer', async () => {
    const { enviados, estado } = await comPrazo(explicando);
    estado().escrever('Ela não viu o rosto.');
    await vi.advanceTimersByTimeAsync(45_000 - ANTECEDENCIA_DO_ENVIO_MS);
    expect(enviados()).toEqual([
      expect.objectContaining({
        tipo: 'FUNDAMENTAR_INTERVENCAO',
        intervencaoSeq: 5,
        transcricao: 'Ela não viu o rosto.',
      }),
    ]);
  });

  it('citar soma ao que já está escrito e pede o foco para o campo', async () => {
    const { estado } = await comPrazo(explicando);
    estado().escrever('Ela não viu o rosto.');
    const antes = estado().focosPedidos;
    estado().citar('Nos autos: “C.”');
    expect(estado().rascunho).toBe('Ela não viu o rosto. Nos autos: “C.” ');
    expect(estado().focosPedidos).toBe(antes + 1);
  });

  it('citar no limite do prazo não muda o texto que já está a caminho', async () => {
    const { porta, estado } = await comPrazo(defesa);
    porta.enviar.mockImplementationOnce(() => new Promise<void>(() => {}));
    estado().escrever('Absolvam.');
    await vi.advanceTimersByTimeAsync(5 * MIN - ANTECEDENCIA_DO_ENVIO_MS);
    estado().citar('Nos autos: “C.”');
    expect(estado().rascunho).toBe('Absolvam.');
  });

  it('citar sem campo aberto não deixa texto para o campo seguinte', async () => {
    const { estado } = await comPrazo(explicando.slice(0, 3));
    estado().citar('Nos autos: “C.”');
    expect(estado().rascunho).toBe('');
  });

  it.each([
    ['vazio', ''],
    ['só com espaços', '  \n '],
  ])('campo %s não envia nada, nem vira aviso', async (_, texto) => {
    const { enviados, estado, chegar } = await comPrazo(defesa);
    estado().escrever(texto);
    await vi.advanceTimersByTimeAsync(5 * MIN);
    chegar(votacao);
    expect(enviados()).toEqual([]);
    expect(estado().naoEnviados).toEqual([]);
  });

  it('envio manual ainda a caminho no limite: aceito, não é repetido', async () => {
    const { porta, enviados, estado, chegar } = await comPrazo(defesa);
    let aceitar = () => {};
    porta.enviar.mockImplementationOnce(() => new Promise<void>((r) => (aceitar = r)));
    await vi.advanceTimersByTimeAsync(5 * MIN - ANTECEDENCIA_DO_ENVIO_MS - 100);
    estado().escrever('Absolvam.');
    const manual = estado().enviarRascunho();
    await vi.advanceTimersByTimeAsync(300);
    expect(estado().noLimite).toBe(true);
    chegar(falou(22, 'Absolvam.'));
    aceitar();
    expect(await manual).toBe(true);
    await vi.advanceTimersByTimeAsync(MIN);
    expect(enviados()).toHaveLength(1);
  });

  it('clicar em enviar com o automático a caminho não duplica', async () => {
    const { porta, enviados, estado } = await comPrazo(defesa);
    porta.enviar.mockImplementationOnce(() => new Promise<void>(() => {}));
    estado().escrever('Absolvam.');
    await vi.advanceTimersByTimeAsync(5 * MIN - ANTECEDENCIA_DO_ENVIO_MS);
    expect(await estado().enviarRascunho()).toBe(false);
    expect(enviados()).toHaveLength(1);
  });

  it('envio manual recusado pouco antes do limite: o automático tenta uma vez', async () => {
    const { porta, enviados, estado } = await comPrazo(defesa);
    porta.enviar.mockRejectedValue(new ErroDoServidor(0, 'SEM_CONEXAO', 'Sem conexão.'));
    estado().escrever('Absolvam.');
    await vi.advanceTimersByTimeAsync(5 * MIN - ANTECEDENCIA_DO_ENVIO_MS - 100);
    expect(await estado().enviarRascunho()).toBe(false);
    await vi.advanceTimersByTimeAsync(MIN);
    expect(enviados()).toHaveLength(2);
    expect(estado()).toMatchObject({ rascunho: 'Absolvam.', recusa: 'Sem conexão.' });
  });

  it.each(['antes', 'depois'])(
    'automático recusado %s de o campo fechar: o texto aparece para o aluno',
    async (quando) => {
      const { porta, estado, chegar } = await comPrazo(defesa);
      let recusar = () => {};
      porta.enviar.mockImplementationOnce(
        () => new Promise<void>((_, falhou) => (recusar = () => falhou(tarde))),
      );
      estado().escrever('Na dúvida, absolvam.');
      await vi.advanceTimersByTimeAsync(5 * MIN - ANTECEDENCIA_DO_ENVIO_MS);
      if (quando === 'depois') chegar(votacao);
      recusar();
      await vi.advanceTimersByTimeAsync(0);
      if (quando === 'antes') chegar(votacao);
      expect(estado()).toMatchObject({
        rascunho: '',
        naoEnviados: [{ tipo: 'DEFESA', texto: 'Na dúvida, absolvam.' }],
      });
      estado().dispensarNaoEnviado('DEFESA');
      expect(estado().naoEnviados).toEqual([]);
    },
  );

  it('explicação aceita com a decisão chegando antes da resposta HTTP: nada vira aviso', async () => {
    const { porta, estado, chegar } = await comPrazo(explicando);
    let aceitar = () => {};
    porta.enviar.mockImplementationOnce(() => new Promise<void>((r) => (aceitar = r)));
    estado().escrever('Ela não viu o rosto.');
    const manual = estado().enviarRascunho();
    chegar(
      {
        seq: 7,
        em: T,
        tipo: 'INTERVENCAO_FUNDAMENTADA',
        intervencaoSeq: 5,
        transcricao: 'Ela não viu o rosto.',
      },
      {
        seq: 8,
        em: T,
        tipo: 'INTERVENCAO_DECIDIDA',
        intervencaoSeq: 5,
        decisao: 'DEFERIDA',
        fala: 'Defiro.',
      },
      { seq: 9, em: T, tipo: 'FALA_RETOMADA', participante: 'ACUSACAO', prazoEm: T + 6 * MIN },
    );
    aceitar();
    expect(await manual).toBe(true);
    expect(estado()).toMatchObject({ rascunho: '', aCaminho: null, naoEnviados: [] });
  });

  it('o que foi digitado durante um envio fica no campo e vai no envio automático', async () => {
    const { enviados, estado, chegar } = await comPrazo(defesa);
    estado().escrever('Primeiro trecho.');
    const manual = estado().enviarRascunho();
    estado().escrever('Primeiro trecho. Segundo');
    chegar(falou(22, 'Primeiro trecho.'));
    await manual;
    expect(estado().rascunho).toBe('Segundo');
    await vi.advanceTimersByTimeAsync(5 * MIN);
    expect(enviados()).toMatchObject([{ texto: 'Primeiro trecho.' }, { texto: 'Segundo' }]);
  });

  it('no limite o campo não aceita mais texto: nada entra depois do envio automático', async () => {
    const { estado } = await comPrazo(defesa);
    await vi.advanceTimersByTimeAsync(5 * MIN - ANTECEDENCIA_DO_ENVIO_MS);
    estado().escrever('Tarde demais');
    expect(estado().rascunho).toBe('');
  });

  it('sair da partida cancela o envio automático', async () => {
    const { enviados, estado } = await comPrazo(defesa);
    estado().escrever('Absolvam.');
    await estado().sairDaPartida();
    await vi.advanceTimersByTimeAsync(5 * MIN);
    expect(enviados()).toEqual([]);
  });
});
