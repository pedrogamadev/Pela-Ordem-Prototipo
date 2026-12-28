import type {
  CasePack,
  Comando,
  EventoInterno,
  MetricasFala,
  Nivel,
  TipoIntervencao,
} from '@pela-ordem/contracts';
import {
  classificarIntervencao,
  decide,
  type ErroDeRito,
  type Estado,
  estadoInicial,
  evolve,
  NIVEIS,
  type Resultado,
  RITO_PROTOTIPO,
} from '@pela-ordem/engine';
import { type AvaliacaoDaPartida, avaliarPartida } from '../agentes/avaliador.ts';
import { itensDoRoteiro } from '../agentes/contexto.ts';
import { decidirComoJuiz } from '../agentes/juiz.ts';
import { type VotacaoDosJurados, votarComoJurados } from '../agentes/jurados.ts';
import { falarComoPromotor } from '../agentes/promotor.ts';
import { responderComoTestemunha } from '../agentes/testemunha.ts';
import { ehFatal } from '../llm/erros.ts';
import type { LlmPorta } from '../llm/porta.ts';
import { duracaoDaFalaMs, inserirNaPosicaoPadrao, MontadorDeFala, type SegmentoFinal } from './marcadores.ts';
import { pausaReal, type Relogio } from './relogio.ts';

export type OpcoesPartida = {
  caso: CasePack;
  casoHash: string;
  nivel: Nivel;
  semente: number;
  sessaoId: string;
  llm: LlmPorta;
  relogio: Relogio;
  ritoVersao?: string;
  /** Chamado a cada evento novo na ata, na ordem. */
  aoEvento?: (ev: EventoInterno, estado: Estado) => void;
  /** Chamado quando um agente falha e a partida segue com uma saída de reserva. */
  aoAviso?: (mensagem: string) => void;
};

export type ResultadoPedido =
  | { ok: false; erro: ErroDeRito }
  | { ok: true; pedidoSeq: number; prazoFundamentacaoEm: number; decisao: Promise<void> };

/** Intervenção pedida e ainda sem decisão. */
type Pendencia = { cancelarPrazo: () => void; decisao: Promise<void>; resolver: () => void };

export const FALAS_DO_JUIZ = {
  semBase: 'Indefiro. A defesa não demonstrou distorção na fala da acusação. Prossiga a acusação.',
  pelaOrdemEmArmadilha:
    'Indefiro o pedido de pela ordem. Argumento vedado pela lei se impugna com protesto para que conste em ata. Prossiga a acusação.',
  protestoEmDistorcao:
    'Indefiro o protesto. Se a defesa aponta um fato distorcido, o caminho é a questão de ordem, com a correção do fato. Prossiga a acusação.',
  jaDecidida: 'Matéria já decidida. Prossiga a acusação.',
  juizIndisponivel: 'Registre-se a manifestação da defesa. Prossiga a acusação.',
};

export const RESPOSTA_DE_RESERVA_DA_TESTEMUNHA = 'Desculpe, doutor, não entendi a pergunta.';

/** Fecha a fala quando o stream do promotor cai depois de já ter começado. A ata não volta atrás. */
export const FRASE_DE_FECHAMENTO =
  'Por tudo isso, senhores jurados, o Ministério Público pede a condenação do réu.';

/**
 * Orquestrador em memória de uma partida. Decide quem fala e quando, chama os agentes e transforma o que
 * eles devolvem em comandos do sistema, que passam pelo mesmo `decide` do motor. A IA nunca escreve na ata.
 */
export class Partida {
  estado: Estado = estadoInicial();
  readonly ata: EventoInterno[] = [];
  readonly desvios: string[] = [];
  private esperandoRetomada: (() => void)[] = [];
  private readonly pendencias = new Map<number, Pendencia>();
  /** Orçamento esgotado, teto de chamadas ou abandono: a partida para com erro claro. */
  private erroFatal: Error | null = null;

  constructor(readonly opcoes: OpcoesPartida) {}

  get nivel(): Nivel {
    return this.opcoes.nivel;
  }

  comandar(cmd: Comando): Resultado<EventoInterno[], ErroDeRito> {
    const r = decide(this.estado, cmd, { agora: this.opcoes.relogio.agora() });
    if (!r.ok) return r;
    for (const ev of r.valor) {
      this.estado = evolve(this.estado, ev);
      this.ata.push(ev);
    }
    for (const ev of r.valor) this.reagir(ev);
    for (const ev of r.valor) this.opcoes.aoEvento?.(ev, this.estado);
    if (!this.estado.pausa && this.esperandoRetomada.length > 0) {
      const fila = this.esperandoRetomada;
      this.esperandoRetomada = [];
      for (const acordar of fila) acordar();
    }
    return r;
  }

