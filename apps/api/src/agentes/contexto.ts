import type { CasePack, Documento, FaseId, ItemRoteiro, Nivel } from '@pela-ordem/contracts';

/**
 * Montador de contexto por papel (README, "Quem sabe o quê"). É a única fonte do que cada agente recebe.
 * Nada aqui junta verdade, roteiro ou segredos fora do papel que pode saber.
 */

export function autosDoNivel(caso: CasePack, nivel: Nivel): Documento[] {
  return caso.autos.filter((d) => d.niveis.includes(nivel));
}

export function itensDoRoteiro(caso: CasePack, nivel: Nivel, fase: FaseId): ItemRoteiro[] {
  return caso.roteiro.filter((r) => r.niveis.includes(nivel) && r.fase === fase);
}

const dataBr = (iso: string) => iso.split('-').reverse().join('/');

export function textoDoDocumento(d: Documento): string {
  return `### ${d.id} · ${d.titulo}\nData: ${dataBr(d.dataDocumento)} · juntado em ${dataBr(d.dataJuntada)} · assinado por ${d.assinadoPor}\n${d.conteudo}`;
}

const RITO_RESUMIDO = [
  'Fases: abertura, inquirição da testemunha pela defesa, debate da acusação (5 min), debate da defesa (5 min), quesitos.',
  'Durante a fala da acusação, a defesa pode pedir pela ordem (fato distorcido) ou protestar para que conste em ata (argumento proibido).',
  'Quesitos: materialidade, autoria e "o jurado absolve o acusado?". Cada quesito encerra quando um lado chega a 4 votos.',
].join('\n');

function ficha(caso: CasePack): string {
  const f = caso.ficha;
  return `Processo ${f.processo}, ${f.comarca}. Réu: ${f.reu}. Vítima: ${f.vitima}. Imputação: ${f.crime}.`;
}

/** Testemunha: o próprio depoimento anterior, o que viu e o que esconde. Sem autos, sem rito, sem verdade. */
export function visaoDaTestemunha(caso: CasePack, nivel: Nivel, testemunhaId: string): string {
  const t = caso.personagens.testemunhas.find((x) => x.id === testemunhaId);
  if (!t) throw new Error(`testemunha ${testemunhaId} não existe no caso`);
  const depoimentos = t.depoimentoIds
    .map((id) => caso.autos.find((d) => d.id === id))
    .filter((d): d is Documento => d !== undefined)
    .map((d) => `- ${d.titulo}, em ${dataBr(d.dataDocumento)}: ${d.conteudo}`);
  return [
    `## Quem você é\n${t.nome}. ${t.perfil}`,
    `## O que você já disse antes\n${depoimentos.join('\n')}`,
    `## O que você viu naquela noite\n${t.sabe.map((s) => `- ${s.versao}`).join('\n')}`,
    `## O que você esconde\n${t.segredos.map((s) => `- ${s.descricao}\n  Quando você cede: ${s.quandoCede[nivel]}`).join('\n')}`,
    `## Como você se comporta hoje\n${t.comportamento[nivel]}`,
  ].join('\n\n');
}

/**
 * Promotor: autos do nível, rito, estratégia, teses, jurisprudência permitida e o que o caso define para a
 * fala dele (motivo, pedido e temas reservados).
 * Do roteiro, só o marcador e a deixa (o assunto, sem afirmar nada). Nunca a frase plantada, a verdade
 * ou os segredos.
 */
export function visaoDoPromotor(
  caso: CasePack,
  nivel: Nivel,
  marcadores: { marcador: string; deixa: string }[],
): string {
  const p = caso.personagens.promotor;
  const { motivo, pedido, temasReservados } = p.roteiroDaFala;
  return [
    `## O caso\n${ficha(caso)}`,
    `## Rito\n${RITO_RESUMIDO}`,
    `## Seu estilo neste nível\n${p.nome}, ${p.cargo}. ${p.estilo[nivel]}`,
    `## Sua estratégia\n${p.estrategia.map((e) => `- ${e}`).join('\n')}`,
    `## Motivo\n${motivo}`,
    `## Pedido\n${pedido}`,
    `## Teses da acusação\n${caso.teses.acusacao.map((e) => `- ${e}`).join('\n')}`,
    `## Jurisprudência permitida\n${caso.teses.jurisprudencia.map((e) => `- ${e}`).join('\n')}`,
    `## Marcadores (na ordem; ao lado, só o assunto do trecho)\n${marcadores.map((m) => `- {{${m.marcador}}}: ${m.deixa}`).join('\n')}`,
    `## Temas reservados aos marcadores\n${temasReservados.map((t) => `- ${t}`).join('\n')}`,
    `## Autos do processo\n${autosDoNivel(caso, nivel).map(textoDoDocumento).join('\n\n')}`,
  ].join('\n\n');
}

