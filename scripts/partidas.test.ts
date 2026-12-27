import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { EventoInterno } from '@pela-ordem/contracts';
import { FALA_SEM_FUNDAMENTACAO } from '@pela-ordem/engine';
import { describe, expect, it } from 'vitest';
import { carregarCaso } from '../apps/api/src/casos/carregar.ts';
import { criarLlmFake } from '../apps/api/src/llm/fabrica.ts';
import { RelogioVirtual } from '../apps/api/src/orquestrador/relogio.ts';
import { jogarRoteiro, lerRoteiro, type RoteiroDePartida } from './partida-roteirizada.ts';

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

describe('intervenção em dois passos, com o tempo que uma pessoa leva', () => {
  const medio = lerRoteiro(join(pasta, 'medio-acerta-tudo.json'));

  /** O roteiro que acerta tudo, em qualquer nível, com a explicação que o caso espera de cada armadilha. */
  function acertaTudo(nivel: 'FACIL' | 'MEDIO', reacaoSegundos: number, fundamentacaoSegundos: number) {
    const itens = caso.roteiro.filter((r) => r.niveis.includes(nivel) && r.fase === 'ACUSACAO');
    const roteiro: RoteiroDePartida = {
      ...medio,
      nivel,
      intervencoes: itens.map((r) => ({
        quando: { marcador: r.marcador },
        tipo: r.instrumentoCorreto === 'PELA_ORDEM' ? 'PELA_ORDEM' : 'PROTESTO_EM_ATA',
        texto: r.reacaoEsperada,
        reacaoSegundos,
        fundamentacaoSegundos,
      })),
    };
    return roteiro;
  }

  async function jogar(roteiro: RoteiroDePartida) {
    const { llm } = criarLlmFake();
    const avisos: string[] = [];
    const { partida } = await jogarRoteiro(roteiro, {
      caso,
      casoHash: hash,
      llm,
      relogio: new RelogioVirtual(),
      sessaoId: 'dois-passos',
      aoAviso: (m) => avisos.push(m),
      ate: 'veredito',
    });
    return { partida, avisos };
  }

  const instante = (ata: readonly EventoInterno[], tipo: EventoInterno['tipo']) =>
    ata.filter((e) => e.tipo === tipo).map((e) => e.em);

  it.each(['FACIL', 'MEDIO'] as const)(
    '%s: pedido 10 s depois da linha e explicação 30 s depois do pedido, em T1 e T2, valem 20 pontos',
    async (nivel) => {
      const { partida, avisos } = await jogar(acertaTudo(nivel, 10, 30));
      expect(avisos).toEqual([]);
      expect(partida.estado.pontos).toBe(20);
      expect(partida.estado.status).toBe('ENCERRADA');
      const pedidos = partida.ata.filter((e) => e.tipo === 'INTERVENCAO_PEDIDA');
      expect(pedidos).toHaveLength(2);
      // Confere que o tempo passou de verdade no relógio do jogo.
      for (const p of pedidos) {
        const linha = partida.ata.find((e) => e.seq === p.linhaContestadaSeq);
        expect(p.em - (linha?.em ?? 0)).toBe(10_000);
      }
      expect(
        instante(partida.ata, 'INTERVENCAO_FUNDAMENTADA').map((em, i) => em - (pedidos[i]?.em ?? 0)),
      ).toEqual([30_000, 30_000]);
    },
  );

  it.each(['FACIL', 'MEDIO'] as const)(
    '%s: nenhum segmento do promotor entra na ata entre o pedido e a decisão',
    async (nivel) => {
      const { partida } = await jogar(acertaTudo(nivel, 10, 30));
      let pausada = false;
      let decididas = 0;
      for (const e of partida.ata) {
        if (e.tipo === 'INTERVENCAO_PEDIDA') pausada = true;
        if (e.tipo === 'INTERVENCAO_DECIDIDA') {
          pausada = false;
          decididas++;
        }
        if (pausada) expect(e.tipo).not.toBe('SEGMENTO_FALADO');
      }
      expect(decididas).toBe(2);
    },
  );

  it('prazo vencido: indeferida, fala retomada, 0 pontos, e a partida chega ao veredito', async () => {
    const { partida, avisos } = await jogar(acertaTudo('MEDIO', 10, 50));
    const decisoes = partida.ata.filter((e) => e.tipo === 'INTERVENCAO_DECIDIDA');
    expect(decisoes).toHaveLength(2);
    for (const d of decisoes) {
      expect(d).toMatchObject({
        decisao: 'INDEFERIDA',
        fala: FALA_SEM_FUNDAMENTACAO,
        avaliadoPor: 'CODIGO',
      });
      expect(partida.ata.find((e) => e.seq === d.seq + 1)?.tipo).toBe('FALA_RETOMADA');
    }
    const pedidos = instante(partida.ata, 'INTERVENCAO_PEDIDA');
    expect(decisoes.map((d, i) => d.em - (pedidos[i] ?? 0))).toEqual([45_000, 45_000]);
    expect(avisos).toEqual(
      Array(2).fill('fundamentação recusada: O prazo para fundamentar a intervenção acabou.'),
    );
    expect(partida.estado.pontos).toBe(0);
    expect(partida.estado.veredito).not.toBeNull();
    expect(partida.estado.status).toBe('ENCERRADA');
  });
});