  private exigir(cmd: Comando): EventoInterno[] {
    const r = this.comandar(cmd);
    if (!r.ok) throw new Error(`${cmd.tipo} recusado: ${r.erro.mensagem}`);
    return r.valor;
  }

  private aguardarRetomada(): Promise<void> {
    if (this.erroFatal) return Promise.reject(this.erroFatal);
    if (!this.estado.pausa) return Promise.resolve();
    return new Promise<void>((r) => this.esperandoRetomada.push(r)).then(() => {
      if (this.erroFatal) throw this.erroFatal;
    });
  }

  /** Para a partida: solta quem espera a retomada ou a decisão, para que ninguém fique travado. */
  private registrarFalha(e: unknown): void {
    this.erroFatal ??= e instanceof Error ? e : new Error(String(e));
    for (const p of this.pendencias.values()) {
      p.cancelarPrazo();
      p.resolver();
    }
    const fila = this.esperandoRetomada;
    this.esperandoRetomada = [];
    for (const acordar of fila) acordar();
  }

  /** Para a partida de fora: a acusação em curso termina com erro e nenhum prazo de explicação vence mais. */
  abandonar(): void {
    this.registrarFalha(new Error('partida abandonada'));
  }

  private falhar(e: Error): never {
    this.registrarFalha(e);
    throw e;
  }

  prazoVencido(): boolean {
    const { prazoEm, pausa } = this.estado;
    return prazoEm !== null && pausa === null && this.opcoes.relogio.agora() >= prazoEm;
  }

  /** Abertura roteirizada pelo caso: o juiz abre a sessão e passa a palavra à defesa para a inquirição. */
  iniciar(): void {
    const { caso, casoHash, nivel, semente } = this.opcoes;
    this.exigir({
      tipo: 'INICIAR_SESSAO',
      casoId: caso.ficha.id,
      casoVersao: caso.ficha.versao,
      casoHash,
      nivel,
      semente,
      ritoVersao: this.opcoes.ritoVersao ?? RITO_PROTOTIPO.versao,
    });
    for (const texto of caso.abertura) {
      this.exigir({
        tipo: 'REGISTRAR_SEGMENTO',
        autor: 'JUIZ',
        texto,
        emocao: 'neutro',
        alegacoes: [],
        destacar: false,
      });
    }
    this.exigir({ tipo: 'ENCERRAR_FALA', participante: 'JUIZ' });
  }

  /** A defesa pergunta; a testemunha (IA) responde; a resposta vira linha da ata. */
  async perguntar(texto: string, metricas?: MetricasFala): Promise<Resultado<EventoInterno[], ErroDeRito>> {
    const r = this.comandar({ tipo: 'PERGUNTAR', texto, ...(metricas ? { metricas } : {}) });
    if (!r.ok) return r;
    const testemunha = this.opcoes.caso.personagens.testemunhas[0];
    if (!testemunha) throw new Error('caso sem testemunha');
    let fala = RESPOSTA_DE_RESERVA_DA_TESTEMUNHA;
    let emocao: 'neutro' | 'nervoso' | 'irritado' | 'confiante' = 'nervoso';
    try {
      const resposta = await responderComoTestemunha(this.opcoes.llm, {
        caso: this.opcoes.caso,
        nivel: this.nivel,
        testemunhaId: testemunha.id,
        ata: this.ata,
        pergunta: texto,
        sessaoId: this.opcoes.sessaoId,
      });
      fala = resposta.dado.fala;
      emocao = resposta.dado.emocao;
    } catch (e) {
      if (ehFatal(e)) this.falhar(e);
      this.aviso(`testemunha indisponível: ${(e as Error).message}`);
    }
    return this.comandar({
      tipo: 'REGISTRAR_SEGMENTO',
      autor: 'TESTEMUNHA',
      texto: fala,
      emocao,
      alegacoes: [],
      destacar: false,
    });
  }

  encerrarInquiricao(): Resultado<EventoInterno[], ErroDeRito> {
    return this.comandar({ tipo: 'ENCERRAR_FALA', participante: 'DEFESA' });
  }

