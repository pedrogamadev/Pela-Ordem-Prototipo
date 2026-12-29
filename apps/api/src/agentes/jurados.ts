import {
  type CasePack,
  type EventoInterno,
  JURADOS,
  type Nivel,
  type VotosDoJuri,
  VotosDoJuriSchema,
} from '@pela-ordem/contracts';
import type { LlmPorta, RespostaLlm } from '../llm/porta.ts';
import { ataPublicaComoTexto } from './ata.ts';
import { visaoDosJurados } from './contexto.ts';
import { carregarPrompt } from './prompts.ts';

export type PedidoJurados = {
  caso: CasePack;
  nivel: Nivel;
  ata: readonly EventoInterno[];
  sessaoId?: string;
};

export const PROMPT_JURADOS = 'jurados.v3';

export type VotacaoDosJurados = RespostaLlm<VotosDoJuri> & { pesouMaisRemovidos: number };

/** Uma chamada para os 7 jurados. Linhas citadas que não existem na ata são removidas e contadas. */
export async function votarComoJurados(llm: LlmPorta, p: PedidoJurados): Promise<VotacaoDosJurados> {
  const r = await llm.gerarObjeto({
    perfil: 'jurados',
    nivel: p.nivel,
    promptVersao: PROMPT_JURADOS,
    sistemaEstavel: `${carregarPrompt(PROMPT_JURADOS)}\n\n${visaoDosJurados(p.caso)}`,
    mensagens: [{ papel: 'usuario', texto: `Ata pública da sessão:\n${ataPublicaComoTexto(p.ata)}` }],
    saida: VotosDoJuriSchema,
    ...(p.sessaoId ? { sessaoId: p.sessaoId } : {}),
  });
  const existentes = new Set(p.ata.map((e) => e.seq));
  let removidos = 0;
  const votos = structuredClone(r.dado);
  for (const j of JURADOS) {
    const antes = votos[j].pesouMais.length;
    votos[j].pesouMais = votos[j].pesouMais.filter((seq) => existentes.has(seq));
    removidos += antes - votos[j].pesouMais.length;
  }
  return { ...r, dado: votos, pesouMaisRemovidos: removidos };
}
