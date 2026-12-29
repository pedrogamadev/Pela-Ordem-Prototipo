import type { ChamadaDoPainel, PartidaNoPainel, RetratoDoPainel } from '@pela-ordem/contracts/painel';
import { estadoInicial, reconstruir } from '@pela-ordem/engine';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Gabarito } from './AtaTecnica.tsx';
import { Chamada, Problemas } from './Chamadas.tsx';
import { Custo, UltimosDias } from './Custo.tsx';
import { Conteudo } from './DetalheDaChamada.tsx';
import { Papeis } from './Papeis.tsx';
import { SeletorDeIa } from './pecas.tsx';
import { situacaoDaPartida, Topo } from './Topo.tsx';

const chamada: ChamadaDoPainel = {
  id: 'llm-1',
  papel: 'testemunha',
  modelo: 'anthropic:claude-haiku-5-5',
  promptVersao: 'testemunha.v1',
  situacao: 'OK',
  tentativa: 1,
  reserva: false,
  criadoEm: 0,
  latenciaMs: 1_234,
  tokens: { entrada: 1500, saida: 40, cacheLeitura: 0, cacheEscrita: 0 },
  usoParcial: false,
  custoUsd: 0.05,
  desvios: [],
};
const partida: PartidaNoPainel = {
  id: 's1',
  casoId: '01-bar-da-esquina',
  titulo: 'O bar da esquina',
  nivel: 'MEDIO',
  jogoConectado: true,
  situacao: null,
  pontosPossiveis: 20,
  maxChamadas: 60,
  ata: [],
  gabarito: [
    {
      id: 'A1',
      marcador: 'T1',
      tipo: 'DISTORCAO',
      falaRoteirizada: 'A testemunha viu o réu.',
      instrumentoCorreto: 'PELA_ORDEM',
      reacaoEsperada: 'Ela viu um homem de camisa escura.',
    },
  ],
  jurados: [{ id: 'J1', nome: 'Marta' }],
  chamadas: [chamada],
  emAndamento: [],
  problemas: [],
};
const dia = (n: number, jogoUsd = 0, evalsUsd = 0) => ({
  dia: `2026-12-${n}`,
  jogoUsd,
  evalsUsd,
  chamadas: 0,
});
const retrato: RetratoDoPainel = {
  em: 0,
  hora: { agora: 0, velocidade: 1 },
  ia: {
    resumo: 'mista',
    impedimentos: [],
    papeis: [
      { papel: 'testemunha', modo: 'real', modelo: 'anthropic:claude-haiku-5-5', falhas: [] },
      { papel: 'juiz', modo: 'fake', modelo: 'fake:juiz', falhas: [{ tipo: 'limite', fixa: true }] },
    ],
  },
  custo: { limiteDoDiaUsd: 5, dias: [dia(28), dia(29, 0.4, 1)] },
  preparando: null,
  partida,
};
const ver = (no: Parameters<typeof renderToStaticMarkup>[0]) =>
  renderToStaticMarkup(no).replaceAll('<!-- -->', '');
const executar = async () => {};

describe('custo', () => {
  it('mostra a partida contra a meta e o dia contra o orçamento, com jogo e evals somados', () => {
    const html = ver(<Custo retrato={retrato} />);
    expect(html).toContain('US$ 0,0500');
    expect(html).toContain('25% da meta de US$ 0,20');
    expect(html).toContain('US$ 1,40 de US$ 5,00');
    expect(html).toContain('1 de 60');
    expect(html).not.toContain('Gemini');
  });

  it('só IA gravada: diz que não custou nada', () => {
    const gravada = { ...chamada, modelo: 'fake:testemunha', custoUsd: 0 };
    const html = ver(<Custo retrato={{ ...retrato, partida: { ...partida, chamadas: [gravada] } }} />);
    expect(html).toContain('só IA gravada, sem custo');
  });

  it('com Gemini, avisa que o valor é o da camada paga', () => {
    const html = ver(
      <Custo
        retrato={{
          ...retrato,
          partida: { ...partida, chamadas: [{ ...chamada, modelo: 'google:gemini-3.5-flash-lite' }] },
        }}
      />,
    );
    expect(html).toContain('camada paga');
  });

  it('cada dia tem o valor escrito; sem gasto nenhum, uma frase no lugar do gráfico', () => {
    expect(ver(<UltimosDias dias={[dia(28, 0.5), dia(29, 0.4, 1)]} />)).toMatch(/29\/12.*US\$ 1,40.*28\/12/);
    expect(ver(<UltimosDias dias={[dia(28), dia(29)]} />)).toContain('Nenhum gasto');
  });
});

