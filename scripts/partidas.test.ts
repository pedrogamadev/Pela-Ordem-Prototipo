import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { carregarCaso } from '../apps/api/src/casos/carregar.ts';
import { criarLlmFake } from '../apps/api/src/llm/fabrica.ts';
import { RelogioVirtual } from '../apps/api/src/orquestrador/relogio.ts';
import { jogarRoteiro, lerRoteiro } from './partida-roteirizada.ts';

const pasta = join(import.meta.dirname, 'partidas');
const roteiros = readdirSync(pasta).filter((f) => f.endsWith('.json'));
const { caso, hash } = carregarCaso('01-bar-da-esquina');

describe('partidas roteirizadas com o provedor fake', () => {
  it('existem as três partidas do M3', () => {
    expect(roteiros.sort()).toEqual([
      'facil-sem-reagir.json',
      'medio-acerta-tudo.json',
      'medio-instrumento-errado.json',
    ]);
  });

  for (const arquivo of roteiros) {
    it(`${arquivo}: chega ao veredito esperado com os pontos esperados`, async () => {
      const roteiro = lerRoteiro(join(pasta, arquivo));
      const { llm, registro } = criarLlmFake();
      const avisos: string[] = [];
      const { partida, avaliacao } = await jogarRoteiro(roteiro, {
        caso,
        casoHash: hash,
        llm,
        relogio: new RelogioVirtual(),
        sessaoId: arquivo,
        aoAviso: (m) => avisos.push(m),
      });
      expect(avisos).toEqual([]);
      expect(partida.estado.veredito).toBe(roteiro.esperado.veredito);
      expect(partida.estado.pontos).toBe(roteiro.esperado.pontos);
      expect(partida.estado.status).toBe('ENCERRADA');
      expect(avaliacao?.comentariosDescartados).toBe(1);
      expect(registro.chamadas.length).toBeLessThanOrEqual(60);
      expect(registro.chamadas.every((c) => c.sucesso)).toBe(true);
    });
  }

  it('a frase plantada sai exatamente como no caso, numa linha própria', async () => {
    const roteiro = lerRoteiro(join(pasta, 'medio-acerta-tudo.json'));
    const { llm } = criarLlmFake();
    const { partida } = await jogarRoteiro(roteiro, {
      caso,
      casoHash: hash,
      llm,
      relogio: new RelogioVirtual(),
      sessaoId: 'frase',
      ate: 'antes-dos-quesitos',
    });
    const t1 = caso.roteiro.find((r) => r.id === 'R1-MEDIO');
    const linha = partida.ata.find((e) => e.tipo === 'SEGMENTO_FALADO' && e.texto === t1?.falaRoteirizada);
    expect(linha?.tipo === 'SEGMENTO_FALADO' && linha.alegacoes.map((a) => a.fatoId)).toEqual(['F7', 'F8']);
    expect(partida.ata.some((e) => e.tipo === 'SEGMENTO_FALADO' && e.texto.includes('{{'))).toBe(false);
  });
});
