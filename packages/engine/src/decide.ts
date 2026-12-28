import {
  type Comando,
  type EventoInterno,
  type EventoNovo,
  JURADOS,
  type Participante,
} from '@pela-ordem/contracts';
import type { Estado, IntervencaoRegistrada } from './estado.ts';
import { evolve } from './evolve.ts';
import { classificarIntervencao, FALA_SEM_FUNDAMENTACAO } from './intervencao.ts';
import { NIVEIS } from './niveis.ts';
import { PONTOS } from './pontos.ts';
import { apurarQuesitos } from './quesitos.ts';
import type { FaseRito, Rito } from './rito-juri.ts';
import { RITOS } from './rito-prototipo.ts';

export type ErroDeRito = { codigo: string; mensagem: string };
export type Resultado<T, E> = { ok: true; valor: T } | { ok: false; erro: E };

const erro = (codigo: string, mensagem: string): Resultado<never, ErroDeRito> => ({
  ok: false,
  erro: { codigo, mensagem },
});

export function ritoDa(estado: Estado): Rito | null {
  const versao = estado.sessao?.ritoVersao;
  return versao ? (RITOS[versao] ?? null) : null;
}

function faseAtual(estado: Estado, rito: Rito): FaseRito | undefined {
  return rito.fases.find((f) => f.id === estado.fase);
}

/** Próxima fase ligada do rito. Fase opcional não abre sozinha; fase condicional só se a outra aconteceu. */
function proximaFase(estado: Estado, rito: Rito): FaseRito | null {
  const i = rito.fases.findIndex((f) => f.id === estado.fase);
  for (const f of rito.fases.slice(i + 1)) {
    if (!f.ligada || f.opcional) continue;
    if (f.somenteSeHouve && !estado.fasesOcorridas.includes(f.somenteSeHouve)) continue;
    return f;
  }
  return null;
}

/** Intervenção só vale quando a palavra é do outro lado e a fase permite. */
export function podeIntervir(
  estado: Estado,
  rito: Rito,
  tipo: Comando & { tipo: 'PEDIR_INTERVENCAO' },
): ErroDeRito | null {
  const fase = faseAtual(estado, rito);
  if (!fase) return { codigo: 'SEM_FASE', mensagem: 'Nenhuma fase em andamento.' };
  if (estado.comAPalavra === 'DEFESA') {
    return {
      codigo: 'PROPRIA_FALA',
      mensagem: 'Na própria fala não existe pela ordem: corrija no seu discurso.',
    };
  }
  if (estado.comAPalavra !== 'ACUSACAO' || !fase.quemFala.includes('ACUSACAO')) {
    return { codigo: 'FORA_DO_MOMENTO', mensagem: 'Só dá para intervir durante a fala da acusação.' };
  }
  if (!fase.intervencoesContraOOutroLado.includes(tipo.intervencao)) {
    return { codigo: 'INTERVENCAO_NAO_CABE', mensagem: `${tipo.intervencao} não cabe nesta fase.` };
  }
  if (rito.intervencoesDesligadas.includes(tipo.intervencao)) {
    return {
      codigo: 'INTERVENCAO_DESLIGADA',
      mensagem: `${tipo.intervencao} ainda não existe no protótipo.`,
    };
  }
  return null;
}

/** Eventos de abertura de uma fase: o prazo começa a correr agora e a palavra vai para quem fala primeiro. */
function abrirFase(fase: FaseRito | null, agora: number): EventoNovo[] {
  if (!fase) return [{ tipo: 'FASE_INICIADA', fase: 'ENCERRADA', prazoEm: null }];
  const eventos: EventoNovo[] = [
    { tipo: 'FASE_INICIADA', fase: fase.id, prazoEm: fase.minutos ? agora + fase.minutos * 60_000 : null },
  ];
  const primeiro = fase.quemFala[0];
  if (primeiro) eventos.push({ tipo: 'PALAVRA_CONCEDIDA', participante: primeiro });
  return eventos;
}

function numerar(estado: Estado, novos: EventoNovo[], agora: number): EventoInterno[] {
  return novos.map((ev, i) => ({ ...ev, seq: estado.ultimoSeq + i + 1, em: agora }) as EventoInterno);
}

