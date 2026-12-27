import {
  type CasePack,
  type Decisao,
  type DecisaoJuiz,
  DecisaoJuizSchema,
  type Nivel,
} from '@pela-ordem/contracts';
import type { LlmPorta, RespostaLlm } from '../llm/porta.ts';
import { fatosDaLinha, visaoDoJuiz } from './contexto.ts';
import { carregarPrompt } from './prompts.ts';

export type PedidoJuiz = {
  caso: CasePack;
  nivel: Nivel;
  /** Texto da linha contestada, como saiu na ata. */
  linhaContestada: string;
  /** Fatos que a linha distorce (do roteiro plantado). */
  fatoIds: string[];
  explicacao: string;
  sessaoId?: string;
  /** Liga o desvio ao LlmCall desta decisão. Sem ele, vale um por sessão. */
  correlacao?: string;
};

export const PROMPT_JUIZ = 'juiz.v2';

/** O que o juiz diz quando a fala que o modelo escreveu contradiz a decisão que vai para a ata. */
export const FALA_COERENTE: Record<Decisao, string> = {
  DEFERIDA: 'Pela ordem deferida. Conste em ata a correção feita pela defesa. Prossiga a acusação.',
  INDEFERIDA:
    'Indefiro. A explicação da defesa não corrige o fato contestado, conforme os autos. Prossiga a acusação.',
};

/** A explicação vai entre marcas. Os sinais < e > do aluno são trocados, para ele não fechar o bloco sozinho. */
const entreMarcas = (explicacao: string) =>
  `<explicacao>\n${explicacao.replaceAll('<', '‹').replaceAll('>', '›')}\n</explicacao>`;

/**
 * O juiz só decide se a explicação do aluno corrige o fato contestado. Instrumento, linha e prazo
 * já foram decididos pelo código. A decisão segue a correção: certa defere, errada indefere. Se o modelo se
 * contradiz, a fala dele não serve: entra a fala fixa, e o desvio fica no LlmCall.
 */
export async function decidirComoJuiz(llm: LlmPorta, p: PedidoJuiz): Promise<RespostaLlm<DecisaoJuiz>> {
  const correlacao = p.correlacao ?? `${p.sessaoId ?? 'sem-sessao'}:juiz`;
  const r = await llm.gerarObjeto({
    perfil: 'juiz',
    nivel: p.nivel,
    promptVersao: PROMPT_JUIZ,
    sistemaEstavel: `${carregarPrompt(PROMPT_JUIZ)}\n\n${visaoDoJuiz(p.caso, p.nivel)}`,
    mensagens: [
      {
        papel: 'usuario',
        texto: [
          `Linha contestada (fala da acusação): "${p.linhaContestada}"`,
          fatosDaLinha(p.caso, p.nivel, p.fatoIds),
          `Explicação da defesa:\n${entreMarcas(p.explicacao)}`,
        ].join('\n\n'),
      },
    ],
    saida: DecisaoJuizSchema,
    correlacao,
    ...(p.sessaoId ? { sessaoId: p.sessaoId } : {}),
  });
  const decisao: Decisao = r.dado.correcaoCerta ? 'DEFERIDA' : 'INDEFERIDA';
  if (r.dado.decisao === decisao) return r;
  llm.anotar(
    correlacao,
    `juiz se contradisse: decisao ${r.dado.decisao} com correcaoCerta ${r.dado.correcaoCerta}; vale ${decisao}, com a fala fixa`,
  );
  return { ...r, dado: { ...r.dado, decisao, fala: FALA_COERENTE[decisao] } };
}
