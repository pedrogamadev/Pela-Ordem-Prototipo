import type { Autor, Decisao, Emocao, EventoPublico, FaseId, TipoIntervencao } from '@pela-ordem/contracts';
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
};

export type ItemDaAta =
  | ({ tipo: 'LINHA' } & LinhaDaAta)
  | { tipo: 'FASE'; seq: number; fase: FaseId }
  | { tipo: 'AVISO'; seq: number; texto: string };

const AUTOR_DA_ATA: Record<Autor, string> = {
  JUIZ: 'Juiz',
  PROMOTOR: 'Promotor',
  DEFESA: 'Você',
  TESTEMUNHA: 'Testemunha',
  REU: 'Réu',
};
export const nomeDoAutor = (autor: Autor) => AUTOR_DA_ATA[autor];

/** Os eventos que viram linha na ata da tela, na ordem. Votos e veredito têm tela própria. */
export function itensDaAta(eventos: readonly EventoPublico[]): ItemDaAta[] {
  const pedidos = new Map<number, TipoIntervencao>();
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

/** Só as falas, para achar a linha que um comentário ou um jurado cita. */
export function linhaPorSeq(eventos: readonly EventoPublico[]): Map<number, LinhaDaAta> {
  return new Map(itensDaAta(eventos).flatMap((i) => (i.tipo === 'LINHA' ? [[i.seq, i]] : [])));
}
