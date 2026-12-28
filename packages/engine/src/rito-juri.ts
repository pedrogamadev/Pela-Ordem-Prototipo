import type { FaseId, Participante, TipoIntervencao } from '@pela-ordem/contracts';

export type FaseRito = {
  id: FaseId;
  /** Prazo da fase no protótipo. Sem minutos, a fase não tem cronômetro. */
  minutos?: number;
  quemFala: readonly Participante[];
  intervencoesContraOOutroLado: readonly TipoIntervencao[];
  opcional?: boolean;
  somenteSeHouve?: FaseId;
  ligada: boolean;
  /** Só na inquirição: quantas perguntas a defesa pode fazer. */
  maxPerguntas?: number;
};

export type Rito = {
  versao: string;
  aparteSegundos: number;
  /** Da última linha de quem fala até a fase encerrar: a última chance de o outro lado intervir. */
  segundosParaUltimaContestacao: number;
  votosParaEncerrarQuesito: number;
  /** Intervenções que o rito prevê, mas esta versão ainda não implementa. */
  intervencoesDesligadas: readonly TipoIntervencao[];
  fases: readonly FaseRito[];
};

/** O rito do plenário do júri (CPP, arts. 473 a 491), com os tempos comprimidos do protótipo. Igual para todo caso. */
export const RITO_JURI: Rito = {
  versao: 'juri@1',
  aparteSegundos: 30,
  segundosParaUltimaContestacao: 10,
  votosParaEncerrarQuesito: 4,
  intervencoesDesligadas: [],
  fases: [
    { id: 'ABERTURA', quemFala: ['JUIZ'], intervencoesContraOOutroLado: [], ligada: true },
    {
      id: 'INQUIRICAO',
      quemFala: ['DEFESA', 'ACUSACAO'],
      intervencoesContraOOutroLado: ['INDEFERIMENTO', 'PELA_ORDEM'],
      ligada: true,
      maxPerguntas: 6,
    },
    {
      id: 'INTERROGATORIO',
      quemFala: ['DEFESA', 'ACUSACAO'],
      intervencoesContraOOutroLado: [],
      ligada: true,
    },
    {
      id: 'ACUSACAO',
      minutos: 5,
      quemFala: ['ACUSACAO'],
      intervencoesContraOOutroLado: ['PELA_ORDEM', 'APARTE', 'PROTESTO_EM_ATA'],
      ligada: true,
    },
    { id: 'DEFESA', minutos: 5, quemFala: ['DEFESA'], intervencoesContraOOutroLado: [], ligada: true },
    {
      id: 'REPLICA',
      minutos: 3,
      opcional: true,
      quemFala: ['ACUSACAO'],
      intervencoesContraOOutroLado: ['PELA_ORDEM', 'APARTE', 'PROTESTO_EM_ATA'],
      ligada: true,
    },
    {
      id: 'TREPLICA',
      minutos: 3,
      somenteSeHouve: 'REPLICA',
      quemFala: ['DEFESA'],
      intervencoesContraOOutroLado: [],
      ligada: true,
    },
    { id: 'QUESITOS', quemFala: [], intervencoesContraOOutroLado: [], ligada: true },
  ],
};
