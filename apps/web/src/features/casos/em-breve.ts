export type CasoEmBreve = {
  /** O mesmo id que a pasta do caso terá em `cases/`. */
  id: string;
  titulo: string;
  resumo: string;
  etiqueta: string;
};

/**
 * Casos anunciados que ainda não dá para jogar. Ficam na tela, e não em `cases/`, porque lá só entra caso
 * completo. Quando um ficar pronto, apague a linha dele: um teste acusa o caso repetido.
 * O crime fica de fora até ser definido. Precisa ser doloso contra a vida, senão não vai a júri.
 */
export const EM_BREVE: readonly CasoEmBreve[] = [
  {
    id: '02-festa-na-praia',
    titulo: 'A festa na praia',
    resumo: 'Duas versões para a mesma briga. Três testemunhas, cada uma vendo uma parte.',
    etiqueta: '3 testemunhas',
  },
  {
    id: '03-motorista-do-aplicativo',
    titulo: 'O motorista do aplicativo',
    resumo: 'Câmera, GPS e um laudo que não concorda com nenhum dos dois.',
    etiqueta: 'Prova técnica',
  },
  {
    id: '04-vigia-da-fabrica',
    titulo: 'O vigia da fábrica',
    resumo: 'Um vigia atira em quem pulou o muro. Ele diz que se defendeu. A acusação diz que foi vingança.',
    etiqueta: 'Legítima defesa',
  },
  {
    id: '05-carta-de-ultima-hora',
    titulo: 'A carta de última hora',
    resumo: 'Uma carta aparece na véspera do julgamento e muda a história. Os jurados podem ver?',
    etiqueta: 'Documento surpresa',
  },
];
