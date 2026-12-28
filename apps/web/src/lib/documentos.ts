import type { DocumentoDoAluno, EtapaDoProcesso } from '@pela-ordem/contracts';

type Tipo = DocumentoDoAluno['tipo'];

/** Na ordem em que o processo anda. */
export const ETAPAS: { id: EtapaDoProcesso; nome: string; resumo: string }[] = [
  { id: 'POLICIA', nome: 'Polícia', resumo: 'a investigação' },
  { id: 'PERICIA', nome: 'Perícia', resumo: 'as provas técnicas' },
  { id: 'JUSTICA', nome: 'Justiça', resumo: 'o processo até o júri' },
];

/**
 * O que é cada tipo de documento, para quem nunca leu um processo. Vale para todos os níveis, então nunca
 * diz o que procurar nele: isso é o jogo.
 */
export const O_QUE_E: Record<Tipo, string> = {
  BOLETIM: 'O primeiro registro da polícia: o que os policiais encontraram quando chegaram.',
  LAUDO: 'A resposta técnica de um perito ou médico a uma dúvida do processo.',
  DEPOIMENTO_DELEGACIA: 'O que a pessoa contou à polícia, durante a investigação.',
  DENUNCIA: 'É aqui que a acusação diz, oficialmente, o que o réu teria feito e qual é o crime.',
  RESPOSTA_ACUSACAO: 'A primeira manifestação da defesa no processo, depois da denúncia.',
  DEPOIMENTO_JUIZO: 'O que a pessoa contou ao juiz, com a acusação e a defesa presentes.',
  INTERROGATORIO: 'O momento em que o réu é ouvido. Ele pode responder ou ficar calado.',
  PRONUNCIA: 'A decisão que manda o caso para os jurados. Ela não diz que o réu é culpado.',
  FOTO: 'Uma imagem juntada ao processo.',
  OUTRO: 'Um documento juntado ao processo.',
};

/** Traços de um ícone de 24 x 24. */
export const ICONE_DO_DOCUMENTO: Record<Tipo, string> = {
  BOLETIM: 'M12 3l7 3v5c0 4.6-2.9 8.2-7 10-4.1-1.8-7-5.4-7-10V6zM9 12l2 2 4-4',
  LAUDO: 'M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4A2 2 0 0 0 19 18l-5-9V3M7.5 14h9',
  DEPOIMENTO_DELEGACIA: 'M4 5h16v11H10l-4 4v-4H4zM8 9h8M8 12h5',
  DENUNCIA: 'M4 10v4h3l8 4V6l-8 4zM18 9.5a4 4 0 0 1 0 5M8 14l1 6h2l-1-5',
  RESPOSTA_ACUSACAO: 'M9 7L4 12l5 5M4 12h10a6 6 0 0 1 6 6v1',
  DEPOIMENTO_JUIZO: 'M4 5h16v11H10l-4 4v-4H4zM8 9h8M8 12h5',
  INTERROGATORIO: 'M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5',
  PRONUNCIA: 'M12 4v16M8 20h8M5 7h14M5 7l-3 6h6zM19 7l-3 6h6z',
  FOTO: 'M4 7h4l2-2h4l2 2h4v12H4zM12 10a3 3 0 1 1 0 6 3 3 0 0 1 0-6',
  OUTRO: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6',
};