  /**
   * Fala da acusação: o promotor gera em stream, o orquestrador troca os marcadores e libera cada segmento
   * no ritmo do nível. Para quando o prazo vence ou quando, dita a última linha, a defesa já não contesta.
   * Intervenções pausam a liberação.
   */
  async acusacao(): Promise<void> {
    if (this.estado.fase !== 'ACUSACAO') throw new Error('a acusação não está em andamento');
    const correlacao = `${this.opcoes.sessaoId}:acusacao`;
    const montador = new MontadorDeFala(
      itensDoRoteiro(this.opcoes.caso, this.nivel, 'ACUSACAO'),
      NIVEIS[this.nivel].destacarLinhasPlantadas,
    );
    const ritmo = NIVEIS[this.nivel].palavrasPorMinuto;
    const fila: SegmentoFinal[] = [];
    let streamAcabou = false;
    let erroDoStream: unknown = null;
    const sinal: { acordar: (() => void) | null } = { acordar: null };

    const consumidor = (async () => {
      try {
        const stream = falarComoPromotor(this.opcoes.llm, {
          caso: this.opcoes.caso,
          nivel: this.nivel,
          ata: this.ata,
          sessaoId: this.opcoes.sessaoId,
          correlacao,
        });
        for await (const seg of stream) {
          fila.push(...montador.processar(seg));
          sinal.acordar?.();
          if (this.estado.fase !== 'ACUSACAO' || this.erroFatal) break;
        }
      } catch (e) {
        erroDoStream = e;
      } finally {
        streamAcabou = true;
        sinal.acordar?.();
      }
    })();

    let faltantesInseridos = false;
    while (this.estado.fase === 'ACUSACAO') {
      if (streamAcabou && !faltantesInseridos) {
        faltantesInseridos = true;
        if (ehFatal(erroDoStream)) this.falhar(erroDoStream);
        const faltam = montador.faltantes();
        if (faltam.length > 0) inserirNaPosicaoPadrao(fila, faltam);
        if (erroDoStream) {
          this.aviso(`fala da acusação interrompida: ${(erroDoStream as Error).message}`);
          this.opcoes.llm.anotar(correlacao, 'fala encerrada com a frase fixa de fechamento');
          fila.push({ texto: FRASE_DE_FECHAMENTO, emocao: 'confiante', alegacoes: [], destacar: false });
        }
      }
      const seg = fila.shift();
      if (!seg) {
        if (streamAcabou) break;
        // Espera o próximo segmento sem mexer no relógio do jogo, mas confere o prazo a cada 200 ms reais.
        await Promise.race([
          new Promise<void>((r) => {
            sinal.acordar = r;
          }),
          pausaReal(200),
        ]);
        sinal.acordar = null;
        if (this.prazoVencido()) break;
        continue;
      }
      await this.aguardarRetomada();
      if (this.prazoVencido()) break;
      const r = this.comandar({
        tipo: 'REGISTRAR_SEGMENTO',
        autor: 'PROMOTOR',
        texto: seg.texto,
        emocao: seg.emocao,
        alegacoes: seg.alegacoes,
        destacar: seg.destacar,
      });
      if (!r.ok) {
        if (r.erro.codigo === 'FALA_PAUSADA') {
          fila.unshift(seg);
          continue;
        }
        if (r.erro.codigo === 'PRAZO_ESGOTADO') break;
        this.desvios.push(`segmento recusado: ${r.erro.codigo}`);
        continue;
      }
      await this.opcoes.relogio.esperar(duracaoDaFalaMs(seg.texto, ritmo));
    }

    await this.encerrarAcusacao();
    await consumidor;
    for (const d of montador.desvios) {
      this.desvios.push(d);
      this.opcoes.llm.anotar(correlacao, d);
    }
  }

  /**
   * Depois da última linha, a defesa ainda tem alguns segundos para contestar. Uma intervenção pausa essa
   * contagem, e a decisão a reabre inteira. Com intervenção pendente, a fase não encerra.
   */
  private async encerrarAcusacao(): Promise<void> {
    const { relogio } = this.opcoes;
    while (this.estado.fase === 'ACUSACAO') {
      if (this.erroFatal) throw this.erroFatal;
      const { pausa, encerraEm } = this.estado;
      if (pausa) await this.aguardarRetomada();
      else if (this.prazoVencido()) this.exigir({ tipo: 'EXPIRAR_TEMPO', fase: 'ACUSACAO' });
      else if (encerraEm === null) this.exigir({ tipo: 'CONCLUIR_FALA', participante: 'ACUSACAO' });
      else if (relogio.agora() < encerraEm) await relogio.esperar(encerraEm - relogio.agora());
      else this.exigir({ tipo: 'ENCERRAR_FALA', participante: 'ACUSACAO' });
    }
  }