/** Juiz: rito, dados do processo e o próprio estilo. Os fatos da linha contestada vêm por chamada. */
export function visaoDoJuiz(caso: CasePack, nivel: Nivel): string {
  const j = caso.personagens.juiz;
  return [
    `## O caso\n${ficha(caso)}`,
    `## Rito\n${RITO_RESUMIDO}`,
    `## Seu estilo neste nível\n${j.nome}, ${j.cargo}. ${j.estilo[nivel]}`,
  ].join('\n\n');
}

/**
 * Para o juiz decidir um pela ordem: o que os autos registram sobre cada fato da linha contestada.
 * Sai dos trechos fiéis dos documentos do nível, nunca da verdade do caso.
 */
export function fatosDaLinha(caso: CasePack, nivel: Nivel, fatoIds: string[]): string {
  return fatoIds
    .map((fatoId) => {
      const trechos = autosDoNivel(caso, nivel).flatMap((d) =>
        d.fatosCitados
          .filter((c) => c.fatoId === fatoId && c.fiel)
          .map((c) => `- ${d.titulo} (${dataBr(d.dataDocumento)}): "${c.trecho}"`),
      );
      return `Fato ${fatoId}, segundo os autos:\n${trechos.join('\n')}`;
    })
    .join('\n\n');
}

/** Jurados: só os 7 perfis. Eles conhecem o caso pelo que foi dito no plenário. */
export function visaoDosJurados(caso: CasePack): string {
  return [
    `## O julgamento\nRéu: ${caso.ficha.reu}. Vítima: ${caso.ficha.vitima}.`,
    '## Quesitos\n1. Materialidade: a vítima morreu por causa do ferimento descrito?\n2. Autoria: foi o réu quem causou esse ferimento?\n3. O jurado absolve o acusado?',
    `## Os 7 jurados\n${caso.jurados.map((j) => `- ${j.id}: ${j.nome}. ${j.perfil} Viés: ${j.vies}`).join('\n')}`,
  ].join('\n\n');
}

function contradicoes(caso: CasePack, nivel: Nivel): string[] {
  return caso.personagens.testemunhas.flatMap((t) =>
    t.segredos.map((s) => {
      const provas = autosDoNivel(caso, nivel)
        .filter((d) => d.fatosCitados.some((c) => s.fatoIds.includes(c.fatoId) && c.fiel))
        .map((d) => d.titulo);
      return `- ${t.nome}: ${s.descricao} Prova nos autos: ${provas.join('; ') || 'nenhuma neste nível'}.`;
    }),
  );
}

/** Avaliador: depois do veredito pode ver o roteiro, as teses e a rubrica. */
export function visaoDoAvaliador(caso: CasePack, nivel: Nivel): string {
  const roteiro = caso.roteiro
    .filter((r) => r.niveis.includes(nivel))
    .map((r) => `- ${r.marcador} (${r.tipo}): "${r.falaRoteirizada}" Reação esperada: ${r.reacaoEsperada}`);
  return [
    `## O caso\n${ficha(caso)}\n${caso.ficha.resumo}`,
    `## Armadilhas plantadas neste nível\n${roteiro.join('\n')}`,
    `## Teses válidas da defesa\n${caso.teses.defesa.map((t) => `- ${t}`).join('\n')}`,
    `## Jurisprudência permitida\n${caso.teses.jurisprudencia.map((t) => `- ${t}`).join('\n')}`,
    `## Contradições que a defesa podia confrontar na inquirição\n${contradicoes(caso, nivel).join('\n')}`,
    `## Rubrica\n${caso.avaliacao.rubrica.map((c) => `- ${c.id} (0 a ${c.max}): ${c.criterio}. ${c.descricao}`).join('\n')}`,
    `## Autos do nível\n${autosDoNivel(caso, nivel)
      .map((d) => `- ${d.id}: ${d.titulo}`)
      .join('\n')}`,
  ].join('\n\n');
}
