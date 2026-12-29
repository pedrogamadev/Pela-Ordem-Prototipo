import { type FalaGravada, type FalasDoCaso, MARCADOR } from './tipos.ts';

/** O segredo do Nivaldo: ele não viu o tiro. */
const CEDE: FalaGravada = {
  fala: 'Está bem, doutor... Eu não vi o tiro. Eu estava no escritório, no telefone com a minha irmã. Quando saí, ele já estava caído, com um pé de cabra perto da mão.',
  emocao: 'nervoso',
};

export const vigiaDaFabrica: FalasDoCaso = {
  casoId: '02-vigia-da-fabrica',
  reu: 'Damião Ferreira Lopes',
  testemunha: 'Nivaldo Teles Barreto',
  inquiricao: {
    respostas: [
      { quando: /extrato|\bp6\b|ramal|0?2 ?h ?(08|14)/i, resposta: CEDE },
      {
        quando: /telefone|ligacao|ligou|escritorio|onde o senhor|viu mesmo|momento do tiro|viu o tiro/i,
        resposta: {
          fala: 'Eu estava na porta do galpão, doutor, e vi tudo. Não usei telefone nenhum.',
          emocao: 'irritado',
        },
        seColaborativa: CEDE,
      },
      {
        quando: /mao|segurava|ferro|pe de cabra|barra|armado/i,
        resposta: { fala: 'Não vi nada na mão dele. O rapaz estava parado.', emocao: 'confiante' },
      },
      {
        quando: /portao|arrepend|ameac|briga|discut/i,
        resposta: {
          fala: 'No portão, dias antes, o vigia falou que, se ele aparecesse de novo, ia se arrepender.',
          emocao: 'confiante',
        },
      },
      {
        quando: /luz|refletor|escur|ilumin/i,
        resposta: { fala: 'O refletor do pátio estava aceso. Dava para ver bem.', emocao: 'neutro' },
      },
      {
        quando: /depois|policia|socorro|ambulancia|fugi/i,
        resposta: {
          fala: 'Depois do tiro ele ficou no telefone com a polícia e não saiu dali.',
          emocao: 'neutro',
        },
      },
    ],
    semAssunto: {
      fala: 'Eu já disse o que sei, doutor: o vigia atirou no rapaz no pátio.',
      emocao: 'neutro',
    },
  },
  acusacao: [
    {
      texto: 'Senhores jurados, boa noite. O Ministério Público está aqui para pedir justiça por Tiago.',
      emocao: 'neutro',
    },
    { texto: 'Tiago tinha 26 anos e morreu no pátio da fábrica onde trabalhou.', emocao: 'irritado' },
    {
      texto: 'Dezesseis dias antes, no portão, o réu disse que ele ia se arrepender se voltasse.',
      emocao: 'confiante',
    },
    { texto: 'Tiago voltou. E morreu.', emocao: 'irritado' },
    { texto: 'Agora, senhores, vejamos o que se apurou.', emocao: 'neutro' },
    { texto: MARCADOR, emocao: 'confiante' },
    {
      texto: 'O réu tinha uma guarita, uma porta e um telefone. Podia ter chamado a polícia antes de sair.',
      emocao: 'confiante',
    },
    { texto: 'Preferiu sair armado.', emocao: 'irritado' },
    { texto: MARCADOR, emocao: 'confiante' },
    { texto: 'Patrimônio se recupera, senhores. Uma vida, não.', emocao: 'neutro' },
    { texto: 'Nenhuma caixa de ferramentas vale a vida de um rapaz de 26 anos.', emocao: 'irritado' },
    { texto: 'Por isso, peço a condenação do réu por homicídio simples.', emocao: 'confiante' },
  ],
  juiz: {
    correcaoCerta:
      /pela frente|da frente para tras|nao (ha|tem) ferimento|pe de cabra|barra de ferro|curta distancia|menos de um metro|40|70 cent/i,
    aoDeferir: {
      motivo: 'A defesa apontou o que consta dos laudos.',
      fala: 'Pela ordem deferida. Conste em ata o que os laudos registram, conforme apontado pela defesa. Prossiga a acusação.',
    },
  },
  jurados: {
    tese: /legitima defesa/i,
    // Na legítima defesa ninguém discute que foi ele: absolve quem aceita o motivo.
    autoriaDeQuemAbsolve: 'SIM',
    opiniaoDeQuemAbsolve: 'Para mim, ele reagiu a um ataque.',
    opiniaoDeQuemCondena: 'A frase no portão pesou para mim.',
  },
};
