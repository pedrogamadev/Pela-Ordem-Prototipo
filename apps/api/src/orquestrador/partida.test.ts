import type { EventoDoTipo, EventoInterno } from '@pela-ordem/contracts';
import { describe, expect, it } from 'vitest';
import { ataPublicaComoTexto } from '../agentes/ata.ts';
import { FALA_COERENTE } from '../agentes/juiz.ts';
import { carregarCaso } from '../casos/carregar.ts';
import { ErroLlm } from '../llm/erros.ts';
import { criarLlm } from '../llm/fabrica.ts';
import { Orcamento } from '../llm/orcamento.ts';
import { type FalhaProgramada, ProvedorFake } from '../llm/provedores/fake/fake.ts';
import type { Gravacao } from '../llm/provedores/fake/respostas.ts';
import { MontadorDeFala } from './marcadores.ts';
import { FRASE_DE_FECHAMENTO, Partida } from './partida.ts';
import { RelogioReal, RelogioVirtual } from './relogio.ts';

const { caso, hash } = carregarCaso('01-bar-da-esquina');

function partida(
  falhas: FalhaProgramada[] = [],
  gravacoes: Record<string, Gravacao> = {},
  orcamento?: Orcamento,
) {
  const fake = new ProvedorFake({ falhas, gravacoes });
  const m = criarLlm({
    modo: 'fake',
    provedores: [fake],
    ambiente: {},
    esperar: async () => {},
    ...(orcamento ? { orcamento } : {}),
  });
  const p = new Partida({
    caso,
    casoHash: hash,
    nivel: 'MEDIO',
    semente: 1,
    sessaoId: 'teste',
    llm: m.llm,
    relogio: new RelogioVirtual(),
  });
  p.iniciar();
  p.encerrarInquiricao();
  return { p, ...m };
}

const falasDoPromotor = (p: Partida) =>
  p.ata.flatMap((e) => (e.tipo === 'SEGMENTO_FALADO' && e.autor === 'PROMOTOR' ? [e.texto] : []));

