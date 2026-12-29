import { readdirSync } from 'node:fs';
import type { Nivel } from '@pela-ordem/contracts';
import { describe, expect, it } from 'vitest';
import { carregarCaso, PASTA_CASOS } from '../../../casos/carregar.ts';
import type { RequisicaoNormalizada } from '../tipos.ts';
import { MARCADOR } from './falas/tipos.ts';
import { FALAS_GRAVADAS, falasDoPedido, juiz, jurados, promotor, testemunha } from './respostas.ts';

const pedido = (sistemaEstavel: string, texto = ''): RequisicaoNormalizada => ({
  modelo: 'x',
  temperatura: 0,
  maxTokens: 100,
  sistemaEstavel,
  mensagens: [{ papel: 'usuario', texto }],
  cache: false,
  timeoutMs: 1_000,
});
const DO_BAR = 'Réu: Rafael Duarte Lima.';
const DO_VIGIA = 'Réu: Damião Ferreira Lopes.';
const perguntar = (sistema: string, pergunta: string) =>
  JSON.parse(testemunha(pedido(sistema, `Pergunta da defesa: ${pergunta}`)));

describe('falas gravadas por caso', () => {
  it.each(readdirSync(PASTA_CASOS))('%s: tem falas gravadas, achadas pelo réu e pela testemunha', (id) => {
    const { ficha, personagens } = carregarCaso(id).caso;
    const nomes = [ficha.reu, personagens.testemunhas[0]?.nome ?? ''];
    for (const nome of nomes)
      expect(falasDoPedido(pedido(`Quem você é: ${nome}.`)).casoId, `crie falas/${id}.ts`).toBe(id);
  });

  it.each(readdirSync(PASTA_CASOS))('%s: a acusação tem lugar para todos os marcadores do nível', (id) => {
    const { ficha, roteiro } = carregarCaso(id).caso;
    const lugares = falasDoPedido(pedido(ficha.reu)).acusacao.filter((f) => f.texto === MARCADOR).length;
    const doNivel = (n: Nivel) => roteiro.filter((r) => r.fase === 'ACUSACAO' && r.niveis.includes(n)).length;
    for (const n of ficha.niveis) expect(lugares, n).toBeGreaterThanOrEqual(doNivel(n));
  });

  it('sem nenhum nome conhecido, vale o caso 01', () => {
    expect(falasDoPedido(pedido('Responda ok.')).casoId).toBe('01-bar-da-esquina');
  });

  it('o nome pode vir só na mensagem, mas o bloco do sistema manda', () => {
    expect(falasDoPedido(pedido('', 'Damião Ferreira Lopes')).casoId).toBe('02-vigia-da-fabrica');
    expect(falasDoPedido(pedido(DO_BAR, 'Damião Ferreira Lopes')).casoId).toBe('01-bar-da-esquina');
  });

  it('nenhuma fala de um caso cita alguém do outro', () => {
    const nomes = {
      '01-bar-da-esquina': /marlene|rafael|valdir|sinuca|novela/i,
      '02-vigia-da-fabrica': /nivaldo|damião|tiago|galpão|portão/i,
    };
    for (const { casoId, reu: _, testemunha: __, ...falas } of FALAS_GRAVADAS)
      for (const [id, doCaso] of Object.entries(nomes))
        if (id !== casoId) expect(JSON.stringify(falas), `${casoId} com texto de ${id}`).not.toMatch(doCaso);
  });

  it('a mesma pergunta recebe a resposta da testemunha do caso', () => {
    expect(perguntar(DO_BAR, 'Estava escuro?').fala).toContain('poste');
    expect(perguntar(DO_VIGIA, 'Estava escuro?').fala).toContain('refletor');
  });

  it('caso 02: Nivaldo sustenta no Médio até o extrato, e cede no Fácil à pergunta direta', () => {
    const direta = 'O senhor usou o telefone do escritório?';
    expect(perguntar(DO_VIGIA, direta).fala).toContain('Não usei telefone nenhum');
    expect(perguntar(DO_VIGIA, 'E o extrato P6?').fala).toContain('Eu não vi o tiro');
    expect(perguntar(`${DO_VIGIA} Colaborativa.`, direta).fala).toContain('Eu não vi o tiro');
  });

  it('cada caso tem a sua correção certa: a de um não serve no outro', () => {
    const certa = (sistema: string, texto: string) =>
      JSON.parse(juiz(pedido(sistema, `Explicação da defesa: ${texto}`))).correcaoCerta;
    const doLaudo = 'O laudo necroscópico diz que o tiro entrou pela frente.';
    expect([certa(DO_VIGIA, doLaudo), certa(DO_BAR, doLaudo)]).toEqual([true, false]);
    const daRoupa = 'Ela viu um homem de camisa escura.';
    expect([certa(DO_VIGIA, daRoupa), certa(DO_BAR, daRoupa)]).toEqual([false, true]);
  });

  it('CP, art. 25: na legítima defesa, quem absolve vota SIM na autoria; no caso 01, NAO', () => {
    const ata = '[1] Defesa: Foi legítima defesa. Na dúvida, absolvam.\n[2] Presidência (deferida): Conste.';
    const quemAbsolve = (sistema: string) =>
      Object.values(JSON.parse(jurados(pedido(sistema, ata))) as Record<string, Record<string, unknown>>)
        .filter((v) => v.absolve === 'SIM')
        .map(({ materialidade, autoria }) => `${materialidade} ${autoria}`);
    expect(quemAbsolve(DO_VIGIA)).toEqual(Array(4).fill('SIM SIM'));
    expect(quemAbsolve(DO_BAR)).toEqual(Array(4).fill('SIM NAO'));
  });

  it('a acusação põe os marcadores do pedido, em ordem, e some com o lugar que sobra', () => {
    const textos = (sistema: string) =>
      promotor(pedido(sistema))
        .split('\n')
        .map((l) => JSON.parse(l).texto);
    expect(textos(`${DO_VIGIA} {{T1}} {{T2}}`).filter((t) => t.startsWith('{{'))).toEqual([
      '{{T1}}',
      '{{T2}}',
    ]);
    expect(textos(`${DO_VIGIA} {{T1}}`).filter((t) => t.startsWith('{{'))).toEqual(['{{T1}}']);
    expect(textos(`${DO_VIGIA} {{T1}}`)).not.toContain(MARCADOR);
  });
});