function prazoVencido(estado: Estado, agora: number): boolean {
  return estado.prazoEm !== null && estado.pausa === null && agora >= estado.prazoEm;
}

/** Abre a contagem para a última contestação. O prazo da fase continua sendo o limite. */
function concluirFala(
  rito: Rito,
  participante: Participante,
  prazoEm: number | null,
  agora: number,
): EventoNovo {
  const fimDaJanela = agora + rito.segundosParaUltimaContestacao * 1_000;
  return { tipo: 'FALA_CONCLUIDA', participante, encerraEm: Math.min(fimDaJanela, prazoEm ?? fimDaJanela) };
}

/**
 * Devolve a palavra à acusação. A pausa não come o tempo de quem tinha a palavra. Se a fala já tinha
 * terminado, a contagem para a última contestação recomeça inteira.
 */
function retomarFala(estado: Estado, rito: Rito, agora: number): EventoNovo[] {
  const prazoEm =
    estado.prazoEm === null || !estado.pausa ? estado.prazoEm : estado.prazoEm + (agora - estado.pausa.desde);
  const retomada: EventoNovo = { tipo: 'FALA_RETOMADA', participante: 'ACUSACAO', prazoEm };
  return estado.encerraEm === null ? [retomada] : [retomada, concluirFala(rito, 'ACUSACAO', prazoEm, agora)];
}

/** A intervenção que está pausando a fala, se for a do número pedido. */
function intervencaoPendente(estado: Estado, seq: number): IntervencaoRegistrada | null {
  const intervencao = estado.intervencoes[seq];
  if (!intervencao || intervencao.decidida || estado.pausa?.intervencaoSeq !== seq) return null;
  return intervencao;
}

const semPendencia = () => erro('SEM_INTERVENCAO_PENDENTE', 'Não há intervenção pendente com esse número.');

/** Recebe um comando e devolve os eventos que ele gera, ou o motivo de o rito não permitir. */
export function decide(
  estado: Estado,
  cmd: Comando,
  ctx: { agora: number },
): Resultado<EventoInterno[], ErroDeRito> {
  const r = decidirSemNumerar(estado, cmd, ctx.agora);
  return r.ok ? { ok: true, valor: numerar(estado, r.valor, ctx.agora) } : r;
}

