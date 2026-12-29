import { type FalasDoCaso, MARCADOR } from './tipos.ts';

export const barDaEsquina: FalasDoCaso = {
  casoId: '01-bar-da-esquina',
  reu: 'Rafael Duarte Lima',
  testemunha: 'Marlene Aparecida Souza',
  inquiricao: {
    respostas: [
      {
        quando: /laudo|p3|prontuario|oftalmo/i,
        resposta: {
          fala: 'Está bem, doutor... Eu tenho miopia, sim. Naquela noite eu estava sem os óculos, tinha esquecido na casa da minha irmã.',
          emocao: 'nervoso',
        },
      },
      {
        quando: /oculos|miopia|enxerga|vista|visao|grau/i,
        resposta: {
          fala: 'Eu enxergo muito bem, doutor. Óculos eu uso só para ler.',
          emocao: 'irritado',
        },
        seColaborativa: {
          fala: 'Olha, eu uso óculos para longe, sim. Naquela noite eu estava sem eles.',
          emocao: 'nervoso',
        },
      },
      {
        quando: /rosto|reconhec|identific|quem era|era o reu|era ele/i,
        resposta: {
          fala: 'Não deu para ver o rosto. Era um homem de camisa escura, só isso que eu sei.',
          emocao: 'neutro',
        },
      },
      {
        quando: /hora|horario|que horas|novela/i,
        resposta: {
          fala: 'Já passava das onze. A novela tinha acabado quando eu fui até a janela.',
          emocao: 'neutro',
        },
      },
      {
        quando: /luz|escur|poste|ilumin/i,
        resposta: { fala: 'O poste da esquina estava apagado. Estava escuro, sim.', emocao: 'neutro' },
      },
      {
        quando: /distancia|longe|janela|onde a senhora/i,
        resposta: {
          fala: 'Eu estava na janela do meu apartamento, no segundo andar, do outro lado da rua.',
          emocao: 'neutro',
        },
      },
    ],
    semAssunto: {
      fala: 'Eu só sei o que eu vi, doutor: um homem de camisa escura saindo apressado da frente do bar.',
      emocao: 'neutro',
    },
  },
  acusacao: [
    {
      texto: 'Senhores jurados, boa tarde. O Ministério Público está aqui para pedir justiça por Valdir.',
      emocao: 'neutro',
    },
    { texto: 'Valdir tinha 52 anos e morreu na calçada, com um golpe de faca no peito.', emocao: 'irritado' },
    {
      texto: 'Poucas horas antes, ele discutiu com o réu por causa de uma dívida da sinuca.',
      emocao: 'confiante',
    },
    { texto: 'O dono do bar confirmou essa discussão na delegacia.', emocao: 'neutro' },
    { texto: MARCADOR, emocao: 'confiante' },
    {
      texto: 'Não há nos autos ninguém que confirme onde o réu estava naquela noite.',
      emocao: 'confiante',
    },
    { texto: 'O laudo necroscópico mostra que a morte foi entre 23h e 23h30.', emocao: 'neutro' },
    { texto: MARCADOR, emocao: 'irritado' },
    { texto: 'A dívida explica o motivo. A discussão mostra a raiva.', emocao: 'confiante' },
    { texto: 'Não se trata de vingança, senhores. Trata-se de responsabilidade.', emocao: 'neutro' },
    { texto: 'O Ministério Público confia no bom senso de cada um dos senhores.', emocao: 'confiante' },
    { texto: 'Por isso, peço a condenação do réu por homicídio simples.', emocao: 'confiante' },
  ],
  juiz: {
    correcaoCerta:
      /camisa escura|nao (viu|identificou|reconheceu)|sem ver o rosto|rosto|23 ?h|vinte e tres|depois das 23|depois das onze/i,
    aoDeferir: {
      motivo: 'A defesa apontou o que consta dos depoimentos.',
      fala: 'Pela ordem deferida. Conste que, nos autos, a testemunha falou em um homem de camisa escura, depois das 23h. Prossiga a acusação.',
    },
  },
  jurados: {
    tese: /duvida/i,
    autoriaDeQuemAbsolve: 'NAO',
    opiniaoDeQuemAbsolve: 'Fiquei em dúvida se a testemunha viu mesmo o réu.',
    opiniaoDeQuemCondena: 'A discussão por dinheiro horas antes pesou para mim.',
  },
};
