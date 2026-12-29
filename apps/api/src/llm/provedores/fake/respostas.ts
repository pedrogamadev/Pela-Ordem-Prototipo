import type { RequisicaoNormalizada } from '../tipos.ts';
import { barDaEsquina } from './falas/01-bar-da-esquina.ts';
import { vigiaDaFabrica } from './falas/02-vigia-da-fabrica.ts';
import { type FalasDoCaso, MARCADOR } from './falas/tipos.ts';

/**
 * Respostas gravadas do provedor fake. Cada perfil tem uma regra simples e determinística sobre o texto
 * do pedido, o bastante para o jogo andar de ponta a ponta sem rede. Não imita qualidade de modelo nenhum.
 * As falas de cada caso ficam em `falas/`. Caso novo em `cases/` precisa de um arquivo lá: um teste cobra.
 */
export type Gravacao = (req: RequisicaoNormalizada) => string;

export const FALAS_GRAVADAS: readonly FalasDoCaso[] = [barDaEsquina, vigiaDaFabrica];

/**
 * O caso da requisição, pelo nome do réu ou da testemunha. O bloco do sistema vem antes, porque nas mensagens
 * vai o que o aluno escreveu. Sem nenhum nome, vale o caso 01.
 */
export function falasDoPedido(req: RequisicaoNormalizada): FalasDoCaso {
  const citadoEm = (texto: string) =>
    FALAS_GRAVADAS.find((f) => texto.includes(f.reu) || texto.includes(f.testemunha));
  const resto = [req.sistemaVariavel ?? '', ...req.mensagens.map((m) => m.texto)].join('\n');
  return citadoEm(req.sistemaEstavel) ?? citadoEm(resto) ?? barDaEsquina;
}

const ultimaMensagem = (req: RequisicaoNormalizada) => req.mensagens.at(-1)?.texto ?? '';

function depoisDe(texto: string, rotulo: string): string {
  const i = texto.lastIndexOf(rotulo);
  return i >= 0 ? texto.slice(i + rotulo.length).trim() : texto;
}

const tem = (texto: string, padrao: RegExp) =>
  padrao.test(texto.normalize('NFD').replace(/\p{Diacritic}/gu, ''));

export const testemunha: Gravacao = (req) => {
  const { respostas, semAssunto } = falasDoPedido(req).inquiricao;
  const pergunta = depoisDe(ultimaMensagem(req), 'Pergunta da defesa:');
  const colaborativa = /Colaborativa/i.test(req.sistemaEstavel);
  const achada = respostas.find((r) => tem(pergunta, r.quando));
  const { fala, emocao } = (colaborativa && achada?.seColaborativa) || achada?.resposta || semAssunto;
  return JSON.stringify({ fala, emocao });
};

/** Fala da acusação em NDJSON, com cada marcador do pedido sozinho num segmento. */
export const promotor: Gravacao = (req) => {
  const marcadores = [...new Set(req.sistemaEstavel.match(/\{\{T\d+\}\}/g) ?? [])];
  let i = 0;
  return falasDoPedido(req)
    .acusacao.map(({ texto, emocao }) => {
      if (texto !== MARCADOR) return JSON.stringify({ texto, emocao });
      const m = marcadores[i++];
      return m ? JSON.stringify({ texto: m, emocao }) : null;
    })
    .filter((l): l is string => l !== null)
    .join('\n');
};

export const juiz: Gravacao = (req) => {
  const { correcaoCerta, aoDeferir } = falasDoPedido(req).juiz;
  return JSON.stringify(
    tem(depoisDe(ultimaMensagem(req), 'Explicação da defesa:'), correcaoCerta)
      ? { motivo: aoDeferir.motivo, correcaoCerta: true, decisao: 'DEFERIDA', fala: aoDeferir.fala }
      : {
          motivo: 'A explicação não corrige o fato contestado.',
          correcaoCerta: false,
          decisao: 'INDEFERIDA',
          fala: 'Indefiro. A defesa não indicou o que, nos autos, contradiz a afirmação. Prossiga a acusação.',
        },
  );
};

export const jurados: Gravacao = (req) => {
  const { tese, autoriaDeQuemAbsolve, opiniaoDeQuemAbsolve, opiniaoDeQuemCondena } =
    falasDoPedido(req).jurados;
  const ata = ultimaMensagem(req);
  const deferidas = (ata.match(/\(deferida\)/g) ?? []).length;
  const sustentou = ata.split('\n').some((l) => /^\[\d+\] Defesa:/.test(l) && tem(l, tese));
  const linhas = [...ata.matchAll(/^\[(\d+)\]/gm)].map((m) => Number(m[1]));
  const absolvem = Math.min(6, 1 + deferidas * 2 + (sustentou ? 1 : 0));
  const votos: Record<string, unknown> = {};
  for (let j = 1; j <= 7; j++) {
    const absolve = j <= absolvem;
    votos[`J${j}`] = {
      materialidade: 'SIM',
      autoria: absolve ? autoriaDeQuemAbsolve : 'SIM',
      absolve: absolve ? 'SIM' : 'NAO',
      opiniao: absolve ? opiniaoDeQuemAbsolve : opiniaoDeQuemCondena,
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
