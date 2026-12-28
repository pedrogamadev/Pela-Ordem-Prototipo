import type { ComandoDoAluno, MetricasFala } from '@pela-ordem/contracts';
import type { Estado } from '@pela-ordem/engine';
import { type HoraRecebida, horaDoJogo, type Relogios } from './cronometro.ts';

/** Omit em união perde os campos de cada comando; este distribui. */
type SemId<C> = C extends unknown ? Omit<C, 'comandoId'> : never;
export type ComandoDaTela = SemId<ComandoDoAluno>;

/** O campo em que o aluno pode escrever agora. A chave muda quando o campo passa a ser outro. */
export type Campo =
  | { tipo: 'PERGUNTA'; chave: string; prazoEm: null }
  | { tipo: 'EXPLICACAO'; chave: string; prazoEm: number; intervencaoSeq: number }
  | { tipo: 'DEFESA'; chave: string; prazoEm: number | null };

/** Texto que ficou para trás quando o campo fechou. */
export type NaoEnviado = { chave: string; tipo: Campo['tipo']; texto: string };

export function campoAberto(estado: Estado): Campo | null {
  if (estado.pausa) {
    const pedido = estado.intervencoes[estado.pausa.intervencaoSeq];
    if (!pedido || pedido.fundamentada || pedido.decidida) return null;
    const { seq: intervencaoSeq, prazoFundamentacaoEm: prazoEm } = pedido;
    return { tipo: 'EXPLICACAO', chave: `EXPLICACAO:${intervencaoSeq}`, prazoEm, intervencaoSeq };
  }
  if (estado.fase === 'INQUIRICAO') return { tipo: 'PERGUNTA', chave: 'PERGUNTA', prazoEm: null };
  if (estado.fase === 'DEFESA' && estado.comAPalavra === 'DEFESA')
    return { tipo: 'DEFESA', chave: 'DEFESA', prazoEm: estado.prazoEm };
  return null;
}

/** O mesmo que o terminal envia para texto digitado. */
const metricasDoTexto = (texto: string): MetricasFala => ({
  origem: 'TEXTO',
  duracaoMs: 0,
  palavras: texto.split(/\s+/).length,
  editadoDepois: false,
});

export function comandoDoCampo(campo: Campo, texto: string): ComandoDaTela {
  const metricas = metricasDoTexto(texto);
  switch (campo.tipo) {
    case 'PERGUNTA':
      return { tipo: 'PERGUNTAR', texto, metricas };
    case 'EXPLICACAO':
      return {
        tipo: 'FUNDAMENTAR_INTERVENCAO',
        intervencaoSeq: campo.intervencaoSeq,
        transcricao: texto,
        metricas,
      };
    case 'DEFESA':
      return { tipo: 'FALAR', texto, metricas };
  }
}

/** Tempo de verdade, e não de jogo: é o que a rede e o temporizador do navegador podem atrasar. */
export const ANTECEDENCIA_DO_ENVIO_MS = 1_500;

/** Quanto esperar, no relógio de parede, até enviar sozinho o que estiver no campo. */
export function esperaAteOEnvio(prazoEm: number, hora: HoraRecebida, agoraLocal: number): number {
  const ateOPrazo = (prazoEm - horaDoJogo(hora, agoraLocal)) / hora.velocidade;
  return Math.max(0, ateOPrazo - ANTECEDENCIA_DO_ENVIO_MS);
}

const AVISO_DO_ENVIO_MS = 30_000;

/** Últimos segundos da defesa, no cronômetro do jogo: hora de avisar que o texto vai sozinho. */
export const envioProximo = (estado: Estado, { fase }: Relogios): boolean =>
  estado.fase === 'DEFESA' && fase !== null && fase.restanteMs <= AVISO_DO_ENVIO_MS;

/** Tira do começo o que já foi enviado. Quem continuou digitando durante o envio não perde o resto. */
export const semOEnviado = (texto: string, enviado: string | null): string =>
  enviado !== null && texto.startsWith(enviado) ? texto.slice(enviado.length).trimStart() : texto;
