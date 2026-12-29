import { CasoDoAlunoSchema, CasoResumoSchema, PrologoDoAlunoSchema } from '@pela-ordem/contracts';
import { describe, expect, it } from 'vitest';
import { autosDoNivel } from '../agentes/contexto.ts';
import { carregarCaso, idsDosCasos } from './carregar.ts';
import { casoDoAluno, prologoDoAluno, resumoDoCaso } from './visao-do-aluno.ts';

const { caso } = carregarCaso('01-bar-da-esquina');

describe('personagens que vão para a tela', () => {
  it.each(['FACIL', 'MEDIO'] as const)(
    '%s: só o nome, o cargo do juiz e do promotor, e o id de quem tem a ilustração achada por ele',
    (nivel) => {
      expect(CasoDoAlunoSchema.parse(casoDoAluno(caso, nivel)).personagens).toEqual({
        juiz: { id: 'helena-prado', nome: 'Dra. Helena Prado', cargo: 'Juíza' },
        promotor: { id: 'henrique-sales', nome: 'Dr. Henrique Sales', cargo: 'Promotor' },
        reu: { nome: 'Rafael Duarte Lima' },
        testemunha: { id: 'marlene', nome: 'Marlene Aparecida Souza' },
      });
    },
  );

  it.each(idsDosCasos())('%s: perfil, estilo, estratégia, segredos e jurados ficam no servidor', (id) => {
    const { caso } = carregarCaso(id);
    const { juiz, promotor, reu, testemunhas } = caso.personagens;
    const { motivo, pedido, temasReservados } = promotor.roteiroDaFala;
    const doServidor = [
      ...Object.values(juiz.estilo),
      ...Object.values(promotor.estilo),
      ...promotor.estrategia,
      motivo,
      pedido,
      ...temasReservados,
      reu.perfil,
      ...testemunhas.flatMap((t) => [
        t.perfil,
        ...Object.values(t.comportamento),
        ...t.sabe.map((s) => s.versao),
        ...t.segredos.flatMap((s) => [s.descricao, ...Object.values(s.quandoCede)]),
      ]),
      ...caso.jurados.flatMap((j) => [j.nome, j.perfil, j.vies]),
      ...caso.roteiro.flatMap((r) => [r.falaRoteirizada, r.reacaoEsperada]),
    ];
    for (const nivel of caso.ficha.niveis) {
      const visao = casoDoAluno(caso, nivel);
      // O texto dos documentos é público e pode repetir o que a testemunha sabe. Confere à parte e sai da busca.
      expect(visao.autos.map((d) => d.conteudo)).toEqual(autosDoNivel(caso, nivel).map((d) => d.conteudo));
      const enviado = JSON.stringify({ ...visao, autos: visao.autos.map((d) => ({ ...d, conteudo: '' })) });
      for (const texto of doServidor) expect(enviado).not.toContain(JSON.stringify(texto).slice(1, -1));
    }
  });

  it('cada caso manda o cargo de quem está em cena', () => {
    const cargos = idsDosCasos().map((id) => {
      const { juiz, promotor } = resumoDoCaso(carregarCaso(id).caso).personagens;
      return [id, promotor.cargo, juiz.cargo];
    });
    expect(cargos).toEqual([
      ['01-bar-da-esquina', 'Promotor', 'Juíza'],
      ['02-vigia-da-fabrica', 'Promotora', 'Juiz'],
    ]);
  });

  it('o contrato recusa qualquer campo a mais num personagem', () => {
    const visao = casoDoAluno(caso, 'FACIL');
    const comPerfil = {
      ...visao,
      personagens: {
        ...visao.personagens,
        reu: { ...visao.personagens.reu, perfil: caso.personagens.reu.perfil },
      },
    };
    expect(CasoDoAlunoSchema.safeParse(comPerfil).success).toBe(false);
  });
});

