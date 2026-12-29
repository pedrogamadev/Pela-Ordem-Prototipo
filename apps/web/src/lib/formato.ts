import type { Emocao, FaseId, Nivel, Quesito, SimNao, TipoIntervencao } from '@pela-ordem/contracts';

export const NOME_DO_NIVEL: Record<Nivel, string> = { FACIL: 'Fácil', MEDIO: 'Médio', DIFICIL: 'Difícil' };

export const NOME_DA_FASE: Record<FaseId, string> = {
  ABERTURA: 'Abertura',
  INQUIRICAO: 'Inquirição',
  INTERROGATORIO: 'Interrogatório',
  ACUSACAO: 'Acusação',
  DEFESA: 'Defesa',
  REPLICA: 'Réplica',
  TREPLICA: 'Tréplica',
  QUESITOS: 'Votação',
  ENCERRADA: 'Encerrada',
};

export const NOME_DO_INSTRUMENTO: Record<TipoIntervencao, string> = {
  PELA_ORDEM: 'Pela ordem',
  PROTESTO_EM_ATA: 'Protesto',
  APARTE: 'Aparte',
  INDEFERIMENTO: 'Indeferimento',
};

export const NOME_DA_EMOCAO: Record<Emocao, string> = {
  neutro: 'neutro',
  nervoso: 'nervoso',
  irritado: 'irritado',
  confiante: 'confiante',
};

export const QUESITOS: { id: Quesito; pergunta: string }[] = [
  { id: 'materialidade', pergunta: 'A vítima morreu por causa do ferimento descrito? (materialidade)' },
  { id: 'autoria', pergunta: 'Foi o réu quem causou esse ferimento? (autoria)' },
  { id: 'absolve', pergunta: 'O jurado absolve o acusado?' },
];

export const simNao = (v: SimNao) => (v === 'SIM' ? 'Sim' : 'Não');

/** "01-bar-da-esquina" vira "Caso 01". */
export const numeroDoCaso = (id: string) => `Caso ${id.split('-')[0]}`;

export const dataBr = (iso: string) => iso.split('-').reverse().join('/');

/** "2026-03-14" vira "14 de março de 2026". */
export const dataPorExtenso = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('pt-BR', { dateStyle: 'long', timeZone: 'UTC' });

/** Arredonda para cima: "00:00" só aparece quando o tempo acabou. */
export function mmss(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export const horaDaAta = (em: number) =>
  new Date(em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
