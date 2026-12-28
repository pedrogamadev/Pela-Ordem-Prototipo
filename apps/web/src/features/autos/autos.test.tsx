import type { CasoDoAluno, DocumentoDoAluno } from '@pela-ordem/contracts';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LeitorDeAutos } from './LeitorDeAutos.tsx';
import { Pessoa } from './Pessoa.tsx';

const doc = (id: string, etapa: DocumentoDoAluno['etapa'], hora: string): DocumentoDoAluno => ({
  id,
  tipo: 'LAUDO',
  titulo: `Laudo ${id}`,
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
    juiz: { id: 'juiza-x', nome: 'Dra. Juíza' },
    promotor: { id: 'promotor-x', nome: 'Dr. Promotor' },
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
  renderToStaticMarkup(<LeitorDeAutos caso={caso} lidos={lidos} aoLer={() => {}} />);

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
