import { SegmentoSchema } from '@pela-ordem/contracts';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { PROVEDORES_CONHECIDOS } from '../resolucao.ts';
import { ErroProvedor, PADRAO_DE_CHAVE } from './erros.ts';
import type { PedacoStream, ProvedorLlm, RequisicaoNormalizada } from './tipos.ts';

export type OpcoesContrato = {
  criar: () => ProvedorLlm;
  /** Modelo barato para a suíte. */
  modelo: string;
  /** Modelo usado no teste de timeout (no real, o mesmo; no fake, um modelo com atraso). */
  modeloLento?: string;
  /** Pula a suíte inteira (provedor real sem chave). */
  pular?: boolean;
};

const RespostaSchema = z.object({ resposta: z.string() });

function requisicao(modelo: string, extra: Partial<RequisicaoNormalizada> = {}): RequisicaoNormalizada {
  return {
    modelo,
    temperatura: 0,
    maxTokens: 200,
    sistemaEstavel: 'Você é um teste automático de contrato. Responda curto, em português.',
    mensagens: [{ papel: 'usuario', texto: 'Responda com o objeto {"resposta": "ok"}.' }],
    cache: false,
    timeoutMs: 30_000,
    ...extra,
  };
}

const inteiroNaoNegativo = (n: number) => Number.isInteger(n) && n >= 0;

/**
 * A mesma suíte para todo provedor: no CI roda contra o fake; os reais rodam por `pnpm test:provedores`,
 * pulados quando não há chave.
 */
export function suiteDeContrato(nome: string, o: OpcoesContrato): void {
  describe.skipIf(o.pular ?? false)(`contrato de provedor: ${nome}`, () => {
    it('gera texto e informa o uso em tokens inteiros não negativos', async () => {
      const p = o.criar();
      const r = await p.gerar(requisicao(o.modelo));
      expect(r.texto.length).toBeGreaterThan(0);
      expect(r.uso.entrada + r.uso.cacheLeitura + r.uso.cacheEscrita).toBeGreaterThan(0);
      expect(r.uso.saida).toBeGreaterThan(0);
      for (const n of Object.values(r.uso)) expect(inteiroNaoNegativo(n)).toBe(true);
    });

    it('devolve JSON que passa no Zod quando o pedido traz schema (nativo ou no prompt)', async () => {
      const p = o.criar();
      const schema = z.toJSONSchema(RespostaSchema) as Record<string, unknown>;
      const req = p.capacidades.saidaEstruturada
        ? requisicao(o.modelo, { jsonSchema: schema })
        : requisicao(o.modelo, {
            sistemaVariavel: `Responda só com JSON neste schema: ${JSON.stringify(schema)}`,
          });
      const r = await p.gerar(req);
      const texto = r.texto.replace(/```(?:json)?/g, '').trim();
      expect(RespostaSchema.safeParse(JSON.parse(texto)).success).toBe(true);
    });

    it('aceita o bloco estável marcado para cache e informa leitura e escrita de cache', async () => {
      const p = o.criar();
      const r = await p.gerar(requisicao(o.modelo, { cache: true }));
      expect(inteiroNaoNegativo(r.uso.cacheLeitura)).toBe(true);
      expect(inteiroNaoNegativo(r.uso.cacheEscrita)).toBe(true);
    });

    it('stream: pedaços de texto e um único pedaço final com o uso', async () => {
      const p = o.criar();
      const pedacos: PedacoStream[] = [];
      const req = requisicao(o.modelo, {
        mensagens: [
          {
            papel: 'usuario',
            texto:
              'Escreva exatamente 2 linhas, cada uma um objeto JSON {"texto": "...", "emocao": "neutro"}. Nada além das linhas.',
          },
        ],
      });
      for await (const x of p.stream(req)) pedacos.push(x);
      const fins = pedacos.filter((x) => x.tipo === 'fim');
      expect(fins).toHaveLength(1);
      expect(pedacos.at(-1)?.tipo).toBe('fim');
      const texto = pedacos.map((x) => (x.tipo === 'texto' ? x.texto : '')).join('');
      const validas = texto
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l.startsWith('{'))
        .filter((l) => SegmentoSchema.safeParse(JSON.parse(l)).success);
      expect(validas.length).toBeGreaterThanOrEqual(2);
    });

    it('stream: informa a entrada antes do primeiro texto, para o custo de um stream interrompido', async () => {
      const p = o.criar();
      const pedacos: PedacoStream[] = [];
      for await (const x of p.stream(requisicao(o.modelo))) {
        pedacos.push(x);
        if (x.tipo === 'texto') break;
      }
      const antes = pedacos.find((x) => x.tipo === 'uso');
      expect(pedacos[0]?.tipo).toBe('uso');
      expect(
        (antes?.uso.entrada ?? 0) + (antes?.uso.cacheLeitura ?? 0) + (antes?.uso.cacheEscrita ?? 0),
      ).toBeGreaterThan(0);
    });

    it('informa o motivo de parada', async () => {
      expect((await o.criar().gerar(requisicao(o.modelo))).parada).toBe('fim');
    });

    it('modelo inexistente vira ErroProvedor do tipo requisicao, sem repetir', async () => {
      const p = o.criar();
      const erro = await p.gerar(requisicao('modelo-que-nao-existe')).catch((e: unknown) => e);
      expect(erro).toBeInstanceOf(ErroProvedor);
      expect((erro as ErroProvedor).tipo).toBe('requisicao');
      expect((erro as ErroProvedor).repetivel).toBe(false);
    });

    it('estourar o timeout vira ErroProvedor do tipo timeout, que o serviço pode repetir', async () => {
      const p = o.criar();
      const erro = await p
        .gerar(requisicao(o.modeloLento ?? o.modelo, { timeoutMs: 1 }))
        .catch((e: unknown) => e);
      expect(erro).toBeInstanceOf(ErroProvedor);
      expect((erro as ErroProvedor).tipo).toBe('timeout');
      expect((erro as ErroProvedor).repetivel).toBe(true);
    });

    it('nenhuma mensagem de erro carrega a chave', async () => {
      const p = o.criar();
      const erro = (await p.gerar(requisicao('modelo-que-nao-existe')).catch((e: unknown) => e)) as Error;
      expect(erro.message).not.toMatch(new RegExp(PADRAO_DE_CHAVE.source));
      for (const { variavelDaChave } of Object.values(PROVEDORES_CONHECIDOS)) {
        const chave = variavelDaChave && process.env[variavelDaChave];
        if (chave) expect(erro.message).not.toContain(chave);
      }
    });
  });
}
