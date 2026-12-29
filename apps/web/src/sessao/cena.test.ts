import type { EventoPublico } from '@pela-ordem/contracts';
import { estadoInicial, evolve } from '@pela-ordem/engine';
import { describe, expect, it } from 'vitest';
import { itensDaAta, nomeDoAutor } from './ata.ts';
import { avisoDaVez, cenaAtual } from './cena.ts';

type SemSeq<E> = E extends unknown ? Omit<E, 'seq' | 'em'> : never;
/** Numera de 1 em diante. */
const ata = (...eventos: SemSeq<EventoPublico>[]) =>
  eventos.map((ev, i) => ({ ...ev, seq: i + 1, em: 1_000 }) as EventoPublico);
const ver = (eventos: EventoPublico[]) => {
  const estado = eventos.reduce(evolve, estadoInicial());
  return { cena: cenaAtual(eventos, estado), aviso: avisoDaVez(estado) };
};
const fala = (autor: 'JUIZ' | 'PROMOTOR' | 'TESTEMUNHA', texto: string) =>
  ({ tipo: 'SEGMENTO_FALADO', autor, texto, emocao: 'neutro', destacar: false }) as const;

const inquiricao = [
  { tipo: 'SESSAO_INICIADA', casoId: '01', nivel: 'FACIL' },
  { tipo: 'FASE_INICIADA', fase: 'ABERTURA', prazoEm: null },
  fala('JUIZ', 'Com a palavra, a defesa.'),
  { tipo: 'FASE_INICIADA', fase: 'INQUIRICAO', prazoEm: null },
  { tipo: 'PALAVRA_CONCEDIDA', participante: 'DEFESA' },
] as const;
const acusacao = [
  ...inquiricao,
  { tipo: 'FASE_INICIADA', fase: 'ACUSACAO', prazoEm: 300_000 },
  { tipo: 'PALAVRA_CONCEDIDA', participante: 'ACUSACAO' },
  fala('PROMOTOR', 'Linha 1.'), // seq 8
] as const;
const pedido = [
  {
    tipo: 'INTERVENCAO_PEDIDA',
    intervencao: 'PELA_ORDEM',
    linhaContestadaSeq: 8,
    prazoFundamentacaoEm: 46_000,
  }, // seq 9
  { tipo: 'FALA_PAUSADA', participante: 'ACUSACAO' },
] as const;
const decisao = [
  { tipo: 'INTERVENCAO_FUNDAMENTADA', intervencaoSeq: 9, transcricao: 'Não foi isso.' },
  { tipo: 'INTERVENCAO_DECIDIDA', intervencaoSeq: 9, decisao: 'DEFERIDA', fala: 'Defiro.' },
  { tipo: 'FALA_RETOMADA', participante: 'ACUSACAO', prazoEm: 300_000 },
] as const;

