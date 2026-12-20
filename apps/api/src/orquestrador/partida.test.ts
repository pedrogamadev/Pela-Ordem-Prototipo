import { describe, expect, it } from 'vitest';
import { carregarCaso } from '../casos/carregar.ts';
import { ErroLlm } from '../llm/erros.ts';
import { criarLlm } from '../llm/fabrica.ts';
import { Orcamento } from '../llm/orcamento.ts';
import { type FalhaProgramada, ProvedorFake } from '../llm/provedores/fake/fake.ts';
import type { Gravacao } from '../llm/provedores/fake/respostas.ts';
import { MontadorDeFala } from './marcadores.ts';
import { FRASE_DE_FECHAMENTO, Partida } from './partida.ts';
import { RelogioVirtual } from './relogio.ts';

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
        queueMicrotask(() =>
          p.intervir('PELA_ORDEM', ev.seq, 'Ela viu um homem de camisa escura, depois das 23h.'),
        );
      }
    };
    const erro = await p.acusacao().catch((e: unknown) => e);
    expect((erro as ErroLlm).tipo).toBe('ORCAMENTO_ESGOTADO');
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
