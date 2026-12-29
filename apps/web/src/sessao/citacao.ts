import type { DocumentoDoAluno } from '@pela-ordem/contracts';
import { dataBr } from '../lib/formato.ts';
import type { Acoes } from './acoes.ts';

/** Título completo e data: é por eles que a testemunha e o juiz reconhecem a prova. */
export function textoDaCitacao(
  { titulo, dataDocumento }: Pick<DocumentoDoAluno, 'titulo' | 'dataDocumento'>,
  trecho: string,
): string {
  const frase = trecho.replace(/;$/, '');
  const ponto = /[.!?]$/.test(frase) ? '' : '.';
  return `Nos autos, ${titulo}, de ${dataBr(dataDocumento)}: “${frase}”${ponto}`;
}

/** No fim do que já está escrito, sem apagar nada, com o espaço para a pessoa continuar a frase. */
export const juntarAoRascunho = (rascunho: string, citacao: string): string =>
  `${rascunho}${rascunho === '' || /\s$/.test(rascunho) ? '' : ' '}${citacao} `;

/** O nome do botão de citar e, quando não há campo aberto para escrever, por quê. A regra é a do campo. */
export function ondeCitar(
  { perguntar, explicar, falar, contestar }: Acoes,
  noLimite: boolean,
): { rotulo: string; bloqueio: string | null } {
  const bloqueio = noLimite ? 'O tempo acabou.' : null;
  if (perguntar) return { rotulo: 'Citar na pergunta', bloqueio };
  if (explicar !== null) return { rotulo: 'Citar na explicação', bloqueio };
  if (falar) return { rotulo: 'Citar na defesa', bloqueio };
  return {
    rotulo: 'Citar',
    bloqueio:
      Object.keys(contestar).length > 0
        ? 'Para citar, conteste antes uma linha do promotor.'
        : 'Dá para citar quando for a sua vez.',
  };
}
