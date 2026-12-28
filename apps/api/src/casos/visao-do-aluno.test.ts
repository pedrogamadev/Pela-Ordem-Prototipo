import { CasoDoAlunoSchema, CasoResumoSchema } from '@pela-ordem/contracts';
import { describe, expect, it } from 'vitest';
import { carregarCaso } from './carregar.ts';
import { casoDoAluno, resumoDoCaso } from './visao-do-aluno.ts';

const { caso } = carregarCaso('01-bar-da-esquina');

describe('personagens que vão para a tela', () => {
  it.each(['FACIL', 'MEDIO'] as const)(
    '%s: só o nome, e o id de quem tem a ilustração achada por ele',
    (nivel) => {
      expect(CasoDoAlunoSchema.parse(casoDoAluno(caso, nivel)).personagens).toEqual({
        juiz: { id: 'helena-prado', nome: 'Dra. Helena Prado' },
        promotor: { id: 'henrique-sales', nome: 'Dr. Henrique Sales' },
        reu: { nome: 'Rafael Duarte Lima' },
        testemunha: { id: 'marlene', nome: 'Marlene Aparecida Souza' },
      });
    },
  );

  it('perfil, estilo, estratégia, segredos e jurados ficam no servidor', () => {
    const { juiz, promotor, reu, testemunhas } = caso.personagens;
    const doServidor = [
      ...Object.values(juiz.estilo),
      ...Object.values(promotor.estilo),
      ...promotor.estrategia,
      reu.perfil,
      ...testemunhas.flatMap((t) => [
        t.perfil,
        ...Object.values(t.comportamento),
        ...t.sabe.map((s) => s.versao),
        ...t.segredos.flatMap((s) => [s.descricao, ...Object.values(s.quandoCede)]),
      ]),
      ...caso.jurados.flatMap((j) => [j.nome, j.perfil, j.vies]),
    ];
    const enviado = JSON.stringify(casoDoAluno(caso, 'MEDIO'));
    for (const texto of doServidor) expect(enviado).not.toContain(JSON.stringify(texto).slice(1, -1));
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
      juiz: { id: 'helena-prado', nome: 'Dra. Helena Prado' },
      promotor: { id: 'henrique-sales', nome: 'Dr. Henrique Sales' },
      reu: { nome: 'Rafael Duarte Lima' },
    });
    expect(JSON.stringify(resumo)).not.toMatch(/marlene/i);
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

  it('a linha do tempo sai dos documentos: nada da verdade do caso vai junto', () => {
    const enviado = JSON.stringify(doNivel('MEDIO'));
    const verdade = [...caso.verdade.linhaDoTempo, ...caso.verdade.fatos].map((x) => x.descricao);
    for (const texto of verdade) expect(enviado).not.toContain(JSON.stringify(texto).slice(1, -1));
  });
});
