import type { CasePack, CasoDoAluno, CasoResumo, Nivel, PersonagensDoAluno } from '@pela-ordem/contracts';
import { NIVEIS, PONTOS } from '@pela-ordem/engine';
import { autosDoNivel, itensDoRoteiro } from '../agentes/contexto.ts';

/** Montado pela lista do que pode sair. Campo novo no caso não vaza: precisa ser escrito aqui. */
export function resumoDoCaso({ ficha }: CasePack): CasoResumo {
  return {
    id: ficha.id,
    titulo: ficha.titulo,
    crime: ficha.crime,
    resumo: ficha.resumo,
    niveis: ficha.niveis,
    duracaoMin: ficha.duracaoMin,
  };
}

function personagensDoAluno({ personagens }: CasePack): PersonagensDoAluno {
  const { juiz, promotor, reu, testemunhas } = personagens;
  // A mesma que o orquestrador põe na inquirição.
  const testemunha = testemunhas[0];
  if (!testemunha) throw new Error('caso sem testemunha');
  return {
    juiz: { id: juiz.id, nome: juiz.nome },
    promotor: { id: promotor.id, nome: promotor.nome },
    reu: { nome: reu.nome },
    testemunha: { id: testemunha.id, nome: testemunha.nome },
  };
}

export function casoDoAluno(caso: CasePack, nivel: Nivel): CasoDoAluno {
  const marcar = NIVEIS[nivel].autos === 'POUCOS_MARCADOS';
  return {
    id: caso.ficha.id,
    titulo: caso.ficha.titulo,
    nivel,
    personagens: personagensDoAluno(caso),
    autos: autosDoNivel(caso, nivel).map((d) => ({
      id: d.id,
      tipo: d.tipo,
      titulo: d.titulo,
      dataDocumento: d.dataDocumento,
      dataJuntada: d.dataJuntada,
      assinadoPor: d.assinadoPor,
      conteudo: d.conteudo,
      ...(marcar ? { importante: d.importante } : {}),
    })),
    conversaComCliente: caso.conversaComCliente,
    dicas: {
      modo: NIVEIS[nivel].dicas,
      itens: itensDoRoteiro(caso, nivel, 'ACUSACAO').flatMap((i) => (i.dica ? [i.dica] : [])),
    },
  };
}

/** Tudo o que o roteiro do nível deixa pontuar. */
export function pontosPossiveis(caso: CasePack, nivel: Nivel): number {
  return itensDoRoteiro(caso, nivel, 'ACUSACAO').reduce(
    (soma, i) =>
      soma +
      (i.tipo === 'DISTORCAO'
        ? PONTOS.PELA_ORDEM_EM_DISTORCAO_PLANTADA
        : PONTOS.PROTESTO_EM_ARMADILHA_PLANTADA),
    0,
  );
}
