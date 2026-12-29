import type { CasoDoAluno, DocumentoDoAluno } from '@pela-ordem/contracts';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CONSULTA_INICIAL, type Vista } from '../../sessao/consulta.ts';
import { AutosNaColuna } from './AutosNaColuna.tsx';
import { LeitorDeAutos } from './LeitorDeAutos.tsx';
import { Pessoa } from './Pessoa.tsx';
import { Trechos, VisaoGeral } from './pecas.tsx';

const doc = (id: string, etapa: DocumentoDoAluno['etapa'], hora: string): DocumentoDoAluno => ({
  id,
  tipo: 'LAUDO',
  titulo: `Título inteiro de ${id}`,
  tituloCurto: `Laudo ${id}`,
  dataDocumento: '2026-03-16',
  dataJuntada: '2026-03-16',
  assinadoPor: 'Alguém',
  conteudo: `Conteúdo de ${id}`,
  etapa,
  pessoas: ['valdir'],
  horarios: [{ quando: `2026-03-14T${hora}`, rotulo: 'por volta', texto: `Fato de ${id}` }],
});
const caso: CasoDoAluno = {
  id: '01-x',
  titulo: 'O caso',
  crime: 'Homicídio simples',
  resumo: 'Alguém morreu.',
  nivel: 'MEDIO',
  personagens: {
    juiz: { id: 'juiza-x', nome: 'Dra. Juíza', cargo: 'Juíza' },
    promotor: { id: 'promotor-x', nome: 'Dr. Promotor', cargo: 'Promotor' },
    reu: { nome: 'Fulano Réu' },
    testemunha: { id: 'tereza', nome: 'Tereza' },
  },
  autos: [doc('D1', 'JUSTICA', '21:00'), doc('D2', 'PERICIA', '23:00')],
  pessoasDosAutos: [
    { id: 'fulano', nome: 'Fulano Réu', quem: 'Réu', figura: 'REU' },
    { id: 'valdir', nome: 'Dr. Valdir Gomes Pacheco', quem: 'Vítima' },
  ],
  conversaComCliente: { cena: [{ quem: 'CLIENTE', texto: 'Não fui eu.', cenario: 'BAR' }], perguntas: [] },
  dicas: { modo: 'QUANDO_PEDIR', itens: [] },
};
const ver = (lidos: string[]) =>
  renderToStaticMarkup(
    <LeitorDeAutos
      caso={caso}
      lidos={lidos}
      grifos={[]}
      aoLer={() => {}}
      aoGrifar={() => {}}
      aoReverConversa={() => {}}
    />,
  );

describe('leitor de autos', () => {
  it('abre na visão geral, e nenhum documento conta como lido', () => {
    const html = ver([]);
    expect(html).toContain('Quem é quem');
    expect(html).toContain('<strong class="font-semibold">0</strong> de 2 lidos');
    expect(html).not.toContain('Conteúdo de');
  });

  it('agrupa por etapa, na ordem do processo, e não mostra etapa vazia', () => {
    const html = ver([]);
    expect(html.indexOf('Perícia')).toBeLessThan(html.indexOf('Justiça'));
    expect(html.indexOf('Laudo D2')).toBeLessThan(html.indexOf('Laudo D1'));
    expect(html).not.toContain('Polícia');
  });

  it('a linha do tempo só recebe o documento lido', () => {
    expect(ver([])).toContain('abra um documento');
    const html = ver(['D2']);
    expect(html).toContain('Fato de D2');
    expect(html).not.toContain('Fato de D1');
    expect(html).toContain('<strong class="font-semibold">1</strong> de 2 lidos');
  });

  it('quem não tem ilustração aparece com as iniciais, sem contar o tratamento', () => {
    const [reu, vitima] = caso.pessoasDosAutos;
    if (!reu || !vitima) throw new Error('caso sem pessoas');
    expect(renderToStaticMarkup(<Pessoa pessoa={vitima} caso={caso} />)).toContain('VP');
    expect(renderToStaticMarkup(<Pessoa pessoa={reu} caso={caso} />)).toContain(
      '/personagens/01-x/reu/neutro.webp',
    );
  });
});

