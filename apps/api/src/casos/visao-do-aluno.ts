import type {
  CasePack,
  CasoDoAluno,
  CasoResumo,
  Nivel,
  PersonagensDoAluno,
  PrologoDoAluno,
} from '@pela-ordem/contracts';
import { NIVEIS, PONTOS } from '@pela-ordem/engine';
import { autosDoNivel, itensDoRoteiro } from '../agentes/contexto.ts';

/** Montado pela lista do que pode sair. Campo novo no caso não vaza: precisa ser escrito aqui. */
export function resumoDoCaso(caso: CasePack): CasoResumo {
  const { ficha } = caso;
  const { juiz, promotor, reu } = personagensDoAluno(caso);
  return {
    id: ficha.id,
    titulo: ficha.titulo,
    crime: ficha.crime,
    resumo: ficha.resumo,
    niveis: ficha.niveis.map((nivel) => ({ nivel, documentos: autosDoNivel(caso, nivel).length })),
    duracaoMin: ficha.duracaoMin,
    personagens: { juiz, promotor, reu },
  };
}

function personagensDoAluno({ personagens }: CasePack): PersonagensDoAluno {
  const { juiz, promotor, reu, testemunhas } = personagens;
  // A mesma que o orquestrador põe na inquirição.
  const testemunha = testemunhas[0];
  if (!testemunha) throw new Error('caso sem testemunha');
  return {
    juiz: { id: juiz.id, nome: juiz.nome, cargo: juiz.cargo },
    promotor: { id: promotor.id, nome: promotor.nome, cargo: promotor.cargo },
    reu: { nome: reu.nome },
    testemunha: { id: testemunha.id, nome: testemunha.nome },
  };
}

/** As cenas de antes da dificuldade. O documento de onde cada uma sai fica no servidor. */
export function prologoDoAluno(caso: CasePack): PrologoDoAluno {
  return {
    cenas: caso.prologo.cenas.map(({ quadro, dia, hora, texto }) => ({
      quadro,
      dia,
      ...(hora ? { hora } : {}),
      texto,
    })),
    testemunhaId: personagensDoAluno(caso).testemunha.id,
    temFotoDaVitima: caso.pessoasDosAutos.some((p) => p.figura === 'VITIMA'),
  };
}

export function casoDoAluno(caso: CasePack, nivel: Nivel): CasoDoAluno {
  const marcar = NIVEIS[nivel].autos === 'POUCOS_MARCADOS';
  const autos = autosDoNivel(caso, nivel);
  const citadas = new Set(autos.flatMap((d) => d.pessoas));
  return {
    id: caso.ficha.id,
    titulo: caso.ficha.titulo,
    crime: caso.ficha.crime,
    resumo: caso.ficha.resumo,
    nivel,
    personagens: personagensDoAluno(caso),
    autos: autos.map((d) => ({
      id: d.id,
      tipo: d.tipo,
      titulo: d.titulo,
      tituloCurto: d.tituloCurto,
      dataDocumento: d.dataDocumento,
      dataJuntada: d.dataJuntada,
      assinadoPor: d.assinadoPor,
      conteudo: d.conteudo,
      etapa: d.etapa,
      pessoas: d.pessoas,
      horarios: d.horarios,
      ...(marcar ? { importante: d.importante } : {}),
    })),
    pessoasDosAutos: caso.pessoasDosAutos.filter((p) => p.figura || citadas.has(p.id)),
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
