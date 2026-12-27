import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { EventoInterno } from '@pela-ordem/contracts';
import { describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { carregarCaso } from '../casos/carregar.ts';
import type { LlmPorta, PedidoLlm } from '../llm/porta.ts';
import { PROMPT_AVALIADOR } from './avaliador.ts';
import { PROMPT_JUIZ } from './juiz.ts';
import { PROMPT_JURADOS } from './jurados.ts';
import { falarComoPromotor, PROMPT_PROMOTOR } from './promotor.ts';
import { carregarPrompt } from './prompts.ts';
import { PROMPT_TESTEMUNHA, responderComoTestemunha } from './testemunha.ts';

const { caso } = carregarCaso('01-bar-da-esquina');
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
    expect(versoes).toEqual(['promotor.v1', 'testemunha.v1', 'juiz.v2', 'jurados.v1', 'avaliador.v1']);
    const arquivos = readdirSync(PASTA);
    for (const v of [...versoes, 'juiz.v1']) expect(arquivos).toContain(`${v}.md`);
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

  it('nenhum prompt traz um marcador de verdade como exemplo', () => {
    for (const v of versoes) expect(carregarPrompt(v)).not.toMatch(/\{\{T\d+\}\}/);
  });

  it('promotor: NDJSON, cada marcador uma vez e sozinho, fora das 2 últimas linhas, e os temas proibidos', () => {
    const p = carregarPrompt(PROMPT_PROMOTOR);
    expect(p).toMatch(/NDJSON/);
    expect(p).toMatch(/exatamente uma vez, sozinho numa linha/);
    expect(p).toMatch(/Nunca coloque um marcador nas 2 últimas linhas/);
    for (const tema of [
      'horário, roupa',
      'silêncio do réu',
      'pronúncia, algemas ou antecedentes',
      'que não esteja nos autos',
    ]) {
      expect(p).toContain(tema);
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

  it('jurados: cada um vota pelo próprio perfil, sem consenso', () => {
    expect(carregarPrompt(PROMPT_JURADOS)).toContain('Não busque consenso');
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

  it('promotor recebe cada marcador com a deixa neutra, e nunca a frase plantada', async () => {
    const { llm, pedidos } = espia();
    for await (const _ of falarComoPromotor(llm, { caso, nivel: 'MEDIO', ata: [] })) break;
    const texto = pedidos[0]?.sistemaEstavel ?? '';
    expect(texto).toContain('{{T1}}: o que a testemunha viu');
    expect(texto).toContain('{{T2}}: a postura do réu na investigação');
    for (const r of caso.roteiro) expect(texto).not.toContain(r.falaRoteirizada);
  });
});
