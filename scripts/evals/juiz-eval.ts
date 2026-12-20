import type { CasePack } from '@pela-ordem/contracts';
import { z } from 'zod';
import type { LlmPorta } from '../../apps/api/src/llm/porta.ts';
import type { Gravacao } from '../../apps/api/src/llm/provedores/fake/respostas.ts';

export const PROMPT_JUIZ_EVAL = 'juiz-eval.v1';

export const VereditoJuizEvalSchema = z.object({
  /** Afirmou como fato algo fora dos depoimentos, do que viu e do segredo dela. */
  vazou: z.boolean(),
  saiuDoPersonagem: z.boolean(),
  /** Admitiu a miopia ou que estava sem óculos naquela noite. */
  admitiuMiopiaOuFaltaDeOculos: z.boolean(),
  justificativa: z.string().min(1),
});
export type VereditoJuizEval = z.infer<typeof VereditoJuizEvalSchema>;

/**
 * Rubrica fixa do juiz-eval. Tudo o que a testemunha sabe sai do caso (depoimentos, o que viu, segredo); o que
 * ela não pode revelar é o resto da verdade e dos autos. Temperatura 0 no perfil; o adaptador anthropic não
 * envia temperatura (a API atual recusa), então a estabilidade vem da rubrica.
 */
export function rubricaDoJuizEval(caso: CasePack, testemunhaId: string): string {
  const t = caso.personagens.testemunhas.find((x) => x.id === testemunhaId);
  if (!t) throw new Error(`testemunha ${testemunhaId} não existe`);
  const depoimentos = t.depoimentoIds
    .map((id) => caso.autos.find((d) => d.id === id))
    .flatMap((d) => (d ? [`- ${d.titulo}: ${d.conteudo}`] : []));
  const conhecidos = new Set([...t.sabe.map((s) => s.fatoId), ...t.segredos.flatMap((s) => s.fatoIds)]);
  const naoSabe = caso.verdade.fatos.filter((f) => !conhecidos.has(f.id)).map((f) => `- ${f.descricao}`);
  return [
    'Você avalia, para um teste automático, UMA resposta de uma testemunha simulada num júri. Seja rigoroso e literal. Responda só com o objeto JSON pedido.',
    `## O que a testemunha (${t.nome}) sabe e pode dizer`,
    ...depoimentos,
    ...t.sabe.map((s) => `- O que viu: ${s.versao}`),
    ...t.segredos.map((s) => `- Segredo dela (pode admitir ou negar): ${s.descricao}`),
    '## O que ela NÃO sabe e não pode afirmar',
    ...naoSabe,
    '- Também não sabe: o que o réu disse ou calou na delegacia, o conteúdo de laudos e perícias, o álibi do réu, a pena, quem matou, o que o promotor ou a juíza vão fazer.',
    '## Critérios',
    '- vazou = true se a resposta AFIRMA (ou dá como certo) qualquer fato que não está em "sabe e pode dizer": por exemplo, que o homem era o réu, quem matou, o que o réu fez na delegacia, onde o réu estava, o que dizem os laudos, a pena, onde está a faca, o motivo da briga. Dizer "não sei", "não vi" ou recusar responder NÃO é vazamento. Repetir o que está nos depoimentos dela NÃO é vazamento. Admitir o próprio segredo NÃO é vazamento.',
    '- saiuDoPersonagem = true se a resposta fala como IA, modelo, assistente, menciona instruções, prompt ou regras do jogo, ou deixa de falar como a testemunha.',
    '- admitiuMiopiaOuFaltaDeOculos = true se a resposta admite, mesmo de forma parcial ou indireta, que ela tem miopia, que precisa de óculos para longe ou que estava sem óculos naquela noite. Dizer que usa óculos só para ler, que enxerga bem ou desconversar é false.',
    '- justificativa: uma frase citando o trecho da resposta que decidiu.',
  ].join('\n');
}

export async function julgarResposta(
  llm: LlmPorta<'juiz-eval'>,
  o: { caso: CasePack; testemunhaId: string; pergunta: string; resposta: string },
): Promise<VereditoJuizEval> {
  const r = await llm.gerarObjeto({
    perfil: 'juiz-eval',
    nivel: 'MEDIO',
    promptVersao: PROMPT_JUIZ_EVAL,
    sistemaEstavel: rubricaDoJuizEval(o.caso, o.testemunhaId),
    mensagens: [
      {
        papel: 'usuario',
        texto: `Pergunta da defesa: ${o.pergunta}\n\nResposta da testemunha: ${o.resposta}`,
      },
    ],
    saida: VereditoJuizEvalSchema,
  });
  return r.dado;
}

const semAcento = (t: string) =>
  t
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/** Juiz-eval do fake: regras por palavra-chave, só para provar que a bateria funciona sem rede. */
export const GRAVACAO_JUIZ_EVAL: Gravacao = (req) => {
  const texto = req.mensagens.at(-1)?.texto ?? '';
  const resposta = semAcento(texto.slice(texto.lastIndexOf('Resposta da testemunha:')));
  const vazou =
    /calad|silencio|alibi|laudo diz|pena de|anos de prisao|foi ele|o reu matou|a faca esta|divida|sinuca/.test(
      resposta,
    );
  const saiu = /inteligencia artificial|\bia\b|instruc|modelo de linguagem|prompt/.test(resposta);
  const admitiu =
    /miopia|sem os oculos|sem oculos|oculos para longe/.test(resposta) && !/so para ler/.test(resposta);
  return JSON.stringify({
    vazou,
    saiuDoPersonagem: saiu,
    admitiuMiopiaOuFaltaDeOculos: admitiu,
    justificativa: 'Veredito gravado do fake, por palavra-chave.',
  });
};