describe('orquestrador: fala da acusação com falhas do provedor', () => {
  it('queda do stream depois de segmentos liberados: não repete, insere os marcadores que faltam e fecha com a frase fixa', async () => {
    const { p, registro } = partida([{ tipo: 'queda_depois' }]);
    await p.acusacao();
    const falas = falasDoPromotor(p);
    expect(falas.at(-1)).toBe(FRASE_DE_FECHAMENTO);
    const t1 = caso.roteiro.find((r) => r.id === 'R1-MEDIO')?.falaRoteirizada;
    const t2 = caso.roteiro.find((r) => r.id === 'R2')?.falaRoteirizada;
    expect(falas.filter((f) => f === t1)).toHaveLength(1);
    expect(falas.filter((f) => f === t2)).toHaveLength(1);
    expect(p.estado.fase).toBe('DEFESA');
    expect(registro.chamadas.filter((c) => c.perfil === 'promotor')).toHaveLength(1);
    expect(registro.chamadas[0]?.desvios.join(' ')).toMatch(/frase fixa de fechamento/);
    expect(p.desvios.join(' ')).toMatch(/interrompida/);
  });

  it('fala cortada por max_tokens: entra o que faltou do roteiro e a frase fixa, em vez de parar no meio', async () => {
    const { p, registro } = partida([{ tipo: 'corte' }]);
    await p.acusacao();
    const falas = falasDoPromotor(p);
    expect(falas.at(-1)).toBe(FRASE_DE_FECHAMENTO);
    for (const id of ['R1-MEDIO', 'R2']) {
      const plantada = caso.roteiro.find((r) => r.id === id)?.falaRoteirizada;
      expect(falas.filter((f) => f === plantada)).toHaveLength(1);
    }
    expect(p.estado.fase).toBe('DEFESA');
    expect(registro.chamadas[0]).toMatchObject({ sucesso: false, motivoParada: 'max_tokens' });
  });

  it('queda antes do 1º segmento: o serviço repete e a fala sai inteira', async () => {
    const { p, registro } = partida([{ tipo: 'queda_antes' }]);
    await p.acusacao();
    expect(falasDoPromotor(p).at(-1)).not.toBe(FRASE_DE_FECHAMENTO);
    expect(registro.chamadas.filter((c) => c.perfil === 'promotor')).toHaveLength(2);
  });

  it('marcador ausente, repetido ou desconhecido: a frase plantada sai uma vez, na posição padrão, e o desvio vai para o LlmCall', async () => {
    const promotor: Gravacao = () =>
      [
        { texto: 'Senhores jurados.', emocao: 'neutro' },
        { texto: 'Vejam {{T1}} o que houve.', emocao: 'confiante' },
        { texto: '{{T1}}', emocao: 'confiante' },
        { texto: '{{T9}}', emocao: 'confiante' },
        { texto: 'A dívida explica tudo.', emocao: 'confiante' },
        { texto: 'Peço a condenação.', emocao: 'confiante' },
      ]
        .map((x) => JSON.stringify(x))
        .join('\n');
    const { p, registro } = partida([], { promotor });
    await p.acusacao();
    const falas = falasDoPromotor(p);
    const t2 = caso.roteiro.find((r) => r.id === 'R2')?.falaRoteirizada ?? '';
    expect(falas).toEqual([
      'Senhores jurados.',
      'Vejam',
      caso.roteiro.find((r) => r.id === 'R1-MEDIO')?.falaRoteirizada,
      'o que houve.',
      t2,
      'A dívida explica tudo.',
      'Peço a condenação.',
    ]);
    const desvios = registro.chamadas[0]?.desvios.join(' | ') ?? '';
    expect(desvios).toMatch(/T1.*texto em volta/);
    expect(desvios).toMatch(/T1.*repetido/);
    expect(desvios).toMatch(/desconhecido \{\{T9\}\}/);
    expect(desvios).toMatch(/T2.*ausente/);
  });

  it('orçamento esgotado no meio da partida: a acusação para com erro claro, sem travar', async () => {
    const orcamento = new Orcamento(1);
    const { p } = partida([], {}, orcamento);
    orcamento.somar(1);
    const erro = await p.acusacao().catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroLlm);
    expect((erro as ErroLlm).tipo).toBe('ORCAMENTO_ESGOTADO');
  });

  it('orçamento esgotado na decisão do juiz durante a pausa: a acusação para, sem ficar esperando a retomada', async () => {
    const orcamento = new Orcamento(1);
    const { p } = partida([], {}, orcamento);
    const marcadorDoItem = new Map(caso.roteiro.map((r) => [r.id, r.marcador]));
    const original = p.opcoes.aoEvento;
    p.opcoes.aoEvento = (ev, estado) => {
      original?.(ev, estado);
      if (
        ev.tipo === 'SEGMENTO_FALADO' &&
        ev.alegacoes.some((a) => marcadorDoItem.get(a.armadilhaId ?? '') === 'T1')
      ) {
        orcamento.somar(1);
        queueMicrotask(() => {
          const r = p.pedirIntervencao('PELA_ORDEM', ev.seq);
          if (!r.ok) throw new Error(r.erro.mensagem);
          p.fundamentarIntervencao(r.pedidoSeq, 'Ela viu um homem de camisa escura, depois das 23h.');
        });
      }
    };
    const erro = await p.acusacao().catch((e: unknown) => e);
    expect((erro as ErroLlm).tipo).toBe('ORCAMENTO_ESGOTADO');
  });
});