describe('cena do plenário', () => {
  it('inquirição: testemunha ao lado, e a vez é da defesa', () => {
    const { cena, aviso } = ver(ata(...inquiricao));
    expect(cena).toMatchObject({ falando: 'DEFESA', convidado: 'TESTEMUNHA', balao: null, pergunta: null });
    expect(cena.juiz?.texto).toBe('Com a palavra, a defesa.');
    expect(aviso.minhaVez).toBe(true);
  });

  it('pergunta sem resposta: o balão espera, sem repetir a resposta anterior', () => {
    const pergunta = (numero: number) =>
      [
        { tipo: 'PERGUNTA_FEITA', numero, texto: `Pergunta ${numero}?` },
        { tipo: 'PALAVRA_CONCEDIDA', participante: 'TESTEMUNHA' },
      ] as const;
    const uma = [...inquiricao, ...pergunta(1), fala('TESTEMUNHA', 'Resposta 1.')] as const;
    expect(ver(ata(...uma)).cena).toMatchObject({ balao: { texto: 'Resposta 1.' }, pergunta: 'Pergunta 1?' });
    const { cena, aviso } = ver(ata(...uma, ...pergunta(2)));
    expect(cena).toMatchObject({ falando: 'TESTEMUNHA', balao: null, pergunta: 'Pergunta 2?' });
    expect(aviso.minhaVez).toBe(false);
  });

  it('quando a vez é da defesa, a faixa diz sempre "Sua vez", e nunca quando não é', () => {
    const fim = { tipo: 'FALA_CONCLUIDA', participante: 'ACUSACAO', encerraEm: 11_000 } as const;
    const defesa = [
      { tipo: 'FASE_INICIADA', fase: 'DEFESA', prazoEm: 600_000 },
      { tipo: 'PALAVRA_CONCEDIDA', participante: 'DEFESA' },
    ] as const;
    const minhas = [inquiricao, [...acusacao, fim], [...acusacao, ...pedido], [...acusacao, ...defesa]];
    for (const eventos of minhas)
      expect(ver(ata(...eventos)).aviso).toMatchObject({ minhaVez: true, titulo: 'Sua vez' });
    const deOutros = [inquiricao.slice(0, 3), acusacao, [...acusacao, ...pedido, decisao[0]]];
    for (const eventos of deOutros) {
      const { aviso } = ver(ata(...eventos));
      expect(aviso.minhaVez).toBe(false);
      expect(aviso.titulo).not.toContain('Sua vez');
    }
  });

  it('acusação: o réu entra, e o balão é a última linha do promotor', () => {
    const { cena } = ver(ata(...acusacao, fala('PROMOTOR', 'Linha 2.')));
    expect(cena).toMatchObject({ falando: 'PROMOTOR', convidado: 'REU', balao: { texto: 'Linha 2.' } });
  });

  it('promotor terminou: ninguém está falando, a última linha fica à vista e a tela chama para contestar', () => {
    const fim = { tipo: 'FALA_CONCLUIDA', participante: 'ACUSACAO', encerraEm: 11_000 } as const;
    const { cena, aviso } = ver(ata(...acusacao, fim));
    expect(cena).toMatchObject({ falando: null, balao: { texto: 'Linha 1.' } });
    expect(aviso).toMatchObject({ minhaVez: true, texto: expect.stringContaining('A acusação terminou') });
  });

  it('na pausa a palavra é da defesa, depois do juiz', () => {
    expect(ver(ata(...acusacao, ...pedido))).toMatchObject({
      cena: { falando: 'DEFESA', balao: { texto: 'Linha 1.' } },
      aviso: { minhaVez: true },
    });
    expect(ver(ata(...acusacao, ...pedido, decisao[0]))).toMatchObject({
      cena: { falando: 'JUIZ' },
      aviso: { minhaVez: false },
    });
  });

  it('a decisão fica à vista mesmo com a acusação retomando na hora, e some duas falas depois', () => {
    const decidida = [...acusacao, ...pedido, ...decisao, fala('PROMOTOR', 'Linha 2.')] as const;
    expect(ver(ata(...decidida)).cena).toMatchObject({
      falando: 'PROMOTOR',
      juiz: { decisao: 'DEFERIDA', texto: 'Defiro.' },
      balao: { texto: 'Linha 2.' },
    });
    const depois = [...decidida, fala('PROMOTOR', 'Linha 3.'), fala('PROMOTOR', 'Linha 4.')] as const;
    expect(ver(ata(...depois)).cena.juiz).toBeNull();
    const defesa = { tipo: 'FASE_INICIADA', fase: 'DEFESA', prazoEm: 600_000 } as const;
    expect(ver(ata(...decidida, defesa)).cena.juiz).toBeNull();
  });

  it('a fala do juiz passa pela troca de fase que ela anuncia, e some na seguinte', () => {
    expect(ver(ata(...inquiricao)).cena.juiz?.texto).toBe('Com a palavra, a defesa.');
    // Inquirição encerrada sem nenhuma pergunta: ninguém falou por cima do anúncio dela.
    expect(ver(ata(...acusacao)).cena.juiz).toBeNull();
  });
});

describe('ata da tela', () => {
  it('o juiz e o promotor são chamados pelo cargo do caso, e sem o caso, pelo lado', () => {
    const elenco = (promotor: 'Promotor' | 'Promotora', juiz: 'Juiz' | 'Juíza') => ({
      promotor: { id: 'p', nome: 'P', cargo: promotor },
      juiz: { id: 'j', nome: 'J', cargo: juiz },
    });
    const nomes = (pessoas?: ReturnType<typeof elenco>) =>
      (['PROMOTOR', 'JUIZ', 'DEFESA'] as const).map((autor) => nomeDoAutor(autor, pessoas));
    expect(nomes(elenco('Promotor', 'Juíza'))).toEqual(['Promotor', 'Juíza', 'Você']);
    expect(nomes(elenco('Promotora', 'Juiz'))).toEqual(['Promotora', 'Juiz', 'Você']);
    expect(nomes()).toEqual(['Acusação', 'Presidência', 'Você']);
  });

  it('a linha contestada diz com o que foi contestada e o que o juiz decidiu', () => {
    const linha = (eventos: EventoPublico[]) =>
      itensDaAta(eventos).find((i) => i.tipo === 'LINHA' && i.seq === 8);
    expect(linha(ata(...acusacao))).toMatchObject({ contestacoes: [] });
    expect(linha(ata(...acusacao, ...pedido))).toMatchObject({
      contestacoes: [{ instrumento: 'PELA_ORDEM', decisao: null }],
    });
    expect(linha(ata(...acusacao, ...pedido, ...decisao))).toMatchObject({
      contestacoes: [{ instrumento: 'PELA_ORDEM', decisao: 'DEFERIDA' }],
    });
  });
});
