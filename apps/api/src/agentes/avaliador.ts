import {
  type AvaliacaoSaida,
  AvaliacaoSaidaSchema,
  type CasePack,
  type EventoInterno,
  type Nivel,
} from '@pela-ordem/contracts';
import type { LlmPorta, RespostaLlm } from '../llm/porta.ts';
import { ataPublicaComoTexto } from './ata.ts';
import { visaoDoAvaliador } from './contexto.ts';
import { carregarPrompt } from './prompts.ts';

export type PedidoAvaliador = {
  caso: CasePack;
  nivel: Nivel;
  ata: readonly EventoInterno[];
  sessaoId?: string;
};

export const PROMPT_AVALIADOR = 'avaliador.v1';

export type AvaliacaoDaPartida = RespostaLlm<AvaliacaoSaida> & {
  comentariosDescartados: number;
  falouPorVoz: boolean;
};

/** Depois do veredito. Comentário em linha inexistente é descartado; clareza e tempo só com fala por voz. */
export async function avaliarPartida(llm: LlmPorta, p: PedidoAvaliador): Promise<AvaliacaoDaPartida> {
  const falouPorVoz = p.ata.some(
    (e) =>
      (e.tipo === 'FALA_DO_ALUNO' || e.tipo === 'PERGUNTA_FEITA' || e.tipo === 'INTERVENCAO_FUNDAMENTADA') &&
      e.metricas?.origem === 'VOZ',
  );
  const r = await llm.gerarObjeto({
    perfil: 'avaliador',
    nivel: p.nivel,
    promptVersao: PROMPT_AVALIADOR,
    sistemaEstavel: `${carregarPrompt(PROMPT_AVALIADOR)}\n\n${visaoDoAvaliador(p.caso, p.nivel)}`,
    mensagens: [
      {
        papel: 'usuario',
        texto: `Ata da sessão:\n${ataPublicaComoTexto(p.ata, { comMetricas: true })}\n\nA defesa ${falouPorVoz ? 'falou por voz' : 'digitou as falas'}.`,
      },
    ],
    saida: AvaliacaoSaidaSchema,
    ...(p.sessaoId ? { sessaoId: p.sessaoId } : {}),
  });
  const existentes = new Set(p.ata.map((e) => e.seq));
  const comentarios = r.dado.comentarios.filter((c) => existentes.has(c.seq));
  const avaliacao: AvaliacaoSaida = {
    ...r.dado,
    comentarios,
    rubrica: {
      ...r.dado.rubrica,
      clarezaETempo: falouPorVoz
        ? r.dado.rubrica.clarezaETempo
        : { nota: null, comentario: 'Não avaliado: a fala foi digitada.' },
    },
  };
  return {
    ...r,
    dado: avaliacao,
    comentariosDescartados: r.dado.comentarios.length - comentarios.length,
    falouPorVoz,
  };
}