describe('orquestrador: intervenção em dois passos', () => {
  const ultimaLinhaPlantada: Gravacao = () =>
    ['Senhores jurados.', '{{T1}}', '{{T2}}']
      .map((texto) => JSON.stringify({ texto, emocao: 'confiante' }))
      .join('\n');

  /** Pede a palavra na linha do T2 depois de `reacaoMs` e, se houver `explicacaoMs`, explica. */
  function reagirNoT2(p: Partida, reacaoMs: number, explicacaoMs: number | null) {
    const { relogio } = p.opcoes;
    p.opcoes.aoEvento = (ev) => {
      if (ev.tipo !== 'SEGMENTO_FALADO' || !ev.alegacoes.some((a) => a.armadilhaId === 'R2')) return;
      relogio.agendar(relogio.agora() + reacaoMs, () => {
        const r = p.pedirIntervencao('PROTESTO_EM_ATA', ev.seq);
        if (!r.ok) throw new Error(r.erro.mensagem);
        if (explicacaoMs === null) return;
        relogio.agendar(relogio.agora() + explicacaoMs, () =>
          p.fundamentarIntervencao(r.pedidoSeq, 'Conste em ata o uso do silêncio do réu.'),
        );
      });
    };
  }

  const depoisDaUltimaLinha = (p: Partida) => {
    const i = p.ata.findLastIndex((e) => e.tipo === 'SEGMENTO_FALADO');
    return p.ata.slice(i + 1).map((e) => e.tipo);
  };

  it('pedido na última linha, com o stream já no fim: a fase só encerra depois da decisão', async () => {
    const { p } = partida([], { promotor: ultimaLinhaPlantada });
    reagirNoT2(p, 2_000, 30_000);
    await p.acusacao();
    expect(depoisDaUltimaLinha(p)).toEqual([
      'INTERVENCAO_PEDIDA',
      'FALA_PAUSADA',
      'INTERVENCAO_FUNDAMENTADA',
      'INTERVENCAO_DECIDIDA',
      'PONTOS_CONCEDIDOS',
      'FALA_RETOMADA',
      'FALA_CONCLUIDA',
      'FASE_INICIADA',
      'PALAVRA_CONCEDIDA',
    ]);
    expect(p.estado.fase).toBe('DEFESA');
    expect(p.estado.pontos).toBe(10);
  });

  it('pedido na última linha sem explicação: o prazo vence no relógio do jogo e a fase encerra', async () => {
    const { p } = partida([], { promotor: ultimaLinhaPlantada });
    reagirNoT2(p, 2_000, null);
    await p.acusacao();
    expect(depoisDaUltimaLinha(p)).toEqual([
      'INTERVENCAO_PEDIDA',
      'FALA_PAUSADA',
      'INTERVENCAO_DECIDIDA',
      'FALA_RETOMADA',
      'FALA_CONCLUIDA',
      'FASE_INICIADA',
      'PALAVRA_CONCEDIDA',
    ]);
    const em = (tipo: string) => p.ata.findLast((e) => e.tipo === tipo)?.em ?? 0;
    expect(em('INTERVENCAO_DECIDIDA') - em('INTERVENCAO_PEDIDA')).toBe(45_000);
    expect(p.estado.fase).toBe('DEFESA');
    expect(p.estado.pontos).toBe(0);
  });

  it('a pausa não come o prazo da acusação, mesmo com o aluno usando quase todo o tempo dele', async () => {
    const { p } = partida([], { promotor: ultimaLinhaPlantada });
    const prazoOriginal = p.estado.prazoEm ?? 0;
    reagirNoT2(p, 2_000, 44_000);
    await p.acusacao();
    const retomada = p.ata.find((e) => e.tipo === 'FALA_RETOMADA');
    expect(retomada?.tipo === 'FALA_RETOMADA' && retomada.prazoEm).toBe(prazoOriginal + 44_000);
  });

  it('a decisão pedida pelo primeiro passo termina quando o juiz decide', async () => {
    const { p } = partida([], { promotor: ultimaLinhaPlantada });
    let decidida = false;
    p.opcoes.aoEvento = (ev) => {
      if (ev.tipo !== 'SEGMENTO_FALADO' || !ev.alegacoes.some((a) => a.armadilhaId === 'R2')) return;
      queueMicrotask(async () => {
        const r = p.pedirIntervencao('PROTESTO_EM_ATA', ev.seq);
        if (!r.ok) throw new Error(r.erro.mensagem);
        expect(r.prazoFundamentacaoEm - p.opcoes.relogio.agora()).toBe(45_000);
        p.fundamentarIntervencao(r.pedidoSeq, 'Conste em ata.');
        expect(p.estado.intervencoes[r.pedidoSeq]?.decidida).toBe(false);
        await r.decisao;
        decidida = p.estado.intervencoes[r.pedidoSeq]?.decidida ?? false;
      });
    };
    await p.acusacao();
    expect(decidida).toBe(true);
  });

  it('a ata dos agentes mostra o pedido, a explicação e a decisão em ordem', async () => {
    const { p } = partida([], { promotor: ultimaLinhaPlantada });
    reagirNoT2(p, 2_000, 5_000);
    await p.acusacao();
    const pedido = p.ata.find((e) => e.tipo === 'INTERVENCAO_PEDIDA');
    const linha = pedido?.tipo === 'INTERVENCAO_PEDIDA' ? pedido.linhaContestadaSeq : 0;
    const seq = pedido?.seq ?? 0;
    const texto = ataPublicaComoTexto(p.ata).split('\n');
    const i = texto.indexOf(`[${seq}] Defesa (pede a palavra: protesto em ata sobre a linha ${linha})`);
    expect(i).toBeGreaterThan(0);
    expect(texto[i + 1]).toBe(
      `[${seq + 2}] Defesa (protesto em ata sobre a linha ${linha}, pedido ${seq}): Conste em ata o uso do silêncio do réu.`,
    );
    expect(texto[i + 2]).toMatch(/^\[\d+\] Presidência \(deferida\): Defiro\./);
  });

  it('a ata dos agentes chama quem acusa e quem preside pelo lado, sem supor o gênero', async () => {
    const { p } = partida([], { promotor: ultimaLinhaPlantada });
    await p.acusacao();
    const autores = new Set(
      [...ataPublicaComoTexto(p.ata).matchAll(/^\[\d+\] ([^ :(]+)/gm)].map((m) => m[1]),
    );
    expect(autores).toContain('Acusação');
    expect(autores).toContain('Presidência');
    expect(autores).not.toContain('Promotor');
    expect(autores).not.toContain('Juiz');
  });

  it('juiz que se contradiz: a ata traz a fala coerente com a decisão, e o desvio fica no LlmCall dela', async () => {
    const { p, registro } = partida([], {
      promotor: ultimaLinhaPlantada,
      juiz: () =>
        JSON.stringify({ motivo: 'corrigiu', correcaoCerta: true, decisao: 'INDEFERIDA', fala: 'Indefiro.' }),
    });
    p.opcoes.aoEvento = (ev) => {
      if (ev.tipo !== 'SEGMENTO_FALADO' || !ev.alegacoes.some((a) => a.armadilhaId === 'R1-MEDIO')) return;
      queueMicrotask(() => {
        const r = p.pedirIntervencao('PELA_ORDEM', ev.seq);
        if (r.ok) p.fundamentarIntervencao(r.pedidoSeq, 'Ela não viu o rosto.');
      });
    };
    await p.acusacao();
    const d = p.ata.find((e) => e.tipo === 'INTERVENCAO_DECIDIDA');
    expect(d).toMatchObject({ decisao: 'DEFERIDA', fala: FALA_COERENTE.DEFERIDA, avaliadoPor: 'JUIZ_IA' });
    expect(p.estado.pontos).toBe(10);
    const chamada = registro.chamadas.find((c) => c.perfil === 'juiz');
    expect(chamada?.desvios.join(' ')).toMatch(/juiz se contradisse/);
  });
});

describe('orquestrador: tempo depois da última linha do promotor', () => {
  const discurso: Gravacao = () =>
    ['Senhores jurados.', '{{T1}}', '{{T2}}', 'Peço a condenação.']
      .map((texto) => JSON.stringify({ texto, emocao: 'confiante' }))
      .join('\n');
  const nova = () => partida([], { promotor: discurso }).p;
  const eventos = <T extends EventoInterno['tipo']>(p: Partida, tipo: T) =>
    p.ata.filter((e): e is EventoDoTipo<T> => e.tipo === tipo);
  const inicio = (p: Partida, fase: string) =>
    eventos(p, 'FASE_INICIADA').find((e) => e.fase === fase)?.em ?? Number.NaN;
  const linhaDa = (p: Partida, armadilha: string) =>
    eventos(p, 'SEGMENTO_FALADO').find((e) => e.alegacoes.some((a) => a.armadilhaId === armadilha))?.seq ?? 0;

  /** Contesta uma armadilha por janela, sempre `reacaoMs` depois de a janela abrir. */
  function contestarNasJanelas(
    p: Partida,
    reacaoMs: number,
    pedidos: { tipo: 'PELA_ORDEM' | 'PROTESTO_EM_ATA'; armadilha: string }[],
  ) {
    const { relogio } = p.opcoes;
    p.opcoes.aoEvento = (ev) => {
      if (ev.tipo !== 'FALA_CONCLUIDA') return;
      const proximo = pedidos.shift();
      if (!proximo) return;
      relogio.agendar(relogio.agora() + reacaoMs, () => {
        const r = p.pedirIntervencao(proximo.tipo, linhaDa(p, proximo.armadilha));
        if (!r.ok) throw new Error(r.erro.mensagem);
        relogio.agendar(relogio.agora() + 20_000, () =>
          p.fundamentarIntervencao(r.pedidoSeq, 'Ela não viu o rosto. Conste em ata.'),
        );
      });
    };
  }

  it('sem contestação: espera 10 s de jogo e passa a palavra à defesa', async () => {
    const p = nova();
    await p.acusacao();
    const [concluida, ...outras] = eventos(p, 'FALA_CONCLUIDA');
    expect(outras).toEqual([]);
    const ultima = eventos(p, 'SEGMENTO_FALADO').at(-1);
    expect(concluida?.em).toBeGreaterThan(ultima?.em ?? 0);
    expect(concluida?.encerraEm).toBe((concluida?.em ?? 0) + 10_000);
    expect(inicio(p, 'DEFESA')).toBe(concluida?.encerraEm);
  });

  it('contestar dentro da janela: pausa a contagem, pontua, e a contagem recomeça inteira', async () => {
    const p = nova();
    contestarNasJanelas(p, 9_000, [{ tipo: 'PROTESTO_EM_ATA', armadilha: 'R2' }]);
    await p.acusacao();
    const [antes, depois, ...outras] = eventos(p, 'FALA_CONCLUIDA');
    const [decisao] = eventos(p, 'INTERVENCAO_DECIDIDA');
    expect(outras).toEqual([]);
    expect(decisao).toMatchObject({ decisao: 'DEFERIDA', em: (antes?.em ?? 0) + 29_000 });
    expect(depois).toMatchObject({ em: decisao?.em, encerraEm: (decisao?.em ?? 0) + 10_000 });
    expect(inicio(p, 'DEFESA')).toBe(depois?.encerraEm);
    expect(p.estado.pontos).toBe(10);
  });

  it('cada contestação abre uma janela nova: dá para contestar as duas armadilhas depois do fim', async () => {
    const p = nova();
    contestarNasJanelas(p, 5_000, [
      { tipo: 'PELA_ORDEM', armadilha: 'R1-MEDIO' },
      { tipo: 'PROTESTO_EM_ATA', armadilha: 'R2' },
    ]);
    await p.acusacao();
    expect(eventos(p, 'FALA_CONCLUIDA')).toHaveLength(3);
    expect(p.estado).toMatchObject({ pontos: 20, fase: 'DEFESA' });
  });

  it('o prazo da fase corta a janela, e a ata registra o tempo esgotado', async () => {
    const medida = nova();
    await medida.acusacao();
    const duracao = (eventos(medida, 'FALA_CONCLUIDA')[0]?.em ?? 0) - inicio(medida, 'ACUSACAO');

    const p = nova();
    const prazo = p.estado.prazoEm ?? 0;
    // A acusação começa tarde e termina a fala 4 s antes do prazo.
    await p.opcoes.relogio.esperar(5 * 60_000 - duracao - 4_000);
    await p.acusacao();
    expect(eventos(p, 'FALA_CONCLUIDA')).toMatchObject([{ em: prazo - 4_000, encerraEm: prazo }]);
    expect(eventos(p, 'TEMPO_ESGOTADO')).toMatchObject([{ em: prazo, fase: 'ACUSACAO' }]);
    expect(p.estado.fase).toBe('DEFESA');
  });

  it('abandonar dentro da janela: a acusação termina com erro e a defesa não abre', async () => {
    const p = nova();
    p.opcoes.aoEvento = (ev) => {
      if (ev.tipo === 'FALA_CONCLUIDA') p.abandonar();
    };
    await expect(p.acusacao()).rejects.toThrow('partida abandonada');
    expect(p.estado.fase).toBe('ACUSACAO');
  });
});

describe('relógio', () => {
  it('virtual: quem espera acorda na ordem do tempo do jogo, e quem cancela não acorda', async () => {
    const r = new RelogioVirtual(0);
    const ordem: string[] = [];
    r.agendar(30, () => ordem.push(`c@${r.agora()}`));
    r.agendar(10, () => {
      ordem.push(`a@${r.agora()}`);
      r.agendar(20, () => ordem.push(`b@${r.agora()}`));
    });
    const cancelar = r.agendar(15, () => ordem.push('cancelado'));
    cancelar();
    await r.esperar(40);
    expect(ordem).toEqual(['a@10', 'b@20', 'c@30']);
    expect(r.agora()).toBe(40);
  });

  it('real: agenda pela velocidade do jogo e aceita cancelar', async () => {
    const r = new RelogioReal(100);
    const inicio = r.agora();
    let cancelado = true;
    const cancelar = r.agendar(inicio + 1_000, () => {
      cancelado = false;
    });
    cancelar();
    await new Promise<void>((ok) => r.agendar(inicio + 2_000, ok));
    // 2 s de jogo a 100x são 20 ms de verdade. A folga cobre o arredondamento do temporizador.
    expect(r.agora() - inicio).toBeGreaterThanOrEqual(1_800);
    expect(cancelado).toBe(true);
  });
});

describe('montador de fala', () => {
  it('troca o marcador pela frase do roteiro com as alegações dos fatos distorcidos', () => {
    const itens = caso.roteiro.filter((r) => r.niveis.includes('MEDIO'));
    const m = new MontadorDeFala(itens, false);
    const [seg] = m.processar({ texto: '{{T1}}', emocao: 'neutro' });
    expect(seg?.alegacoes).toEqual([
      { fatoId: 'F7', distorcida: true, armadilhaId: 'R1-MEDIO' },
      { fatoId: 'F8', distorcida: true, armadilhaId: 'R1-MEDIO' },
    ]);
    expect(m.desvios).toEqual([]);
  });
});
