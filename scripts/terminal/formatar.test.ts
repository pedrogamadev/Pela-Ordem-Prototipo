import type { Autor, EventoInterno } from '@pela-ordem/contracts';
import { estadoInicial } from '@pela-ordem/engine';
import { describe, expect, it } from 'vitest';
import { carregarCaso } from '../../apps/api/src/casos/carregar.ts';
import { formatarEvento } from './formatar.ts';

const elenco = (id: string) => carregarCaso(id).caso.personagens;

describe('eventos no terminal', () => {
  it('avisa que a acusação terminou e quanto tempo resta para a última contestação', () => {
    const ev = {
      tipo: 'FALA_CONCLUIDA',
      seq: 30,
      em: 1_000,
      participante: 'ACUSACAO',
      encerraEm: 11_000,
    } as const;
    expect(formatarEvento(ev, estadoInicial(), elenco('01-bar-da-esquina'))).toMatch(
      /acusação terminou.*0:10.*contestação/,
    );
  });

  it.each([
    ['01-bar-da-esquina', 'Promotor', 'Juíza'],
    ['02-vigia-da-fabrica', 'Promotora', 'Juiz'],
  ])('%s: quem acusa é %s, e quem decide é %s', (id, promotor, juiz) => {
    const mostrar = (ev: EventoInterno) => formatarEvento(ev, estadoInicial(), elenco(id));
    const fala = (autor: Autor): EventoInterno => ({
      tipo: 'SEGMENTO_FALADO',
      seq: 8,
      em: 1_000,
      autor,
      texto: 'Senhores jurados.',
      emocao: 'neutro',
      alegacoes: [],
      destacar: false,
    });
    expect(mostrar(fala('PROMOTOR'))).toBe(`[8] ${promotor} (tom neutro): Senhores jurados.`);
    expect(mostrar(fala('JUIZ'))).toBe(`[8] ${juiz} (tom neutro): Senhores jurados.`);
    const decisao: EventoInterno = {
      tipo: 'INTERVENCAO_DECIDIDA',
      seq: 9,
      em: 2_000,
      intervencaoSeq: 7,
      decisao: 'DEFERIDA',
      fala: 'Defiro.',
      correcaoCerta: true,
      motivo: 'corrigiu',
      avaliadoPor: 'JUIZ_IA',
    };
    expect(mostrar(decisao)).toBe(`[9] ${juiz} (deferida): Defiro.`);
  });
});