  /**
   * 1º passo da intervenção: pela ordem ou protesto em ata sobre uma linha da fala da acusação. O pedido
   * entra na ata na hora, pausa a fala e abre o prazo da fundamentação. `decisao` termina quando o juiz
   * decide, com a fundamentação ou com o prazo vencido.
   */
  pedirIntervencao(intervencao: TipoIntervencao, linhaContestadaSeq: number): ResultadoPedido {
    const r = this.comandar({ tipo: 'PEDIR_INTERVENCAO', intervencao, linhaContestadaSeq });
    if (!r.ok) return r;
    const pedido = r.valor[0];
    const pendencia = pedido && this.pendencias.get(pedido.seq);
    if (pedido?.tipo !== 'INTERVENCAO_PEDIDA' || !pendencia) throw new Error('intervenção sem pedido');
    return {
      ok: true,
      pedidoSeq: pedido.seq,
      prazoFundamentacaoEm: pedido.prazoFundamentacaoEm,
      decisao: pendencia.decisao,
    };
  }

  /** 2º passo: a explicação. Dispara a decisão do juiz, que chega depois, por evento. */
  fundamentarIntervencao(
    intervencaoSeq: number,
    transcricao: string,
    metricas?: MetricasFala,
  ): Resultado<EventoInterno[], ErroDeRito> {
    return this.comandar({
      tipo: 'FUNDAMENTAR_INTERVENCAO',
      intervencaoSeq,
      transcricao,
      ...(metricas ? { metricas } : {}),
    });
  }

  /** O que o orquestrador faz por causa de um evento, seja qual for o caminho por onde o comando entrou. */
  private reagir(ev: EventoInterno): void {
    switch (ev.tipo) {
      case 'INTERVENCAO_PEDIDA': {
        let resolver = () => {};
        const decisao = new Promise<void>((r) => {
          resolver = r;
        });
        this.pendencias.set(ev.seq, {
          cancelarPrazo: this.vigiarFundamentacao(ev.seq, ev.prazoFundamentacaoEm),
          decisao,
          resolver,
        });
        break;
      }
      case 'INTERVENCAO_FUNDAMENTADA':
        this.pendencias.get(ev.intervencaoSeq)?.cancelarPrazo();
        // Fora do comando em curso: a decisão nunca entra na ata antes da fundamentação ser publicada.
        Promise.resolve()
          .then(() => this.decidirIntervencao(ev.intervencaoSeq, ev.transcricao))
          .catch((e: unknown) => this.registrarFalha(e));
        break;
      case 'INTERVENCAO_DECIDIDA': {
        const pendencia = this.pendencias.get(ev.intervencaoSeq);
        this.pendencias.delete(ev.intervencaoSeq);
        pendencia?.cancelarPrazo();
        pendencia?.resolver();
        break;
      }
    }
  }

  /** Agenda o vencimento do prazo no relógio do jogo. Devolve como cancelar. */
  private vigiarFundamentacao(intervencaoSeq: number, prazoEm: number): () => void {
    const { relogio } = this.opcoes;
    let cancelar = () => {};
    const agendar = () => {
      cancelar = relogio.agendar(prazoEm, () => {
        try {
          const r = this.comandar({ tipo: 'EXPIRAR_FUNDAMENTACAO', intervencaoSeq });
          // O temporizador do sistema pode acordar um pouco antes da hora.
          if (!r.ok && r.erro.codigo === 'PRAZO_EM_CURSO') agendar();
        } catch (e) {
          this.registrarFalha(e);
        }
      });
    };
    agendar();
    return () => cancelar();
  }

