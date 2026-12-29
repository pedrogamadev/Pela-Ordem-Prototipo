import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { EventoInterno, EventoPublico } from '@pela-ordem/contracts';
import { type Estado, estadoInicial, evolve, projetarPublico } from '@pela-ordem/engine';
import { describe, expect, it } from 'vitest';
import { carregarCaso } from '../apps/api/src/casos/carregar.ts';
import { criarLlmFake } from '../apps/api/src/llm/fabrica.ts';
import { RelogioVirtual } from '../apps/api/src/orquestrador/relogio.ts';
import { jogarRoteiro, lerRoteiro } from './partida-roteirizada.ts';

const pasta = join(import.meta.dirname, 'partidas');
const roteiros = readdirSync(pasta).filter((f) => f.endsWith('.json'));
const { caso, hash } = carregarCaso('01-bar-da-esquina');

/** Tudo o que a tela mostra ou usa para decidir o que o aluno pode fazer. */
const visivel = (e: Estado) => ({
  status: e.status,
  casoId: e.sessao?.casoId,
  nivel: e.sessao?.nivel,
  fase: e.fase,
  fasesOcorridas: e.fasesOcorridas,
  comAPalavra: e.comAPalavra,
  prazoEm: e.prazoEm,
  pausa: e.pausa,
  encerraEm: e.encerraEm,
  perguntas: e.perguntas,
  linhas: Object.values(e.linhas).map(({ seq, autor, fase }) => ({ seq, autor, fase })),
  intervencoes: e.intervencoes,
  veredito: e.veredito,
});

describe('o mesmo evolve no servidor e no navegador', () => {
  it.each(roteiros)(
    '%s: ata interna e ata pública dão o mesmo estado visível, evento a evento',
    async (arquivo) => {
      const ata: { interno: EventoInterno; publico: EventoPublico | null }[] = [];
      const roteiro = lerRoteiro(join(pasta, arquivo));
      const { caso, hash } = carregarCaso(roteiro.caso);
      const { partida } = await jogarRoteiro(roteiro, {
        caso,
        casoHash: hash,
        llm: criarLlmFake().llm,
        relogio: new RelogioVirtual(),
        sessaoId: arquivo,
        // A projeção do momento do evento, como o servidor publica.
        aoEvento: (interno, estado) => ata.push({ interno, publico: projetarPublico(interno, estado) }),
      });
      let servidor = estadoInicial();
      let navegador = estadoInicial();
      for (const { interno, publico } of ata) {
        servidor = evolve(servidor, interno);
        if (publico) navegador = evolve(navegador, publico);
        expect(visivel(navegador), `depois do evento ${interno.seq} (${interno.tipo})`).toEqual(
          visivel(servidor),
        );
      }
      expect(visivel(navegador)).toEqual(visivel(partida.estado));
      expect(navegador.veredito).not.toBeNull();
    },
  );

  it('o que o navegador não recebe fica vazio, em vez de inventado', async () => {
    const { partida } = await jogarRoteiro(lerRoteiro(join(pasta, 'medio-acerta-tudo.json')), {
      caso,
      casoHash: hash,
      llm: criarLlmFake().llm,
      relogio: new RelogioVirtual(),
      sessaoId: 'vazio',
    });
    const publica = partida.ata.map((ev) => projetarPublico(ev, partida.estado)).filter((ev) => ev !== null);
    const navegador = publica.reduce(evolve, estadoInicial());
    expect(navegador.sessao).toEqual({ casoId: caso.ficha.id, nivel: 'MEDIO' });
    expect(Object.values(navegador.linhas).every((l) => l.alegacoes.length === 0)).toBe(true);
    expect(navegador.armadilhasPontuadas).toEqual([]);
    expect(navegador.votos).toBeNull();
    // Os pontos só chegam na ata do resultado, projetada depois do veredito.
    expect(navegador.pontos).toBe(partida.estado.pontos);
  });
});