describe('troca da IA', () => {
  const seletor = (extra: Partial<Parameters<typeof SeletorDeIa>[0]>) =>
    ver(<SeletorDeIa rotulo="IA" modo="fake" impedido={null} aoTrocar={() => {}} {...extra} />);
  it('marca o modo em uso, e nenhum quando está misturado', () => {
    expect(seletor({}).match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(seletor({ modo: 'mista' })).not.toContain('aria-pressed="true"');
  });

  it('sem chave, a real fica travada e diz por quê', () => {
    expect(seletor({ impedido: 'precisa de GEMINI_API_KEY' })).toMatch(
      /disabled="" title="precisa de GEMINI_API_KEY"[^>]*>Real/,
    );
  });

  it('por papel: o modelo só na real, e a falha armada com o jeito de desligar', () => {
    const html = ver(<Papeis retrato={retrato} executar={executar} />);
    expect(html).toContain('anthropic:claude-haiku-5-5');
    expect(html).not.toContain('fake:juiz');
    expect(html).toContain('falhando sempre: Limite de pedidos (429)');
    expect(html).toContain('Desligar');
    // Só a gravada sabe falhar de propósito: a testemunha, na real, não oferece.
    expect(html).toContain('<option value="juiz"');
    expect(html).not.toContain('<option value="testemunha"');
  });
});

describe('chamadas e problemas', () => {
  it('a que falhou mostra o erro, a tentativa e o que foi descartado', () => {
    const html = ver(
      <Chamada
        chamada={{
          ...chamada,
          situacao: 'FALHOU',
          tentativa: 2,
          reserva: true,
          erro: 'limite de requisições (429)',
          linhas: { validas: 4, invalidas: 1 },
          desvios: ['marcador fora do lugar'],
        }}
        aoAbrir={() => {}}
      />,
    );
    for (const t of ['falhou', '2ª tentativa', 'modelo reserva', '(429)', '1 descartada', 'marcador fora'])
      expect(html).toContain(t);
  });

  it('sem problemas, diz que não há', () => {
    expect(ver(<Problemas problemas={[]} />)).toContain('Nenhum aviso');
    expect(ver(<Problemas problemas={[{ em: 0, tipo: 'RECUSA', texto: 'SEM_PALAVRA: x' }]} />)).toContain(
      'SEM_PALAVRA: x',
    );
  });

  it('o detalhe traz o pedido inteiro e a resposta; sem resposta, diz isso', () => {
    const conteudo = {
      sistemaEstavel: 'as regras do papel',
      mensagens: [{ papel: 'usuario' as const, texto: 'E a hora?' }],
      maxTokens: 400,
      timeoutMs: 15_000,
      cache: true,
      resposta: '{"fala":"Onze."}',
    };
    const html = ver(<Conteudo conteudo={conteudo} />);
    for (const t of ['as regras do papel', 'E a hora?', 'Onze.']) expect(html).toContain(t);
    expect(ver(<Conteudo conteudo={{ ...conteudo, resposta: null }} />)).toContain('Nenhum texto chegou');
  });
});

describe('gabarito e topo', () => {
  const estado = reconstruir([], estadoInicial());
  it('mostra a frase plantada e a resposta esperada desde o começo', () => {
    const html = ver(<Gabarito partida={partida} estado={estado} />);
    for (const t of ['T1', 'não dita', 'A testemunha viu o réu.', 'Pela ordem', '0 de 20 pontos'])
      expect(html).toContain(t);
  });

  it('diz se o jogo está aberto, fechado ou se a partida acabou', () => {
    expect(situacaoDaPartida(partida).texto).toBe('jogo conectado');
    expect(situacaoDaPartida({ ...partida, jogoConectado: false }).texto).toBe('jogo fechado');
    expect(
      situacaoDaPartida({ ...partida, jogoConectado: false, situacao: { situacao: 'AVALIACAO_PRONTA' } })
        .texto,
    ).toBe('terminou');
  });

  it('sem partida em andamento, não dá para pular fase; a recusa do servidor aparece', () => {
    const html = ver(
      <Topo
        retrato={{ ...retrato, recebidoEm: 0 }}
        estado={estado}
        conexao="AO_VIVO"
        erro="A testemunha ainda está respondendo."
        executar={executar}
        endereco="127.0.0.1:5173"
      />,
    );
    expect(html).toMatch(/disabled=""[^>]*>Pular fase/);
    expect(html).toContain('A testemunha ainda está respondendo.');
  });

  it('sem servidor: diz de qual endereço é, e nenhum botão parece mandar no jogo', () => {
    const topo = (conexao: 'AO_VIVO' | 'CAIU') =>
      ver(
        <Topo
          retrato={{ ...retrato, recebidoEm: 0 }}
          estado={estado}
          conexao={conexao}
          erro={null}
          executar={executar}
          endereco="127.0.0.1:5199"
        />,
      );
    expect(topo('CAIU')).toContain('perdeu o servidor de 127.0.0.1:5199');
    expect(topo('CAIU')).toContain('<fieldset disabled=""');
    expect(topo('AO_VIVO')).not.toContain('perdeu o servidor');
    expect(topo('AO_VIVO')).not.toContain('<fieldset disabled=""');
  });
});