describe('cartaz do caso', () => {
  it('só réu, promotor e juiz: a testemunha não aparece antes da escolha', () => {
    const resumo = CasoResumoSchema.parse(resumoDoCaso(caso));
    expect(resumo.personagens).toEqual({
      juiz: { id: 'helena-prado', nome: 'Dra. Helena Prado', cargo: 'Juíza' },
      promotor: { id: 'henrique-sales', nome: 'Dr. Henrique Sales', cargo: 'Promotor' },
      reu: { nome: 'Rafael Duarte Lima' },
    });
    expect(JSON.stringify(resumo)).not.toMatch(/marlene/i);
  });

  it.each(idsDosCasos())('%s: cada nível diz quantos documentos o aluno vai receber', (id) => {
    const { caso } = carregarCaso(id);
    const { niveis } = CasoResumoSchema.parse(resumoDoCaso(caso));
    expect(niveis).toEqual(
      caso.ficha.niveis.map((nivel) => ({ nivel, documentos: casoDoAluno(caso, nivel).autos.length })),
    );
  });
});

describe('prólogo', () => {
  it.each(idsDosCasos())('%s: não leva nome, segredo nem trecho da verdade', (id) => {
    const { caso } = carregarCaso(id);
    const { cenas, ...resto } = PrologoDoAlunoSchema.parse(prologoDoAluno(caso));
    expect(Object.keys(resto).sort()).toEqual(['temFotoDaVitima', 'testemunhaId']);
    const enviado = JSON.stringify(cenas);
    expect(enviado).not.toContain('documentoId');
    const { reu, testemunhas } = caso.personagens;
    const escondidos = [
      ...caso.pessoasDosAutos.map((p) => p.nome),
      reu.nome,
      ...testemunhas.flatMap((t) => [t.nome, ...t.segredos.map((s) => s.descricao)]),
      ...[...caso.verdade.linhaDoTempo, ...caso.verdade.fatos].map((x) => x.descricao),
    ];
    for (const texto of escondidos) expect(enviado).not.toContain(JSON.stringify(texto).slice(1, -1));
  });

  it('caso 01: nenhum texto fala da visão da testemunha, que é o que o aluno precisa descobrir', () => {
    expect(JSON.stringify(prologoDoAluno(caso).cenas)).not.toMatch(/óculos|miopia|enxerg|vista/i);
  });

  it('só o caso com a vítima desenhada promete a foto dela', () => {
    for (const id of idsDosCasos()) {
      const { caso } = carregarCaso(id);
      expect(prologoDoAluno(caso).temFotoDaVitima).toBe(true);
      const semDesenho = caso.pessoasDosAutos.map((p) =>
        p.figura === 'VITIMA' ? { ...p, figura: undefined } : p,
      );
      expect(prologoDoAluno({ ...caso, pessoasDosAutos: semDesenho }).temFotoDaVitima).toBe(false);
    }
  });
});

describe('ajudas da tela dos autos', () => {
  const doNivel = (nivel: 'FACIL' | 'MEDIO') => CasoDoAlunoSchema.parse(casoDoAluno(caso, nivel));

  it('no Fácil não vão as pessoas nem os horários que só existem nos documentos do Médio', () => {
    const ids = (nivel: 'FACIL' | 'MEDIO') => doNivel(nivel).pessoasDosAutos.map((p) => p.id);
    expect(ids('MEDIO')).toEqual(caso.pessoasDosAutos.map((p) => p.id));
    // O dono do bar e o perito do local só assinam documentos do Médio.
    expect(caso.pessoasDosAutos.map((p) => p.id).filter((id) => !ids('FACIL').includes(id))).toEqual([
      'joaquim',
      'lauro',
    ]);
    const horas = doNivel('FACIL').autos.flatMap((d) => d.horarios.map((h) => h.quando.slice(-5)));
    expect(horas).not.toContain('21:40');
  });

  it.each(['FACIL', 'MEDIO'] as const)('%s: toda pessoa citada num documento vem na lista', (nivel) => {
    const { autos, pessoasDosAutos } = doNivel(nivel);
    const ids = new Set(pessoasDosAutos.map((p) => p.id));
    expect(autos.flatMap((d) => d.pessoas).filter((id) => !ids.has(id))).toEqual([]);
  });

  it.each(idsDosCasos())('%s: a linha do tempo sai dos documentos, e nada da verdade vai junto', (id) => {
    const { caso } = carregarCaso(id);
    const enviado = JSON.stringify(
      caso.ficha.niveis.map((n) => CasoDoAlunoSchema.parse(casoDoAluno(caso, n))),
    );
    const verdade = [...caso.verdade.linhaDoTempo, ...caso.verdade.fatos].map((x) => x.descricao);
    for (const texto of verdade) expect(enviado).not.toContain(JSON.stringify(texto).slice(1, -1));
  });
});
