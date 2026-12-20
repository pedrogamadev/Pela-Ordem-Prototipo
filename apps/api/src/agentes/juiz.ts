import { type CasePack, type DecisaoJuiz, DecisaoJuizSchema, type Nivel } from '@pela-ordem/contracts';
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
};

export const PROMPT_JUIZ = 'juiz.v1';

/**
 * O juiz só decide se a explicação do aluno corrige o fato contestado. Instrumento, linha e prazo
 * já foram decididos pelo código. A decisão segue a correção: certa defere, errada indefere.
 */
export async function decidirComoJuiz(llm: LlmPorta, p: PedidoJuiz): Promise<RespostaLlm<DecisaoJuiz>> {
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
          `Explicação da defesa: ${p.explicacao}`,
        ].join('\n\n'),
      },
    ],
    saida: DecisaoJuizSchema,
    ...(p.sessaoId ? { sessaoId: p.sessaoId } : {}),
  });
  const decisao = r.dado.correcaoCerta ? 'DEFERIDA' : 'INDEFERIDA';
  return { ...r, dado: { ...r.dado, decisao } };
}
