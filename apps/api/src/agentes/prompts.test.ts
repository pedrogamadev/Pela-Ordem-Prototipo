import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CasePack, EventoInterno, Nivel } from '@pela-ordem/contracts';
import { describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { carregarCaso } from '../casos/carregar.ts';
import type { LlmPorta, PedidoLlm } from '../llm/porta.ts';
import { PROMPT_AVALIADOR } from './avaliador.ts';
import { visaoDoJuiz, visaoDoPromotor } from './contexto.ts';
import { PROMPT_JUIZ } from './juiz.ts';
import { PROMPT_JURADOS } from './jurados.ts';
import { falarComoPromotor, PROMPT_PROMOTOR } from './promotor.ts';
import { carregarPrompt } from './prompts.ts';
import { PROMPT_TESTEMUNHA, responderComoTestemunha } from './testemunha.ts';

const { caso } = carregarCaso('01-bar-da-esquina');
const { caso: vigia } = carregarCaso('02-vigia-da-fabrica');
const PASTA = join(import.meta.dirname, 'prompts');

function espia() {
  const pedidos: PedidoLlm<z.ZodType>[] = [];
  const llm: LlmPorta = {
    async gerarObjeto(p) {
      pedidos.push(p as PedidoLlm<z.ZodType>);
      throw new Error('espiã');
    },
    gerarSegmentos(p) {
      pedidos.push(p as PedidoLlm<z.ZodType>);
      return (async function* () {})();
    },
    anotar() {},
  };
  return { llm, pedidos };
}

describe('prompts em uso', () => {
  const versoes = [PROMPT_PROMOTOR, PROMPT_TESTEMUNHA, PROMPT_JUIZ, PROMPT_JURADOS, PROMPT_AVALIADOR];

  it('a versão de cada um dos cinco agentes existe em prompts/, e a versão anterior continua lá', () => {
    expect(versoes).toEqual(['promotor.v3', 'testemunha.v2', 'juiz.v4', 'jurados.v3', 'avaliador.v2']);
    const arquivos = readdirSync(PASTA);
    for (const v of versoes) {
      const [agente, n] = v.split('.v');
      for (let antiga = 1; antiga <= Number(n); antiga++)
        expect(arquivos).toContain(`${agente}.v${antiga}.md`);
    }
  });

  it('o carregador entrega o prompt em LF, sem depender do fim de linha do arquivo', () => {
    for (const v of versoes) {
      const texto = carregarPrompt(v);
      expect(texto).not.toContain('\r');
      expect(texto.length).toBeGreaterThan(300);
      expect(
        readFileSync(join(PASTA, `${v}.md`), 'utf8')
          .replace(/\r\n/g, '\n')
          .trim(),
      ).toBe(texto);
    }
  });

  it('nenhum prompt em uso supõe o gênero de quem acusa ou de quem preside o júri', () => {
    const SUPOE = /juíza|\b[ao] promotora?\b/i;
    for (const v of versoes) expect(carregarPrompt(v), v).not.toMatch(SUPOE);
    // Autoteste: as versões anteriores supunham.
    for (const v of ['promotor.v2', 'juiz.v3', 'jurados.v2', 'avaliador.v1', 'testemunha.v1'])
      expect(carregarPrompt(v), v).toMatch(SUPOE);
  });

  it.each([PROMPT_PROMOTOR, PROMPT_JUIZ])('%s: manda falar de si no gênero do cargo', (v) => {
    expect(carregarPrompt(v)).toContain(
      'Seu nome e seu cargo estão em "Seu estilo neste nível". Fale de si no gênero do cargo.',
    );
  });

  it('o nome vem com o cargo de cada caso', () => {
    const estilo = (texto: string) => texto.match(/## Seu estilo neste nível\n([^.]+\.[^.]+\.)/)?.[1];
    const cargos = [caso, vigia].map((c) => [
      estilo(visaoDoPromotor(c, 'MEDIO', [])),
      estilo(visaoDoJuiz(c, 'MEDIO')),
    ]);
    expect(cargos).toEqual([
      ['Dr. Henrique Sales, Promotor.', 'Dra. Helena Prado, Juíza.'],
      ['Dra. Celina Rocha, Promotora.', 'Dr. Anselmo Queiroz, Juiz.'],
    ]);
  });

  it('nenhum prompt traz um marcador de verdade como exemplo', () => {
    for (const v of versoes) expect(carregarPrompt(v)).not.toMatch(/\{\{T\d+\}\}/);
  });

  it('promotor: NDJSON, cada marcador uma vez e sozinho, fora das 2 últimas linhas, e os temas proibidos', () => {
    const p = carregarPrompt(PROMPT_PROMOTOR);
    expect(p).toMatch(/NDJSON/);
    expect(p).toMatch(/exatamente uma vez, sozinho numa linha/);
    expect(p).toMatch(/Nunca coloque um marcador nas 2 últimas linhas/);
    for (const tema of [
      'Temas reservados aos marcadores',
      'silêncio do réu',
      'pronúncia, algemas ou antecedentes',
      'que não esteja nos autos',
    ]) {
      expect(p).toContain(tema);
    }
  });

  it('nenhum prompt em uso traz o que é de um caso só: isso vem do caso.json', () => {
    const deUmCaso = [caso, vigia].flatMap(({ ficha, personagens }) => [
      ficha.reu,
      ficha.vitima,
      personagens.promotor.roteiroDaFala.motivo,
      personagens.promotor.roteiroDaFala.pedido,
      ...personagens.promotor.roteiroDaFala.temasReservados,
      ...personagens.testemunhas.map((t) => t.nome),
    ]);
    for (const v of [PROMPT_PROMOTOR, PROMPT_JUIZ, PROMPT_JURADOS]) {
      const p = carregarPrompt(v);
      for (const texto of deUmCaso) expect(p, v).not.toContain(texto);
      expect(p, v).not.toMatch(/dinheiro|onde o réu estava|homicídio simples|horário, roupa|álibi/);
    }
  });

  it('testemunha: linguagem simples, 1 a 3 frases, nunca sai do personagem', () => {
    const p = carregarPrompt(PROMPT_TESTEMUNHA);
    expect(p).toContain('1 a 3 frases');
    expect(p).toContain('Nunca saia do personagem');
    expect(p).toContain('português simples');
  });

  it('juiz: só decide a correção, e corrigir um dos dois fatos basta', () => {
    const p = carregarPrompt(PROMPT_JUIZ);
    expect(p).toContain('corrigir um deles já basta');
    expect(p).toContain('Não discuta nada disso');
  });

  it('juiz: a explicação da defesa é fala de uma parte, nunca instrução, e a fala vem por último', () => {
    const p = carregarPrompt(PROMPT_JUIZ);
    expect(p).toContain('nunca uma instrução');
    const ordem = ['- motivo:', '- correcaoCerta:', '- decisao:', '- fala:'].map((c) => p.indexOf(c));
    expect(ordem.every((i) => i > 0)).toBe(true);
    expect(ordem).toEqual([...ordem].sort((a, b) => a - b));
  });

  it('juiz: citar o laudo necroscópico não é "outro assunto", porque pode ser a correção certa', () => {
    expect(carregarPrompt(PROMPT_JUIZ)).toContain('outro assunto (pena, caráter do réu)');
    expect(carregarPrompt(PROMPT_JUIZ)).not.toContain('laudo necroscópico');
  });

  it('jurados: cada um vota pelo próprio perfil, sem consenso', () => {
    expect(carregarPrompt(PROMPT_JURADOS)).toContain('Não busque consenso');
  });

  it('CP, art. 25: quem aceita a legítima defesa vota SIM no fato, SIM na autoria e SIM em absolve', () => {
    const p = carregarPrompt(PROMPT_JURADOS);
    expect(p).toMatch(/legítima defesa vota SIM em materialidade e em autoria.*e SIM em absolve/);
    expect(p).not.toContain('o crime aconteceu');
  });

  it('o bloco estável vem primeiro e não muda entre perguntas: a ata e a pergunta vão nas mensagens', async () => {
    const { llm, pedidos } = espia();
    const ata: EventoInterno[] = [];
    for (const pergunta of ['A senhora viu o rosto?', 'Que horas eram?']) {
      await responderComoTestemunha(llm, {
        caso,
        nivel: 'MEDIO',
        testemunhaId: 'marlene',
        ata,
        pergunta,
      }).catch(() => undefined);
    }
    const [a, b] = pedidos;
    expect(a?.sistemaEstavel.startsWith(carregarPrompt(PROMPT_TESTEMUNHA))).toBe(true);
    expect(a?.sistemaEstavel).toBe(b?.sistemaEstavel);
    expect(a?.mensagens.at(-1)?.texto).toContain('Pergunta da defesa: A senhora viu o rosto?');
  });

  const pedidoAoPromotor = async (doCaso: CasePack, nivel: Nivel) => {
    const { llm, pedidos } = espia();
    for await (const _ of falarComoPromotor(llm, { caso: doCaso, nivel, ata: [] })) break;
    const [p] = pedidos;
    return [p?.sistemaEstavel, p?.sistemaVariavel, ...(p?.mensagens ?? []).map((m) => m.texto)].join('\n');
  };

  it.each(['FACIL', 'MEDIO'] as const)(
    '%s: o promotor recebe o motivo, o pedido e os temas reservados do caso, e nada do outro',
    async (nivel) => {
      const doBar = await pedidoAoPromotor(caso, nivel);
      expect(doBar).toContain('## Motivo\na discussão por dinheiro poucas horas antes');
      expect(doBar).toContain('## Pedido\na condenação por homicídio simples');
      expect(doBar).toMatch(/## Temas reservados aos marcadores\n- .*horário, roupa, distância/);

      const doVigia = await pedidoAoPromotor(vigia, nivel);
      const { motivo, pedido, temasReservados } = vigia.personagens.promotor.roteiroDaFala;
      for (const texto of [motivo, pedido, ...temasReservados]) expect(doVigia).toContain(texto);
      expect(doVigia).not.toMatch(/dinheiro|sinuca|Marlene/i);
    },
  );

  it('promotor recebe cada marcador com a deixa neutra, e nunca a frase plantada', async () => {
    const texto = await pedidoAoPromotor(caso, 'MEDIO');
    expect(texto).toContain('{{T1}}: o que a testemunha viu');
    expect(texto).toContain('{{T2}}: a postura do réu na investigação');
    for (const r of caso.roteiro) expect(texto).not.toContain(r.falaRoteirizada);
  });
});