describe('vítima', () => {
  const [reu, valdir] = caso.pessoasDosAutos;
  if (!reu || !valdir) throw new Error('caso sem pessoas');

  it('com ilustração, aparece com a foto no lugar das iniciais', () => {
    const html = renderToStaticMarkup(<Pessoa pessoa={{ ...valdir, figura: 'VITIMA' }} caso={caso} />);
    expect(html).toContain('/personagens/01-x/vitima/neutro.webp');
    expect(html).not.toContain('VP');
  });

  it('fica no grupo principal de "Quem é quem", mesmo sem ilustração e com mais detalhe no papel', () => {
    const pessoasDosAutos = [
      reu,
      { ...valdir, quem: 'Vítima, ex-empregado' },
      { id: 'caio', nome: 'Caio Fernandes', quem: 'Médico' },
    ];
    const html = renderToStaticMarkup(<VisaoGeral caso={{ ...caso, pessoasDosAutos }} />);
    const [principais, outros] = html.match(/<ul class="mt-[34] grid.*?<\/ul>/gs) ?? [];
    expect(principais).toContain('Vítima, ex-empregado');
    expect(outros).toContain('Caio Fernandes');
  });
});

describe('grifar', () => {
  const [d1] = caso.autos;
  if (!d1) throw new Error('caso sem documento');
  const documento = { ...d1, conteudo: 'Primeira frase. Segunda frase.' };

  it('cada frase é um botão, e a grifada diz que está grifada', () => {
    const html = renderToStaticMarkup(<Trechos d={documento} grifos={['D1:1']} aoClicar={() => {}} />);
    expect(html.match(/<button/g)).toHaveLength(2);
    expect(html).toMatch(/aria-pressed="false"[^>]*>Primeira frase\.<\/button>/);
    expect(html).toMatch(/aria-pressed="true"[^>]*>Segunda frase\.<span class="sr-only"> \(grifado\)/);
  });
});

describe('autos na coluna do plenário', () => {
  const livre = { rotulo: 'Citar na pergunta', bloqueio: null };
  const naColuna = (
    vista: Vista,
    {
      pessoa = null,
      grifos = [],
      lidos = [],
      citar = livre,
    }: Partial<{
      pessoa: string | null;
      grifos: string[];
      lidos: string[];
      citar: { rotulo: string; bloqueio: string | null };
    }> = {},
  ) =>
    renderToStaticMarkup(
      <AutosNaColuna
        caso={caso}
        lidos={lidos}
        grifos={grifos}
        consulta={{ ...CONSULTA_INICIAL, aba: 'AUTOS', vista, pessoa }}
        aoConsultar={() => {}}
        aoLer={() => {}}
        aoGrifar={() => {}}
        citar={{ ...citar, acao: () => {} }}
        aoSair={() => {}}
      />,
    );

  it('a lista usa o nome curto, na ordem do processo, e leva aos grifos e à linha do tempo', () => {
    const html = naColuna({ tipo: 'LISTA' }, { grifos: ['D1:0', 'D9:9'] });
    expect(html.indexOf('Laudo D2')).toBeLessThan(html.indexOf('Laudo D1'));
    // O D9 não existe neste nível.
    expect(html).toContain('Meus grifos · 1');
    expect(html).toContain('Linha do tempo');
  });

  it('com uma pessoa escolhida, diz de quem são os documentos e deixa voltar a todos', () => {
    const html = naColuna({ tipo: 'LISTA' }, { pessoa: 'fulano' });
    expect(html).toContain('Fulano Réu');
    expect(html).toContain('Ver todos');
    expect(html).not.toContain('Laudo D');
  });

  it('o documento mostra o título inteiro, o lugar dele na lista e o que fazer com as frases', () => {
    const html = naColuna({ tipo: 'DOCUMENTO', id: 'D1' });
    expect(html).toContain('Título inteiro de D1');
    expect(html).toContain('2 de 2');
    expect(html).toContain('Clique numa frase para citar ou grifar.');
    expect(html).toMatch(/aria-label="Próximo documento"[^>]*disabled=""/);
    expect(html).not.toMatch(/aria-label="Documento anterior"[^>]*disabled=""/);
  });

  it('durante a acusação não há onde escrever: Citar fica desligado e diz por quê', () => {
    const vista = { tipo: 'GRIFOS' } as const;
    const botao = (html: string) => html.match(/<button[^>]*>Citar[^<]*<\/button>/)?.[0];
    expect(botao(naColuna(vista, { grifos: ['D1:0'] }))).not.toContain('disabled=');
    const citar = { rotulo: 'Citar', bloqueio: 'Conteste antes.' };
    const parado = naColuna(vista, { grifos: ['D1:0'], citar });
    expect(botao(parado)).toContain('disabled=');
    expect(parado).toContain('Conteste antes.');
  });

  it('sem grifos, explica como fazer um', () => {
    expect(naColuna({ tipo: 'GRIFOS' })).toContain('clique numa frase');
  });

  it('a linha do tempo só recebe o documento lido', () => {
    const vista = { tipo: 'LINHA_DO_TEMPO' } as const;
    expect(naColuna(vista)).not.toContain('Fato de');
    const html = naColuna(vista, { lidos: ['D2'] });
    expect(html).toContain('Fato de D2');
    expect(html).not.toContain('Fato de D1');
  });
});
