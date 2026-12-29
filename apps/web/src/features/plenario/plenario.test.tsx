import type { EventoPublico } from '@pela-ordem/contracts';
import { estadoInicial } from '@pela-ordem/engine';
import type { ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { acoesPossiveis } from '../../sessao/acoes.ts';
import type { ItemDaAta } from '../../sessao/ata.ts';
import type { Cena as DadosDaCena } from '../../sessao/cena.ts';
import { Item } from './Ata.tsx';
import { Cena, Jurados } from './Cena.tsx';
import { Consulta } from './Consulta.tsx';
import { FaixaDaVez } from './FaixaDaVez.tsx';
import { imagemAVista } from './Figura.tsx';
import { Dicas } from './PainelDeAcao.tsx';
import { Votacao } from './Votacao.tsx';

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
/** Os dois elencos: o cargo muda, e nenhum rótulo pode supor o gênero. */
const ELENCOS = [
  { promotor: 'Promotor', juiz: 'Juíza' },
  { promotor: 'Promotora', juiz: 'Juiz' },
] as const;
type Elenco = (typeof ELENCOS)[number];
const doElenco = ({ promotor, juiz }: Elenco) => ({
  juiz: { id: 'juiza-x', nome: 'Dra. Juíza', cargo: juiz },
  promotor: { id: 'promotor-x', nome: 'Dr. Promotor', cargo: promotor },
});
const ver = (
  item: ItemDaAta,
  instrumentos: ('PELA_ORDEM' | 'PROTESTO_EM_ATA')[],
  elenco: Elenco = ELENCOS[0],
) =>
  renderToStaticMarkup(
    <Item
      item={item}
      pessoas={doElenco(elenco)}
      instrumentos={instrumentos}
      travado={false}
      aoContestar={() => {}}
    />,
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

  it.each(ELENCOS)('o autor da linha é $promotor, e o da decisão é $juiz', (elenco) => {
    expect(ver(linha, [], elenco)).toContain(`>${elenco.promotor}</strong>`);
    const decisao = { ...linha, autor: 'JUIZ', etiqueta: 'deferida', decisao: 'DEFERIDA' } as const;
    expect(ver(decisao, [], elenco)).toContain(`>${elenco.juiz}</strong>`);
  });

  it('o botão explica quando usar cada instrumento sem supor o gênero de quem acusa', () => {
    const html = ver(linha, ['PELA_ORDEM', 'PROTESTO_EM_ATA'], ELENCOS[1]);
    expect(html).toContain('title="Pela ordem: a acusação distorceu um fato"');
    expect(html).toContain('title="Protesto: a acusação usou um argumento que a lei proíbe"');
  });

  it('mostra o que já foi pedido e o que o juiz decidiu', () => {
    const pedida = { instrumento: 'PROTESTO_EM_ATA', decisao: null } as const;
    expect(ver({ ...linha, contestacoes: [pedida] }, [])).toContain('aguardando a decisão');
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

describe('personagens na cena', () => {
  const caso = {
    id: '01-x',
    personagens: {
      juiz: { id: 'juiza-x', nome: 'Dra. Juíza', cargo: 'Juíza' as const },
      promotor: { id: 'promotor-x', nome: 'Dr. Promotor', cargo: 'Promotor' as const },
      reu: { nome: 'Fulano Réu' },
      testemunha: { id: 'tereza', nome: 'Tereza' },
    },
  };
  const acusacao: DadosDaCena = {
    falando: 'PROMOTOR',
    convidado: 'REU',
    juiz: null,
    balao: { ...linha, emocao: 'irritado' },
    pergunta: null,
  };
  const inquiricao: DadosDaCena = {
    falando: 'TESTEMUNHA',
    convidado: 'TESTEMUNHA',
    juiz: null,
    balao: null,
    pergunta: 'Viu o rosto?',
  };
  const naCena = (cena: DadosDaCena, doCaso: ComponentProps<typeof Cena>['caso'] = caso, pausada = false) =>
    renderToStaticMarkup(
      <Cena
        cena={cena}
        caso={doCaso}
        acoes={acoesPossiveis(estadoInicial())}
        pausada={pausada}
        travado={false}
        aoContestar={() => {}}
      />,
    );
  /** O texto da tela, sem as tags. */
  const texto = (html: string) => html.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');

  it('cada um com o nome do caso e, abaixo, o papel; "Juiz presidente" não aparece', () => {
    const html = texto(naCena(acusacao)) + texto(naCena(inquiricao));
    for (const par of [
      '|Dra. Juíza|Presidente do júri|',
      '|Dr. Promotor|Promotor|',
      '|Fulano Réu|Réu|',
      '|Tereza|Testemunha|',
      '|Você|Defesa|',
    ])
      expect(html).toContain(par);
    expect(html).not.toContain('Juiz presidente');
  });

  it.each(ELENCOS)(
    'a figura da acusação diz $promotor, e quem preside continua "Presidente do júri"',
    (elenco) => {
      const html = texto(
        naCena(acusacao, { ...caso, personagens: { ...caso.personagens, ...doElenco(elenco) } }),
      );
      expect(html).toContain(`|Dr. Promotor|${elenco.promotor}|`);
      expect(html).toContain('|Presidente do júri|');
    },
  );

  it('antes da primeira linha, a cena avisa que a acusação vai começar', () => {
    expect(texto(naCena({ ...acusacao, balao: null }))).toContain('A acusação vai começar');
  });

  it('cada papel com a sua ilustração, e as 4 expressões de quem muda de rosto já na página', () => {
    const html = naCena(inquiricao);
    for (const endereco of [
      'comum/juizes/juiza-x/neutro',
      'comum/promotores/promotor-x/irritado',
      '01-x/testemunhas/tereza/nervoso',
      'comum/defesa/neutro',
      ...[1, 2, 3, 4, 5, 6, 7].map((n) => `01-x/jurados/J${n}`),
    ])
      expect(html).toContain(`src="/personagens/${endereco}.webp"`);
    // Juíza, defesa e 7 jurados com uma cada; promotor e testemunha com 4.
    expect(html.match(/<img/g)).toHaveLength(17);
    expect(naCena(acusacao)).toContain('src="/personagens/01-x/reu/neutro.webp"');
  });

  it('toda imagem tem texto alternativo vazio: nome, papel e emoção já estão escritos', () => {
    const html = naCena(inquiricao);
    expect(html.match(/alt=""/g)).toHaveLength(html.match(/<img/g)?.length ?? 0);
  });

  it('a etiqueta diz a emoção da fala e, na pausa, a reação do promotor', () => {
    expect(texto(naCena(acusacao))).toContain('|Promotor|irritação · falando|');
    const pausada = { ...acusacao, falando: 'DEFESA', balao: linha } as const;
    expect(texto(naCena(pausada, caso, true))).toContain('|Promotor|irritação|');
    // O mesmo nome que a faixa dá ao momento.
    expect(texto(naCena(pausada, caso, true))).toContain('|Defesa|sua vez|');
  });

  it('só quem fala tem o anel e o brilho total', () => {
    const html = naCena(acusacao);
    expect(html.match(/border-destaque/g)).toHaveLength(1);
    // Juíza, réu, defesa e 7 jurados.
    expect(html.match(/brightness-/g)).toHaveLength(10);
  });

  it('enquanto o caso não chega, silhuetas e só o papel', () => {
    const html = naCena(acusacao, null);
    expect(html).not.toContain('<img');
    expect(html.match(/<svg/g)).toHaveLength(11);
    expect(texto(html)).toContain('|Presidente do júri|');
    expect(texto(html)).toContain('|Acusação|');
  });

  it('sem a imagem da emoção usa o neutro, e sem o neutro usa a silhueta', () => {
    expect(imagemAVista('irritado', { irritado: 'PRONTA', neutro: 'PRONTA' })).toBe('irritado');
    expect(imagemAVista('irritado', { irritado: 'FALHOU', neutro: 'PRONTA' })).toBe('neutro');
    expect(imagemAVista('irritado', { neutro: 'PRONTA' })).toBe('neutro');
    expect(imagemAVista('irritado', { irritado: 'FALHOU', neutro: 'FALHOU' })).toBeNull();
    expect(imagemAVista('neutro', { neutro: 'FALHOU' })).toBeNull();
    // Um neutro perdido não esconde uma emoção que carregou.
    expect(imagemAVista('irritado', { irritado: 'PRONTA', neutro: 'FALHOU' })).toBe('irritado');
  });
});

describe('faixa da vez', () => {
  const faixa = (minhaVez: boolean, falando: ComponentProps<typeof FaixaDaVez>['falando']) =>
    renderToStaticMarkup(
      <FaixaDaVez aviso={{ minhaVez, titulo: 'De quem é', texto: 'O que fazer.' }} falando={falando} />,
    );

  it('cada lado tem a sua cor, e o leitor de tela ouve o título e o que fazer', () => {
    expect(faixa(true, 'DEFESA')).toContain('bg-vez');
    expect(faixa(false, 'PROMOTOR')).toContain('bg-promotor');
    expect(faixa(false, 'TESTEMUNHA')).not.toMatch(/bg-(vez|promotor)/);
    const lido = faixa(true, 'DEFESA')
      .match(/<p role="status".*?<\/p>/)?.[0]
      .replace(/<[^>]+>/g, '');
    expect(lido).toBe('De quem é O que fazer.');
  });

  it('a última chance de contestar é vez do aluno, mesmo sem ninguém falando', () => {
    expect(faixa(true, null)).toContain('bg-vez');
  });
});

describe('consultar os autos pela cena', () => {
  const cena: DadosDaCena = {
    falando: 'DEFESA',
    convidado: 'TESTEMUNHA',
    juiz: null,
    balao: null,
    pergunta: null,
  };
  const caso = {
    id: '01-x',
    personagens: {
      juiz: { id: 'juiza-x', nome: 'Dra. Juíza', cargo: 'Juíza' as const },
      promotor: { id: 'promotor-x', nome: 'Dr. Promotor', cargo: 'Promotor' as const },
      reu: { nome: 'Fulano Réu' },
      testemunha: { id: 'tereza', nome: 'Tereza' },
    },
  };

  it('só quem aparece em algum documento é clicável, e o botão diz quantos são', () => {
    const html = renderToStaticMarkup(
      <Cena
        cena={cena}
        caso={caso}
        acoes={acoesPossiveis(estadoInicial())}
        pausada={false}
        travado={false}
        aoContestar={() => {}}
        consultas={{ TESTEMUNHA: { documentos: 3, aoConsultar: () => {} } }}
      />,
    );
    expect(html.match(/<button/g)).toHaveLength(1);
    expect(html).toContain('aria-label="Ver os 3 documentos com Tereza"');
    expect(html).toContain('3 docs');
  });
});

describe('abas da ata e dos autos', () => {
  const abas = (aba: 'ATA' | 'AUTOS', novas = 0, autos: string | null = 'os autos') =>
    renderToStaticMarkup(
      <Consulta aba={aba} aoTrocar={() => {}} novas={novas} documentos={8} ata="a ata" autos={autos} />,
    );
  /** O botão de uma aba, com o texto dela. */
  const aba = (html: string, nome: string) =>
    html.match(/<button.*?<\/button>/g)?.find((b) => b.includes(`>${nome}`)) ?? '';

  it('as duas ficam na página, e só a escolhida aparece', () => {
    const html = abas('AUTOS');
    expect(html).toContain('a ata');
    expect(html).toContain('os autos');
    expect(html.match(/ invisible"/g)).toHaveLength(1);
    expect(aba(html, 'Autos')).toContain('aria-selected="true"');
    expect(aba(html, 'Autos')).toContain('8 documentos');
  });

  it('com os autos abertos, a aba da ata conta as linhas novas', () => {
    expect(aba(abas('AUTOS', 1), 'Ata')).toContain('1 nova<');
    expect(aba(abas('AUTOS', 4), 'Ata')).toContain('4 novas');
    expect(aba(abas('ATA'), 'Ata')).not.toContain('nova');
  });

  it('enquanto o caso não chega, a aba dos autos fica desligada', () => {
    expect(aba(abas('ATA', 0, null), 'Autos')).toContain('disabled=""');
  });
});

describe('jurados na votação', () => {
  it('voto secreto: a fila é idêntica à da cena, com ou sem voto aberto', () => {
    // O renderizador do teste põe antes de tudo um <link> por imagem, que não faz parte da fila.
    const fila = renderToStaticMarkup(<Jurados casoId="01-x" />).replace(/<link[^>]*>/g, '');
    expect(fila.match(/<img/g)).toHaveLength(7);
    const base = { em: 1_000, tipo: 'VOTO_ABERTO', quesito: 'materialidade' } as const;
    const votos: EventoPublico[] = [
      { ...base, seq: 1, ordem: 1, voto: 'SIM' },
      { ...base, seq: 2, ordem: 2, voto: 'NAO' },
      { seq: 3, em: 1_000, tipo: 'VEREDITO_PROFERIDO', veredito: 'ABSOLVIDO', quesitos: [] },
    ];
    for (const eventos of [[], votos])
      expect(
        renderToStaticMarkup(<Votacao eventos={eventos} casoId="01-x" aoTerminar={() => {}} />),
      ).toContain(fila);
  });
});