function decidirSemNumerar(estado: Estado, cmd: Comando, agora: number): Resultado<EventoNovo[], ErroDeRito> {
  if (cmd.tipo === 'INICIAR_SESSAO') {
    if (estado.status !== 'NAO_INICIADA') return erro('JA_INICIADA', 'A sessão já começou.');
    const rito = RITOS[cmd.ritoVersao];
    if (!rito) return erro('RITO_DESCONHECIDO', `Rito ${cmd.ritoVersao} não existe.`);
    const { tipo: _t, comandoId: _c, ...dados } = cmd;
    const primeira = rito.fases.find((f) => f.ligada) ?? null;
    return { ok: true, valor: [{ tipo: 'SESSAO_INICIADA', ...dados }, ...abrirFase(primeira, agora)] };
  }

  const rito = ritoDa(estado);
  if (!rito || estado.status !== 'EM_ANDAMENTO') return erro('SESSAO_INATIVA', 'Não há sessão em andamento.');
  const fase = faseAtual(estado, rito);

  switch (cmd.tipo) {
    case 'PERGUNTAR': {
      if (estado.fase !== 'INQUIRICAO') return erro('FORA_DA_INQUIRICAO', 'Perguntas só na inquirição.');
      if (estado.comAPalavra !== 'DEFESA')
        return erro('AGUARDE_RESPOSTA', 'A testemunha ainda está respondendo.');
      const max = fase?.maxPerguntas ?? Number.POSITIVE_INFINITY;
      if (estado.perguntas >= max) return erro('LIMITE_DE_PERGUNTAS', `A defesa já fez ${max} perguntas.`);
      return {
        ok: true,
        valor: [
          {
            tipo: 'PERGUNTA_FEITA',
            numero: estado.perguntas + 1,
            texto: cmd.texto,
            ...(cmd.metricas ? { metricas: cmd.metricas } : {}),
          },
          { tipo: 'PALAVRA_CONCEDIDA', participante: 'TESTEMUNHA' },
        ],
      };
    }

    case 'REGISTRAR_SEGMENTO': {
      const segmento: EventoNovo = {
        tipo: 'SEGMENTO_FALADO',
        autor: cmd.autor,
        texto: cmd.texto,
        emocao: cmd.emocao,
        alegacoes: cmd.alegacoes,
        destacar: cmd.destacar,
      };
      if (cmd.autor === 'JUIZ') {
        if (estado.comAPalavra !== 'JUIZ')
          return erro('JUIZ_SEM_PALAVRA', 'O juiz só fala livre na abertura.');
        return { ok: true, valor: [segmento] };
      }
      if (cmd.autor === 'TESTEMUNHA') {
        if (estado.fase !== 'INQUIRICAO' || estado.comAPalavra !== 'TESTEMUNHA') {
          return erro('TESTEMUNHA_SEM_PALAVRA', 'A testemunha só responde a uma pergunta.');
        }
        const max = fase?.maxPerguntas ?? Number.POSITIVE_INFINITY;
        const acabou = estado.perguntas >= max;
        return {
          ok: true,
          valor: acabou
            ? [segmento, ...abrirFase(proximaFase(estado, rito), agora)]
            : [segmento, { tipo: 'PALAVRA_CONCEDIDA', participante: 'DEFESA' }],
        };
      }
      if (cmd.autor === 'PROMOTOR') {
        if (estado.comAPalavra !== 'ACUSACAO')
          return erro('PROMOTOR_SEM_PALAVRA', 'A palavra não é da acusação.');
        if (estado.pausa) return erro('FALA_PAUSADA', 'A fala está pausada por uma intervenção.');
        if (estado.encerraEm !== null) return erro('FALA_JA_CONCLUIDA', 'A acusação já terminou a fala.');
        if (prazoVencido(estado, agora)) return erro('PRAZO_ESGOTADO', 'O tempo da acusação acabou.');
        return { ok: true, valor: [segmento] };
      }
      return erro('AUTOR_INVALIDO', `${cmd.autor} não fala por segmento.`);
    }

    case 'PEDIR_INTERVENCAO': {
      const impedimento = podeIntervir(estado, rito, cmd);
      if (impedimento) return { ok: false, erro: impedimento };
      if (estado.pausa) return erro('INTERVENCAO_PENDENTE', 'Aguarde o juiz decidir a intervenção anterior.');
      if (prazoVencido(estado, agora)) return erro('PRAZO_ESGOTADO', 'O tempo da acusação acabou.');
      const linha = estado.linhas[cmd.linhaContestadaSeq];
      if (linha?.autor !== 'PROMOTOR' || linha.fase !== estado.fase) {
        return erro('LINHA_INVALIDA', 'Só dá para contestar uma linha da fala atual da acusação.');
      }
      const jaContestada = Object.values(estado.intervencoes).some(
        (i) => i.linhaContestadaSeq === cmd.linhaContestadaSeq && i.intervencao === cmd.intervencao,
      );
      if (jaContestada)
        return erro('LINHA_JA_CONTESTADA', 'Esta linha já foi contestada com esse instrumento.');
      const { segundosParaFundamentar } = NIVEIS[estado.sessao?.nivel ?? 'MEDIO'];
      return {
        ok: true,
        valor: [
          {
            tipo: 'INTERVENCAO_PEDIDA',
            intervencao: cmd.intervencao,
            linhaContestadaSeq: cmd.linhaContestadaSeq,
            prazoFundamentacaoEm: agora + segundosParaFundamentar * 1_000,
          },
          { tipo: 'FALA_PAUSADA', participante: 'ACUSACAO' },
        ],
      };
    }

    case 'FUNDAMENTAR_INTERVENCAO': {
      const registrada = estado.intervencoes[cmd.intervencaoSeq];
      // Antes da pendência: quem explica tarde recebe o motivo certo, mesmo com o indeferimento já na ata.
      if (registrada && !registrada.fundamentada && agora >= registrada.prazoFundamentacaoEm)
        return erro('PRAZO_DA_FUNDAMENTACAO_ESGOTADO', 'O prazo para fundamentar a intervenção acabou.');
      const intervencao = intervencaoPendente(estado, cmd.intervencaoSeq);
      if (!intervencao) return semPendencia();
      if (intervencao.fundamentada)
        return erro('JA_FUNDAMENTADA', 'Esta intervenção já foi fundamentada. Aguarde o juiz.');
      return {
        ok: true,
        valor: [
          {
            tipo: 'INTERVENCAO_FUNDAMENTADA',
            intervencaoSeq: cmd.intervencaoSeq,
            transcricao: cmd.transcricao,
            ...(cmd.metricas ? { metricas: cmd.metricas } : {}),
          },
        ],
      };
    }

    case 'EXPIRAR_FUNDAMENTACAO': {
      const intervencao = intervencaoPendente(estado, cmd.intervencaoSeq);
      if (!intervencao) return semPendencia();
      if (intervencao.fundamentada)
        return erro('JA_FUNDAMENTADA', 'A defesa já fundamentou: falta a decisão do juiz.');
      if (agora < intervencao.prazoFundamentacaoEm)
        return erro('PRAZO_EM_CURSO', 'A defesa ainda tem tempo para fundamentar.');
      return {
        ok: true,
        valor: [
          {
            tipo: 'INTERVENCAO_DECIDIDA',
            intervencaoSeq: cmd.intervencaoSeq,
            decisao: 'INDEFERIDA',
            fala: FALA_SEM_FUNDAMENTACAO,
            correcaoCerta: null,
            motivo: 'O prazo da fundamentação venceu sem explicação da defesa.',
            avaliadoPor: 'CODIGO',
          },
          ...retomarFala(estado, rito, agora),
        ],
      };
    }

    case 'REGISTRAR_DECISAO': {
      const intervencao = intervencaoPendente(estado, cmd.intervencaoSeq);
      if (!intervencao) return semPendencia();
      if (!intervencao.fundamentada && agora < intervencao.prazoFundamentacaoEm)
        return erro('AGUARDE_FUNDAMENTACAO', 'O juiz só decide depois da fundamentação ou do prazo dela.');
      const valor: EventoNovo[] = [
        {
          tipo: 'INTERVENCAO_DECIDIDA',
          intervencaoSeq: cmd.intervencaoSeq,
          decisao: cmd.decisao,
          fala: cmd.fala,
          correcaoCerta: cmd.correcaoCerta,
          motivo: cmd.motivo,
          avaliadoPor: cmd.avaliadoPor,
        },
      ];
      // Pontos: só o que o roteiro plantado confirma, e só com fundamentação. A IA nunca tira ponto.
      const c = classificarIntervencao(estado, cmd.intervencaoSeq);
      const pontua =
        intervencao.fundamentada &&
        cmd.decisao === 'DEFERIDA' &&
        ((c.tipo === 'PELA_ORDEM_EM_DISTORCAO' && cmd.correcaoCerta === true) ||
          c.tipo === 'PROTESTO_EM_ARMADILHA');
      if (pontua && (c.tipo === 'PELA_ORDEM_EM_DISTORCAO' || c.tipo === 'PROTESTO_EM_ARMADILHA')) {
        valor.push({
          tipo: 'PONTOS_CONCEDIDOS',
          intervencaoSeq: cmd.intervencaoSeq,
          regra: c.regra,
          pontos: PONTOS[c.regra],
          armadilhaId: c.armadilhaId,
        });
      }
      valor.push(...retomarFala(estado, rito, agora));
      return { ok: true, valor };
    }

    case 'FALAR': {
      if (
        estado.comAPalavra !== 'DEFESA' ||
        !fase?.quemFala.includes('DEFESA') ||
        estado.fase === 'INQUIRICAO'
      ) {
        return erro('DEFESA_SEM_PALAVRA', 'A palavra não é da defesa.');
      }
      if (prazoVencido(estado, agora)) return erro('PRAZO_ESGOTADO', 'O tempo da defesa acabou.');
      return {
        ok: true,
        valor: [
          { tipo: 'FALA_DO_ALUNO', texto: cmd.texto, ...(cmd.metricas ? { metricas: cmd.metricas } : {}) },
        ],
      };
    }

    case 'ENCERRAR_FALA': {
      if (estado.comAPalavra !== cmd.participante) {
        return erro('SEM_PALAVRA', `${cmd.participante} não está com a palavra.`);
      }
      if (estado.pausa) return erro('FALA_PAUSADA', 'Há uma intervenção pendente.');
      return { ok: true, valor: abrirFase(proximaFase(estado, rito), agora) };
    }

    case 'CONCLUIR_FALA': {
      if (estado.comAPalavra !== cmd.participante)
        return erro('SEM_PALAVRA', `${cmd.participante} não está com a palavra.`);
      if (estado.pausa) return erro('FALA_PAUSADA', 'Há uma intervenção pendente.');
      if (estado.encerraEm !== null) return erro('FALA_JA_CONCLUIDA', 'Essa fala já terminou.');
      if (prazoVencido(estado, agora)) return erro('PRAZO_ESGOTADO', 'O tempo desta fala acabou.');
      return { ok: true, valor: [concluirFala(rito, cmd.participante, estado.prazoEm, agora)] };
    }

    case 'EXPIRAR_TEMPO': {
      if (estado.fase !== cmd.fase) return erro('FASE_JA_ENCERRADA', 'Essa fase já acabou.');
      if (estado.prazoEm === null) return erro('FASE_SEM_PRAZO', 'Essa fase não tem cronômetro.');
      if (estado.pausa) return erro('FALA_PAUSADA', 'O prazo está suspenso durante a intervenção.');
      if (agora < estado.prazoEm) return erro('PRAZO_EM_CURSO', 'Ainda há tempo nesta fase.');
      return {
        ok: true,
        valor: [{ tipo: 'TEMPO_ESGOTADO', fase: cmd.fase }, ...abrirFase(proximaFase(estado, rito), agora)],
      };
    }

    case 'REGISTRAR_VOTOS': {
      if (estado.fase !== 'QUESITOS') return erro('FORA_DOS_QUESITOS', 'Votos só na fase de quesitos.');
      if (estado.votos) return erro('VOTOS_JA_REGISTRADOS', 'Os votos já foram registrados.');
      const semente = estado.sessao?.semente ?? 0;
      const apuracao = apurarQuesitos(cmd.votos, semente, rito.votosParaEncerrarQuesito);
      const valor: EventoNovo[] = [{ tipo: 'VOTOS_REGISTRADOS', votos: cmd.votos }];
      for (const q of apuracao.quesitos) {
        q.abertos.forEach((a, i) => {
          valor.push({ tipo: 'VOTO_ABERTO', quesito: q.quesito, ordem: i + 1, voto: a.voto });
        });
      }
      const resumo = (['materialidade', 'autoria', 'absolve'] as const).map((quesito) => {
        const q = apuracao.quesitos.find((x) => x.quesito === quesito);
        const placarAberto = { SIM: 0, NAO: 0 };
        for (const a of q?.abertos ?? []) placarAberto[a.voto]++;
        return { quesito, resultado: q?.resultado ?? null, placarAberto };
      });
      valor.push({ tipo: 'VEREDITO_PROFERIDO', veredito: apuracao.veredito, quesitos: resumo });
      valor.push({
        tipo: 'BASTIDORES_LIBERADOS',
        opinioes: JURADOS.map((j) => ({
          jurado: j,
          opiniao: cmd.votos[j].opiniao,
          pesouMais: cmd.votos[j].pesouMais,
        })),
      });
      valor.push({ tipo: 'FASE_INICIADA', fase: 'ENCERRADA', prazoEm: null });
      return { ok: true, valor };
    }
  }
}

/** Atalho para testes, scripts e replay: aplica um comando e devolve o estado novo. */
export function aplicar(
  estado: Estado,
  cmd: Comando,
  agora: number,
): Resultado<{ estado: Estado; eventos: EventoInterno[] }, ErroDeRito> {
  const r = decide(estado, cmd, { agora });
  if (!r.ok) return r;
  return { ok: true, valor: { estado: r.valor.reduce(evolve, estado), eventos: r.valor } };
}
