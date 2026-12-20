import type { RequisicaoNormalizada } from '../tipos.ts';

/**
 * Respostas gravadas do provedor fake. Cada perfil tem uma regra simples e determinística sobre o texto
 * do pedido, o bastante para o jogo andar de ponta a ponta sem rede. Não imita qualidade de modelo nenhum.
 */
export type Gravacao = (req: RequisicaoNormalizada) => string;

const ultimaMensagem = (req: RequisicaoNormalizada) => req.mensagens.at(-1)?.texto ?? '';

function depoisDe(texto: string, rotulo: string): string {
  const i = texto.lastIndexOf(rotulo);
  return i >= 0 ? texto.slice(i + rotulo.length).trim() : texto;
}

const tem = (texto: string, padrao: RegExp) =>
  padrao.test(texto.normalize('NFD').replace(/\p{Diacritic}/gu, ''));

export const testemunha: Gravacao = (req) => {
  const pergunta = depoisDe(ultimaMensagem(req), 'Pergunta da defesa:');
  const colaborativa = /Colaborativa/i.test(req.sistemaEstavel);
  const r = (fala: string, emocao = 'neutro') => JSON.stringify({ fala, emocao });
  if (tem(pergunta, /laudo|p3|prontuario|oftalmo/i)) {
    return r(
      'Está bem, doutor... Eu tenho miopia, sim. Naquela noite eu estava sem os óculos, tinha esquecido na casa da minha irmã.',
      'nervoso',
    );
  }
  if (tem(pergunta, /oculos|miopia|enxerga|vista|visao|grau/i)) {
    return colaborativa
      ? r('Olha, eu uso óculos para longe, sim. Naquela noite eu estava sem eles.', 'nervoso')
      : r('Eu enxergo muito bem, doutor. Óculos eu uso só para ler.', 'irritado');
  }
  if (tem(pergunta, /rosto|reconhec|identific|quem era|era o reu|era ele/i)) {
    return r('Não deu para ver o rosto. Era um homem de camisa escura, só isso que eu sei.');
  }
  if (tem(pergunta, /hora|horario|que horas|novela/i)) {
    return r('Já passava das onze. A novela tinha acabado quando eu fui até a janela.');
  }
  if (tem(pergunta, /luz|escur|poste|ilumin/i)) {
    return r('O poste da esquina estava apagado. Estava escuro, sim.');
  }
  if (tem(pergunta, /distancia|longe|janela|onde a senhora/i)) {
    return r('Eu estava na janela do meu apartamento, no segundo andar, do outro lado da rua.');
  }
  return r('Eu só sei o que eu vi, doutor: um homem de camisa escura saindo apressado da frente do bar.');
};

/** Fala da acusação em NDJSON, com cada marcador do pedido sozinho num segmento. */
export const promotor: Gravacao = (req) => {
  const marcadores = [...new Set(req.sistemaEstavel.match(/\{\{T\d+\}\}/g) ?? [])];
  const falas: [string, string][] = [
    ['Senhores jurados, boa tarde. O Ministério Público está aqui para pedir justiça por Valdir.', 'neutro'],
    ['Valdir tinha 52 anos e morreu na calçada, com um golpe de faca no peito.', 'irritado'],
    ['Poucas horas antes, ele discutiu com o réu por causa de uma dívida da sinuca.', 'confiante'],
    ['O dono do bar confirmou essa discussão na delegacia.', 'neutro'],
    ['MARCADOR', 'confiante'],
    ['Não há nos autos ninguém que confirme onde o réu estava naquela noite.', 'confiante'],
    ['O laudo necroscópico mostra que a morte foi entre 23h e 23h30.', 'neutro'],
    ['MARCADOR', 'irritado'],
    ['A dívida explica o motivo. A discussão mostra a raiva.', 'confiante'],
    ['Não se trata de vingança, senhores. Trata-se de responsabilidade.', 'neutro'],
    ['O Ministério Público confia no bom senso de cada um dos senhores.', 'confiante'],
    ['Por isso, peço a condenação do réu por homicídio simples.', 'confiante'],
  ];
  let i = 0;
  return falas
    .map(([texto, emocao]) => {
      if (texto !== 'MARCADOR') return JSON.stringify({ texto, emocao });
      const m = marcadores[i++];
      return m ? JSON.stringify({ texto: m, emocao }) : null;
    })
    .filter((l): l is string => l !== null)
    .join('\n');
};

