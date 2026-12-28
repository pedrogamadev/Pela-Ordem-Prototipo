import { CasoDoAlunoSchema } from '@pela-ordem/contracts';
import { describe, expect, it } from 'vitest';
import { carregarCaso } from './carregar.ts';
import { casoDoAluno } from './visao-do-aluno.ts';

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
