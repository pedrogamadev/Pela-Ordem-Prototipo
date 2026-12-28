import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ItemDaAta } from '../../sessao/ata.ts';
import { Item } from './Ata.tsx';
import { Dicas } from './PainelDeAcao.tsx';

const linha = {
  tipo: 'LINHA',
  seq: 8,
  em: 1_000,
  autor: 'PROMOTOR',
  texto: 'A testemunha viu o réu.',
  etiqueta: 'fala',
  destacar: false,
  contestacoes: [],
} satisfies ItemDaAta;
const ver = (item: ItemDaAta, instrumentos: ('PELA_ORDEM' | 'PROTESTO_EM_ATA')[]) =>
  renderToStaticMarkup(
    <Item item={item} instrumentos={instrumentos} travado={false} aoContestar={() => {}} />,
  );

describe('linha do promotor na ata', () => {
  it('oferece os dois instrumentos, sem dizer qual é o certo', () => {
    const html = ver({ ...linha, destacar: true }, ['PELA_ORDEM', 'PROTESTO_EM_ATA']);
    expect(html.match(/<button/g)).toHaveLength(2);
    expect(html).toContain('Pela ordem, contra a linha: A testemunha viu o réu.');
    expect(html).toContain('Protesto, contra a linha: A testemunha viu o réu.');
  });

  it('só tem marca quando o servidor manda destacar, como no Fácil', () => {
    expect(ver({ ...linha, destacar: true }, [])).toContain('atenção');
    expect(ver(linha, [])).not.toContain('atenção');
  });

  it('fora da hora de contestar, não tem botão', () => {
    expect(ver(linha, [])).not.toContain('<button');
  });

  it('mostra o que já foi pedido e o que o juiz decidiu', () => {
    const pedida = { instrumento: 'PROTESTO_EM_ATA', decisao: null } as const;
    expect(ver({ ...linha, contestacoes: [pedida] }, [])).toContain('aguardando o juiz');
    expect(ver({ ...linha, contestacoes: [{ ...pedida, decisao: 'INDEFERIDA' }] }, [])).toContain(
      'indeferida',
    );
  });
});

describe('dicas', () => {
  const itens = ['Confira o horário.'];
  it('no Fácil ficam à vista', () => {
    expect(renderToStaticMarkup(<Dicas dicas={{ modo: 'SEMPRE', itens }} />)).toContain(itens[0]);
  });
  it('no Médio ficam atrás do botão', () => {
    const html = renderToStaticMarkup(<Dicas dicas={{ modo: 'QUANDO_PEDIR', itens }} />);
    expect(html).toContain('Dica</button>');
    expect(html).not.toContain(itens[0]);
  });
});
