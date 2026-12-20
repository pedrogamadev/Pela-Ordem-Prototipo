import {
  type CasePack,
  type EventoInterno,
  type Nivel,
  type Segmento,
  SegmentoSchema,
} from '@pela-ordem/contracts';
import type { LlmPorta } from '../llm/porta.ts';
import { ataPublicaComoTexto } from './ata.ts';
import { itensDoRoteiro, visaoDoPromotor } from './contexto.ts';
import { REGRAS_V0 } from './regras-v0.ts';

export type PedidoPromotor = {
  caso: CasePack;
  nivel: Nivel;
  ata: readonly EventoInterno[];
  sessaoId?: string;
  correlacao?: string;
};

export const PROMPT_PROMOTOR = 'promotor.v0';

/** Fala da acusação em stream. O promotor recebe só os marcadores do roteiro, nunca a frase plantada. */
export function falarComoPromotor(llm: LlmPorta, p: PedidoPromotor): AsyncIterable<Segmento> {
  const itens = itensDoRoteiro(p.caso, p.nivel, 'ACUSACAO');
  return llm.gerarSegmentos({
    perfil: 'promotor',
    nivel: p.nivel,
    promptVersao: PROMPT_PROMOTOR,
    sistemaEstavel: `${REGRAS_V0.promotor}\n\n${visaoDoPromotor(p.caso, p.nivel, itens)}`,
    mensagens: [
      {
        papel: 'usuario',
        texto: `Ata da sessão até agora:\n${ataPublicaComoTexto(p.ata)}\n\nO juiz concedeu a palavra à acusação. Faça a sua fala.`,
      },
    ],
    saida: SegmentoSchema,
    ...(p.sessaoId ? { sessaoId: p.sessaoId } : {}),
    ...(p.correlacao ? { correlacao: p.correlacao } : {}),
  });
}
