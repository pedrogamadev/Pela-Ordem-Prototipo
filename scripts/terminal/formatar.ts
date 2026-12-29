import type { Autor, CasePack, EventoInterno, EventoPublico, Nivel } from '@pela-ordem/contracts';
import { type Estado, NIVEIS, projetarPublico } from '@pela-ordem/engine';
import type { AvaliacaoDaPartida } from '../../apps/api/src/agentes/avaliador.ts';
import { autosDoNivel } from '../../apps/api/src/agentes/contexto.ts';

/** O juiz e o promotor são chamados pelo cargo que está no caso. */
type ComCargo = Record<'juiz' | 'promotor', { cargo: string }>;
const nomeDoAutor = (autor: Autor, { juiz, promotor }: ComCargo): string =>
  ({
    JUIZ: juiz.cargo,
    PROMOTOR: promotor.cargo,
    DEFESA: 'Você',
    TESTEMUNHA: 'Testemunha',
    REU: 'Réu',
  })[autor];
const FASE: Record<string, string> = {
  ABERTURA: 'Abertura da sessão',
  INQUIRICAO: 'Inquirição da testemunha',
  ACUSACAO: 'Debate da acusação',
  DEFESA: 'Debate da defesa (você)',
  QUESITOS: 'Votação dos quesitos',
  ENCERRADA: 'Sessão encerrada',
};
const INTERVENCAO = {
  PELA_ORDEM: 'pela ordem',
  PROTESTO_EM_ATA: 'protesto em ata',
  APARTE: 'aparte',
  INDEFERIMENTO: 'indeferimento',
};
const QUESITO = { materialidade: 'Materialidade', autoria: 'Autoria', absolve: 'O jurado absolve?' };

export function mmss(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** A conversa reservada inteira. Sem a cena, as perguntas já vêm respondidas. */
export function formatarConversa({ cena, perguntas }: CasePack['conversaComCliente']): string {
  return [
    ...cena.map((f) => `   ${f.quem === 'ADVOGADO' ? 'Você' : 'Cliente'}: ${f.texto}`),
    ...perguntas.flatMap((p) => [`   Você: ${p.pergunta}`, `   Cliente: ${p.resposta}`]),
  ].join('\n');
}

/** O terminal faz o papel do navegador: só mostra a projeção pública de cada evento. */
export function formatarEvento(ev: EventoInterno, estado: Estado, pessoas: ComCargo): string | null {
  const p: EventoPublico | null = projetarPublico(ev, estado);
  if (!p) return null;
  switch (p.tipo) {
    case 'SESSAO_INICIADA':
      return null;
    case 'FASE_INICIADA':
      return `\n══ ${FASE[p.fase] ?? p.fase}${p.prazoEm ? ` · ${mmss(p.prazoEm - p.em)}` : ''} ══`;
    case 'PALAVRA_CONCEDIDA':
      return null;
    case 'SEGMENTO_FALADO':
      return `[${p.seq}] ${nomeDoAutor(p.autor, pessoas)} (tom ${p.emocao}): ${p.texto}${p.destacar ? '  ★' : ''}`;
    case 'PERGUNTA_FEITA':
      return `[${p.seq}] Você (pergunta ${p.numero}): ${p.texto}`;
    case 'FALA_DO_ALUNO':
      return `[${p.seq}] Você: ${p.texto}`;
    case 'INTERVENCAO_PEDIDA':
      return `[${p.seq}] Você (${INTERVENCAO[p.intervencao]} sobre a linha ${p.linhaContestadaSeq}) · ${mmss(p.prazoFundamentacaoEm - p.em)} para explicar`;
    case 'INTERVENCAO_FUNDAMENTADA':
      return `[${p.seq}] Você (explicação do pedido ${p.intervencaoSeq}): ${p.transcricao}`;
    case 'FALA_PAUSADA':
      return '   … a fala da acusação está pausada';
    case 'FALA_RETOMADA':
      return '   … a acusação retoma a palavra';
    case 'FALA_CONCLUIDA':
      return `   … a acusação terminou: ${mmss(p.encerraEm - p.em)} para a última contestação`;
    case 'TEMPO_ESGOTADO':
      return `⏱  Tempo esgotado: ${FASE[p.fase] ?? p.fase}`;
    case 'INTERVENCAO_DECIDIDA':
      return `[${p.seq}] ${pessoas.juiz.cargo} (${p.decisao === 'DEFERIDA' ? 'deferida' : 'indeferida'}): ${p.fala}`;
    case 'PONTOS_CONCEDIDOS':
      return null;
    case 'VOTO_ABERTO':
      return `   ${QUESITO[p.quesito]} · cédula ${p.ordem}: ${p.voto === 'SIM' ? 'SIM' : 'NÃO'}`;
    case 'VEREDITO_PROFERIDO':
      return `\n⚖️  VEREDITO: réu ${p.veredito === 'ABSOLVIDO' ? 'ABSOLVIDO' : 'CONDENADO'}\n${p.quesitos
        .map(
          (q) =>
            `   ${QUESITO[q.quesito]}: ${q.resultado ? `${q.resultado === 'SIM' ? 'sim' : 'não'} (${q.placarAberto.SIM} x ${q.placarAberto.NAO} até o 4º voto)` : 'não chegou a ser votado'}`,
        )
        .join('\n')}`;
    case 'BASTIDORES_LIBERADOS':
      return `\nBastidores (não existe no júri real):\n${p.opinioes
        .map(
          (o) =>
            `   ${o.jurado}: ${o.opiniao}${o.pesouMais.length ? ` (pesaram as linhas ${o.pesouMais.join(', ')})` : ''}`,
        )
        .join('\n')}`;
  }
}

export function listarAutos(caso: CasePack, nivel: Nivel): string {
  const marcar = NIVEIS[nivel].autos === 'POUCOS_MARCADOS';
  return autosDoNivel(caso, nivel)
    .map((d) => `   ${d.id.padEnd(4)} ${marcar && d.importante ? '★ ' : '  '}${d.titulo}`)
    .join('\n');
}

export function formatarAvaliacao(a: AvaliacaoDaPartida, pontos: number): string {
  const r = a.dado.rubrica;
  const item = (nome: string, x: { nota: number | null; comentario: string }) =>
    `   ${nome.padEnd(18)} ${x.nota === null ? 'não avaliado' : `${x.nota}/25`}  ${x.comentario}`;
  return [
    `\nPontos pelo roteiro: ${pontos}`,
    'Rubrica do avaliador:',
    item('Argumentação', r.argumentacao),
    item('Uso das provas', r.usoDasProvas),
    item('Clareza e tempo', r.clarezaETempo),
    item('Intervenções', r.intervencoes),
    'Replay comentado:',
    ...a.dado.comentarios.map(
      (c) =>
        `   [${c.seq}] ${c.tipo === 'ACERTO' ? '✔' : c.tipo === 'PERDIDA' ? '!' : '·'} ${c.titulo}: ${c.texto}`,
    ),
    `Resumo: ${a.dado.resumo}`,
    'A nota mede a sua técnica. O veredito é dos jurados.',
  ].join('\n');
}
