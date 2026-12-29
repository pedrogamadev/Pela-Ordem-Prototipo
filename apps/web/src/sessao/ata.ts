import type {
  Autor,
  Decisao,
  Emocao,
  EventoPublico,
  FaseId,
  PersonagensDoAluno,
  TipoIntervencao,
} from '@pela-ordem/contracts';
import { NOME_DO_INSTRUMENTO } from '../lib/formato.ts';

export type LinhaDaAta = {
  seq: number;
  em: number;
  autor: Autor;
  texto: string;
  /** O que a linha é: fala, pergunta 2, pela ordem, deferida... */
  etiqueta: string;
  emocao?: Emocao;
  /** Marca do nível Fácil. A tela não diz por quê. */
  destacar?: boolean;
  decisao?: Decisao;
  /** Só nas linhas do promotor: o que a defesa já pediu contra ela. `null` = o juiz ainda não decidiu. */
  contestacoes?: { instrumento: TipoIntervencao; decisao: Decisao | null }[];
};

export type ItemDaAta =
  | ({ tipo: 'LINHA' } & LinhaDaAta)
  | { tipo: 'FASE'; seq: number; fase: FaseId }
  | { tipo: 'AVISO'; seq: number; texto: string };

/** Quem tem cargo no caso. Serve tanto o elenco do plenário quanto o do cartaz. */
export type ComCargo = Pick<PersonagensDoAluno, 'juiz' | 'promotor'>;

/** Sem o caso, como logo depois de um F5, vale o nome do lado, que não supõe o gênero de ninguém. */
export const cargoDoPromotor = (pessoas: ComCargo | undefined) => pessoas?.promotor.cargo ?? 'Acusação';

/** Como a tela chama quem falou. O juiz e o promotor, pelo cargo que está no caso. */
export function nomeDoAutor(autor: Autor, pessoas: ComCargo | undefined): string {
  switch (autor) {
    case 'JUIZ':
      return pessoas?.juiz.cargo ?? 'Presidência';
    case 'PROMOTOR':
      return cargoDoPromotor(pessoas);
    case 'DEFESA':
      return 'Você';
    case 'TESTEMUNHA':
      return 'Testemunha';
    case 'REU':
      return 'Réu';
  }
}

/** Os eventos que viram linha na ata da tela, na ordem. Votos e veredito têm tela própria. */
export function itensDaAta(eventos: readonly EventoPublico[]): ItemDaAta[] {
  const pedidos = new Map<number, TipoIntervencao>();
  const contestacoes = contestacoesPorLinha(eventos);
  return eventos.flatMap((ev): ItemDaAta[] => {
    const base = { tipo: 'LINHA' as const, seq: ev.seq, em: ev.em };
    switch (ev.tipo) {
      case 'FASE_INICIADA':
        return ev.fase === 'ENCERRADA' ? [] : [{ tipo: 'FASE', seq: ev.seq, fase: ev.fase }];
      case 'SEGMENTO_FALADO':
        return [
          {
            ...base,
            autor: ev.autor,
            texto: ev.texto,
            etiqueta: 'fala',
            emocao: ev.emocao,
            destacar: ev.destacar,
            contestacoes: contestacoes.get(ev.seq) ?? [],
          },
        ];
      case 'PERGUNTA_FEITA':
        return [{ ...base, autor: 'DEFESA', texto: ev.texto, etiqueta: `pergunta ${ev.numero}` }];
      case 'FALA_DO_ALUNO':
        return [{ ...base, autor: 'DEFESA', texto: ev.texto, etiqueta: 'defesa' }];
      case 'INTERVENCAO_PEDIDA':
        pedidos.set(ev.seq, ev.intervencao);
        return [
          {
            ...base,
            autor: 'DEFESA',
            texto:
              ev.intervencao === 'PELA_ORDEM'
                ? 'Pela ordem, Excelência!'
                : 'Protesto, Excelência! Conste em ata.',
            etiqueta: NOME_DO_INSTRUMENTO[ev.intervencao].toLowerCase(),
          },
        ];
      case 'INTERVENCAO_FUNDAMENTADA': {
        const pedido = pedidos.get(ev.intervencaoSeq);
        return [
          {
            ...base,
            autor: 'DEFESA',
            texto: ev.transcricao,
            etiqueta: pedido ? `${NOME_DO_INSTRUMENTO[pedido].toLowerCase()} · explicação` : 'explicação',
          },
        ];
      }
      case 'INTERVENCAO_DECIDIDA':
        return [
          {
            ...base,
            autor: 'JUIZ',
            texto: ev.fala,
            etiqueta: ev.decisao === 'DEFERIDA' ? 'deferida' : 'indeferida',
            decisao: ev.decisao,
          },
        ];
      case 'TEMPO_ESGOTADO':
        return [{ tipo: 'AVISO', seq: ev.seq, texto: 'Tempo esgotado' }];
      default:
        return [];
    }
  });
}

function contestacoesPorLinha(eventos: readonly EventoPublico[]) {
  const decisoes = new Map(
    eventos.flatMap((ev) => (ev.tipo === 'INTERVENCAO_DECIDIDA' ? [[ev.intervencaoSeq, ev.decisao]] : [])),
  );
  const saida = new Map<number, NonNullable<LinhaDaAta['contestacoes']>>();
  for (const ev of eventos) {
    if (ev.tipo !== 'INTERVENCAO_PEDIDA') continue;
    const daLinha = saida.get(ev.linhaContestadaSeq) ?? [];
    daLinha.push({ instrumento: ev.intervencao, decisao: decisoes.get(ev.seq) ?? null });
    saida.set(ev.linhaContestadaSeq, daLinha);
  }
  return saida;
}

/** Só as falas, para achar a linha que um comentário ou um jurado cita. */
export function linhaPorSeq(eventos: readonly EventoPublico[]): Map<number, LinhaDaAta> {
  return new Map(itensDaAta(eventos).flatMap((i) => (i.tipo === 'LINHA' ? [[i.seq, i]] : [])));
}
