import { type ResultadoDaPartida, ResultadoDaPartidaSchema } from '@pela-ordem/contracts';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Resultado } from './TelaDoVeredito.tsx';

const quesito = (id: string, resultado: 'SIM' | 'NAO' | null, SIM: number, NAO: number) => ({
  quesito: id,
  resultado,
  placarAberto: { SIM, NAO },
});
const base = ResultadoDaPartidaSchema.parse({
  casoId: '01-o-bar-da-esquina',
  nivel: 'FACIL',
  ata: [
    {
      tipo: 'FALA_DO_ALUNO',
      seq: 7,
      em: 1_000,
      texto: 'O poste estava apagado.',
      metricas: { origem: 'TEXTO', duracaoMs: 0, palavras: 4, editadoDepois: false },
    },
  ],
  veredito: 'ABSOLVIDO',
  quesitos: [
    quesito('materialidade', 'SIM', 4, 0),
    quesito('autoria', 'NAO', 1, 4),
    quesito('absolve', null, 0, 0),
  ],
  pontosObtidos: 10,
  pontosPossiveis: 20,
  bastidores: [{ jurado: 'J1', opiniao: 'Fiquei em dúvida.', pesouMais: [7] }],
  avaliacao: { situacao: 'PENDENTE' },
});
const item = (nota: number | null) => ({ nota, comentario: 'Comentário.' });
const pronta: ResultadoDaPartida['avaliacao'] = {
  situacao: 'PRONTA',
  rubrica: {
    argumentacao: item(16),
    usoDasProvas: item(15),
    clarezaETempo: item(null),
    intervencoes: item(0),
  },
  comentarios: [{ seq: 7, tipo: 'ACERTO', titulo: 'Boa prova', texto: 'Usou o poste.' }],
  resumo: 'Resumo da partida.',
};
const CASO_01 = {
  juiz: { id: 'j', nome: 'Dra. Helena Prado', cargo: 'Juíza' },
  promotor: { id: 'p', nome: 'Dr. Henrique Sales', cargo: 'Promotor' },
} as const;
const CASO_02 = {
  juiz: { id: 'j', nome: 'Dr. Anselmo Queiroz', cargo: 'Juiz' },
  promotor: { id: 'p', nome: 'Dra. Celina Rocha', cargo: 'Promotora' },
} as const;
const ver = (avaliacao: ResultadoDaPartida['avaliacao'], gravada = false) =>
  renderToStaticMarkup(<Resultado r={{ ...base, avaliacao }} pessoas={CASO_01} gravada={gravada} />);

describe('tela do veredito', () => {
  it.each([
    ['PENDENTE', 'lendo a ata'],
    ['FALHOU', 'A avaliação falhou'],
  ] as const)(
    'avaliação %s: avisa, e o veredito, os pontos e os bastidores já aparecem',
    (situacao, aviso) => {
      const html = ver({ situacao });
      for (const parte of [aviso, 'Réu absolvido', 'de 20', 'não existe no júri real', 'Fiquei em dúvida.'])
        expect(html).toContain(parte);
    },
  );

  it('separa os pontos do veredito, com a frase que explica', () => {
    expect(ver({ situacao: 'PENDENTE' })).toContain(
      'Os pontos medem a sua técnica. O veredito é dos jurados.',
    );
  });

  it('nota nula aparece como "não avaliado", e zero como zero', () => {
    const html = ver(pronta);
    expect(html.match(/não avaliado/g)).toHaveLength(1);
    expect(html).toContain('0/25');
  });

  it('o comentário cita a linha da ata de que fala', () => {
    expect(ver(pronta)).toMatch(/Usou o poste\..*“O poste estava apagado\.”/s);
  });

  it.each([
    ['caso 01', CASO_01, 'Promotor', 'Juíza'],
    ['caso 02', CASO_02, 'Promotora', 'Juiz'],
    ['sem a lista de casos', undefined, 'Acusação', 'Presidência'],
  ] as const)('%s: a linha citada traz o cargo de quem falou', (_, pessoas, daAcusacao, daDecisao) => {
    const fala = (seq: number, autor: 'PROMOTOR' | 'JUIZ', texto: string) =>
      ({ tipo: 'SEGMENTO_FALADO', seq, em: 1_000, autor, texto, emocao: 'neutro', destacar: false }) as const;
    const r = {
      ...base,
      ata: [fala(8, 'PROMOTOR', 'Senhores jurados.'), fala(9, 'JUIZ', 'Prossiga.')],
      bastidores: [{ jurado: 'J1', opiniao: 'Pesou.', pesouMais: [8] }],
      avaliacao: { ...pronta, comentarios: [{ seq: 9, tipo: 'OBSERVACAO', titulo: 'T', texto: 'C.' }] },
    } satisfies ResultadoDaPartida;
    const html = renderToStaticMarkup(<Resultado r={r} pessoas={pessoas} gravada={false} />);
    expect(html).toContain(` · ${daAcusacao}: “Senhores jurados.”`);
    expect(html).toContain(` · ${daDecisao}: “Prossiga.”`);
  });

  it('nos bastidores, cada jurado simulado tem a sua ilustração ao lado da opinião', () => {
    const bastidores = (['J1', 'J5'] as const).map((jurado) => ({
      jurado,
      opiniao: `Opinião de ${jurado}.`,
      pesouMais: [],
    }));
    const html = renderToStaticMarkup(
      <Resultado r={{ ...base, casoId: '01-x', bastidores }} pessoas={CASO_01} gravada={false} />,
    );
    const imagens = [...html.matchAll(/<img src="([^"]+)" alt=""/g)].map((m) => m[1]);
    expect(imagens).toEqual(['/personagens/01-x/jurados/J1.webp', '/personagens/01-x/jurados/J5.webp']);
    for (const n of [1, 5])
      expect(html).toMatch(
        new RegExp(`jurados/J${n}\\.webp".*Jurado simulado ${n}.*Opinião de J${n}\\.`, 's'),
      );
  });

  it('só com a IA gravada avisa que a avaliação é ilustrativa', () => {
    expect(ver(pronta, true)).toContain('ilustrativos');
    expect(ver(pronta)).not.toContain('ilustrativos');
  });
});