  /**
   * A decisão do juiz. Linha verdadeira e instrumento errado são decididos pelo código. Só a correção de um
   * fato distorcido vai para o juiz (IA).
   */
  private async decidirIntervencao(pedidoSeq: number, transcricao: string): Promise<void> {
    const linhaSeq = this.estado.intervencoes[pedidoSeq]?.linhaContestadaSeq;
    const c = classificarIntervencao(this.estado, pedidoSeq);
    const base = { tipo: 'REGISTRAR_DECISAO' as const, intervencaoSeq: pedidoSeq };
    let cmd: Comando;
    switch (c.tipo) {
      case 'SEM_BASE':
        cmd = {
          ...base,
          decisao: 'INDEFERIDA',
          fala: FALAS_DO_JUIZ.semBase,
          correcaoCerta: null,
          motivo: c.motivo,
          avaliadoPor: 'CODIGO',
        };
        break;
      case 'INSTRUMENTO_ERRADO':
        cmd = {
          ...base,
          decisao: 'INDEFERIDA',
          fala:
            c.esperado === 'PELA_ORDEM'
              ? FALAS_DO_JUIZ.protestoEmDistorcao
              : FALAS_DO_JUIZ.pelaOrdemEmArmadilha,
          correcaoCerta: null,
          motivo: c.motivo,
          avaliadoPor: 'CODIGO',
        };
        break;
      case 'JA_PONTUADA':
        cmd = {
          ...base,
          decisao: 'INDEFERIDA',
          fala: FALAS_DO_JUIZ.jaDecidida,
          correcaoCerta: null,
          motivo: c.motivo,
          avaliadoPor: 'CODIGO',
        };
        break;
      case 'PROTESTO_EM_ARMADILHA': {
        const item = this.opcoes.caso.roteiro.find((i) => i.id === c.armadilhaId);
        const lei = item?.baseLegal ? ` (${item.baseLegal})` : '';
        cmd = {
          ...base,
          decisao: 'DEFERIDA',
          fala: `Defiro. Conste em ata o protesto da defesa. Esse argumento é vedado diante dos jurados${lei}, e os senhores jurados devem desconsiderá-lo. Prossiga a acusação.`,
          correcaoCerta: null,
          motivo: 'Protesto contra argumento proibido plantado no roteiro.',
          avaliadoPor: 'CODIGO',
        };
        break;
      }
      case 'PELA_ORDEM_EM_DISTORCAO': {
        const linha = this.ata.find((e) => e.seq === linhaSeq);
        try {
          const r = await decidirComoJuiz(this.opcoes.llm, {
            caso: this.opcoes.caso,
            nivel: this.nivel,
            linhaContestada: linha?.tipo === 'SEGMENTO_FALADO' ? linha.texto : '',
            fatoIds: c.fatoIds,
            explicacao: transcricao,
            sessaoId: this.opcoes.sessaoId,
            correlacao: `${this.opcoes.sessaoId}:juiz:${pedidoSeq}`,
          });
          cmd = { ...base, ...r.dado, avaliadoPor: 'JUIZ_IA' };
        } catch (e) {
          if (ehFatal(e)) this.falhar(e);
          this.aviso(`juiz indisponível: ${(e as Error).message}`);
          cmd = {
            ...base,
            decisao: 'DEFERIDA',
            fala: FALAS_DO_JUIZ.juizIndisponivel,
            correcaoCerta: null,
            // O motivo vai para o aluno depois do veredito: o detalhe do erro fica só no aviso.
            motivo: 'O juiz (IA) não respondeu. A manifestação foi registrada sem avaliação.',
            avaliadoPor: 'CODIGO',
          };
        }
        break;
      }
    }
    this.exigir(cmd);
  }

  falar(texto: string, metricas?: MetricasFala): Resultado<EventoInterno[], ErroDeRito> {
    return this.comandar({ tipo: 'FALAR', texto, ...(metricas ? { metricas } : {}) });
  }

  encerrarDefesa(): Resultado<EventoInterno[], ErroDeRito> {
    return this.comandar({ tipo: 'ENCERRAR_FALA', participante: 'DEFESA' });
  }

  /** Se o prazo da fase atual venceu, registra o tempo esgotado e passa adiante. */
  expirarSeVencido(): boolean {
    if (!this.estado.fase || !this.prazoVencido()) return false;
    return this.comandar({ tipo: 'EXPIRAR_TEMPO', fase: this.estado.fase }).ok;
  }

  /** Os 7 jurados votam numa chamada; o motor apura. */
  async quesitos(): Promise<VotacaoDosJurados> {
    if (this.estado.fase !== 'QUESITOS') throw new Error('não é hora dos quesitos');
    const votacao = await votarComoJurados(this.opcoes.llm, {
      caso: this.opcoes.caso,
      nivel: this.nivel,
      ata: this.ata,
      sessaoId: this.opcoes.sessaoId,
    });
    this.exigir({ tipo: 'REGISTRAR_VOTOS', votos: votacao.dado });
    return votacao;
  }

  async avaliar(): Promise<AvaliacaoDaPartida> {
    if (!this.estado.veredito) throw new Error('a avaliação vem depois do veredito');
    return avaliarPartida(this.opcoes.llm, {
      caso: this.opcoes.caso,
      nivel: this.nivel,
      ata: this.ata,
      sessaoId: this.opcoes.sessaoId,
    });
  }

  private aviso(mensagem: string): void {
    this.desvios.push(mensagem);
    this.opcoes.aoAviso?.(mensagem);
  }
}
