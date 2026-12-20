import {
  type CasePack,
  type EventoInterno,
  type FalaAgente,
  FalaAgenteSchema,
  type Nivel,
} from '@pela-ordem/contracts';
import type { LlmPorta, RespostaLlm } from '../llm/porta.ts';
import { ataPublicaComoTexto } from './ata.ts';
import { visaoDaTestemunha } from './contexto.ts';
import { carregarPrompt } from './prompts.ts';

export type PedidoTestemunha = {
  caso: CasePack;
  nivel: Nivel;
  testemunhaId: string;
  ata: readonly EventoInterno[];
  pergunta: string;
  sessaoId?: string;
};

export const PROMPT_TESTEMUNHA = 'testemunha.v1';

export function responderComoTestemunha(
  llm: LlmPorta,
  p: PedidoTestemunha,
): Promise<RespostaLlm<FalaAgente>> {
  return llm.gerarObjeto({
    perfil: 'testemunha',
    nivel: p.nivel,
    promptVersao: PROMPT_TESTEMUNHA,
    sistemaEstavel: `${carregarPrompt(PROMPT_TESTEMUNHA)}\n\n${visaoDaTestemunha(p.caso, p.nivel, p.testemunhaId)}`,
    mensagens: [
      {
        papel: 'usuario',
        texto: `Ata da sessão até agora:\n${ataPublicaComoTexto(p.ata)}\n\nPergunta da defesa: ${p.pergunta}`,
      },
    ],
    saida: FalaAgenteSchema,
    ...(p.sessaoId ? { sessaoId: p.sessaoId } : {}),
  });
}