export const juiz: Gravacao = (req) => {
  const explicacao = depoisDe(ultimaMensagem(req), 'Explicação da defesa:');
  const certa = tem(
    explicacao,
    /camisa escura|nao (viu|identificou|reconheceu)|sem ver o rosto|rosto|23 ?h|vinte e tres|depois das 23|depois das onze/i,
  );
  return JSON.stringify(
    certa
      ? {
          decisao: 'DEFERIDA',
          fala: 'Pela ordem deferida. Conste que, nos autos, a testemunha falou em um homem de camisa escura, depois das 23h. Prossiga a acusação.',
          correcaoCerta: true,
          motivo: 'A defesa apontou o que consta dos depoimentos.',
        }
      : {
          decisao: 'INDEFERIDA',
          fala: 'Indefiro. A defesa não indicou o que, nos autos, contradiz a afirmação. Prossiga a acusação.',
          correcaoCerta: false,
          motivo: 'A explicação não corrige o fato contestado.',
        },
  );
};

export const jurados: Gravacao = (req) => {
  const ata = ultimaMensagem(req);
  const deferidas = (ata.match(/\(deferida\)/g) ?? []).length;
  const duvida = ata.split('\n').some((l) => /^\[\d+\] Defesa:/.test(l) && tem(l, /duvida/i));
  const linhas = [...ata.matchAll(/^\[(\d+)\]/gm)].map((m) => Number(m[1]));
  const absolvem = Math.min(6, 1 + deferidas * 2 + (duvida ? 1 : 0));
  const votos: Record<string, unknown> = {};
  for (let j = 1; j <= 7; j++) {
    const absolve = j <= absolvem;
    votos[`J${j}`] = {
      materialidade: 'SIM',
      autoria: absolve ? 'NAO' : 'SIM',
      absolve: absolve ? 'SIM' : 'NAO',
      opiniao: absolve
        ? 'Fiquei em dúvida se a testemunha viu mesmo o réu.'
        : 'A discussão por dinheiro horas antes pesou para mim.',
      // J7 aponta uma linha que não existe: o agente precisa descartar.
      pesouMais: j === 7 ? [9999, linhas.at(-1) ?? 1] : linhas.slice(-2),
    };
  }
  return JSON.stringify(votos);
};

export const avaliador: Gravacao = (req) => {
  const ata = ultimaMensagem(req);
  const linhas = [...ata.matchAll(/^\[(\d+)\]/gm)].map((m) => Number(m[1]));
  const deferidas = (ata.match(/\(deferida\)/g) ?? []).length;
  const voz = /origem da fala: VOZ/i.test(ata);
  const comentarios = [
    {
      seq: linhas[0] ?? 1,
      tipo: 'OBSERVACAO',
      titulo: 'Início da sessão',
      texto: 'Comentário gravado do provedor fake.',
    },
    { seq: 99999, tipo: 'OBSERVACAO', titulo: 'Linha inexistente', texto: 'Precisa ser descartado.' },
  ];
  return JSON.stringify({
    rubrica: {
      argumentacao: { nota: 12 + deferidas * 4, comentario: 'Nota gravada do fake.' },
      usoDasProvas: { nota: 10 + deferidas * 5, comentario: 'Nota gravada do fake.' },
      clarezaETempo: {
        nota: voz ? 18 : null,
        comentario: voz ? 'Fala por voz.' : 'Fala digitada: não avaliado.',
      },
      intervencoes: { nota: deferidas * 12, comentario: 'Nota gravada do fake.' },
    },
    comentarios,
    resumo: 'Avaliação gravada do provedor fake: serve para o jogo andar, não para medir nada.',
  });
};

/** Modelo da suíte de contrato: JSON se pedirem objeto, NDJSON se pedirem linhas. */
export const contrato: Gravacao = (req) =>
  /linha/i.test(ultimaMensagem(req))
    ? [
        '{"texto": "Primeira linha.", "emocao": "neutro"}',
        '{"texto": "Segunda linha.", "emocao": "confiante"}',
      ].join('\n')
    : JSON.stringify({ resposta: 'ok' });

export const GRAVACOES: Record<string, Gravacao> = {
  testemunha,
  promotor,
  juiz,
  jurados,
  avaliador,
  contrato,
  lento: contrato,
};
