import type { Alegacao, Comando, EventoInterno } from '@pela-ordem/contracts';
import { aplicar, decide, type Estado, estadoInicial, evolve, projetarPublico } from '@pela-ordem/engine';
import { describe, expect, it } from 'vitest';
import { acoesPossiveis, INSTRUMENTOS } from './acoes.ts';

/** Servidor e navegador lado a lado: o motor decide com o estado interno, a tela só vê o público. */
class Mesa {
  interno: Estado = estadoInicial();
  tela: Estado = estadoInicial();
  ata: EventoInterno[] = [];
  agora = 1_000_000;

  fazer(cmd: Comando): number {
    const r = aplicar(this.interno, cmd, this.agora);
    if (!r.ok) throw new Error(`${cmd.tipo}: ${r.erro.mensagem}`);
    this.interno = r.valor.estado;
    for (const ev of r.valor.eventos) {
      this.ata.push(ev);
      const publico = projetarPublico(ev, this.interno);
      if (publico) this.tela = evolve(this.tela, publico);
    }
    this.conferir();
    return r.valor.eventos[0]?.seq ?? 0;
  }

  /** O que a tela libera é exatamente o que o motor aceitaria agora. */
  conferir() {
    const aceita = (cmd: Comando) => decide(this.interno, cmd, { agora: this.agora }).ok;
    const a = acoesPossiveis(this.tela);
    const onde = `depois de ${this.ata.at(-1)?.tipo}`;
    expect(a.perguntar, onde).toBe(aceita({ tipo: 'PERGUNTAR', texto: 'x' }));
    expect(a.falar, onde).toBe(aceita({ tipo: 'FALAR', texto: 'x' }));
    expect(a.encerrarInquiricao || a.encerrarDefesa, onde).toBe(
      aceita({ tipo: 'ENCERRAR_FALA', participante: 'DEFESA' }),
    );
    for (const ev of this.ata) {
      if (ev.tipo === 'SEGMENTO_FALADO')
        for (const intervencao of INSTRUMENTOS)
          expect(a.contestar[ev.seq]?.includes(intervencao) ?? false, `${onde}, linha ${ev.seq}`).toBe(
            aceita({ tipo: 'PEDIR_INTERVENCAO', intervencao, linhaContestadaSeq: ev.seq }),
          );
      if (ev.tipo === 'INTERVENCAO_PEDIDA')
        expect(a.explicar === ev.seq, onde).toBe(
          aceita({ tipo: 'FUNDAMENTAR_INTERVENCAO', intervencaoSeq: ev.seq, transcricao: 'x' }),
        );
    }
    return a;
  }

  get acoes() {
    return acoesPossiveis(this.tela);
  }
}

const NADA = {
  perguntar: false,
  encerrarInquiricao: false,
  contestar: {},
  explicar: null,
  falar: false,
  encerrarDefesa: false,
};
const segmento = (
  autor: 'JUIZ' | 'PROMOTOR' | 'TESTEMUNHA',
  texto = 'Fala.',
  alegacoes: Alegacao[] = [],
): Comando => ({ tipo: 'REGISTRAR_SEGMENTO', autor, texto, emocao: 'neutro', alegacoes, destacar: false });
const decisao = (intervencaoSeq: number): Comando => ({
  tipo: 'REGISTRAR_DECISAO',
  intervencaoSeq,
  decisao: 'INDEFERIDA',
  fala: 'Indefiro.',
  correcaoCerta: null,
  motivo: 'm',
  avaliadoPor: 'CODIGO',
});

function aberta(): Mesa {
  const m = new Mesa();
  m.fazer({
    tipo: 'INICIAR_SESSAO',
    casoId: '01',
    casoVersao: 1,
    casoHash: 'h',
    nivel: 'MEDIO',
    semente: 1,
    ritoVersao: 'juri-prototipo@1',
  });
  return m;
}
function naInquiricao(): Mesa {
  const m = aberta();
  m.fazer({ tipo: 'ENCERRAR_FALA', participante: 'JUIZ' });
  return m;
}
function naAcusacao(): Mesa {
  const m = naInquiricao();
  m.fazer({ tipo: 'ENCERRAR_FALA', participante: 'DEFESA' });
  return m;
}
function naDefesa(): Mesa {
  const m = naAcusacao();
  m.fazer(segmento('PROMOTOR'));
  m.fazer({ tipo: 'ENCERRAR_FALA', participante: 'ACUSACAO' });
  return m;
}

describe('ações possíveis em cada fase, iguais às que o motor aceita', () => {
  it('antes de começar e na abertura: nada', () => {
    expect(acoesPossiveis(estadoInicial())).toEqual(NADA);
    expect(aberta().acoes).toEqual(NADA);
  });

  it('inquirição: perguntar e encerrar; enquanto a testemunha responde, nada', () => {
    const m = naInquiricao();
    expect(m.acoes).toEqual({ ...NADA, perguntar: true, encerrarInquiricao: true });
    m.fazer({ tipo: 'PERGUNTAR', texto: 'A senhora viu o rosto?' });
    expect(m.acoes).toEqual(NADA);
    m.fazer(segmento('TESTEMUNHA'));
    expect(m.acoes.perguntar).toBe(true);
  });

  it('inquirição: a 6ª resposta passa a palavra à acusação', () => {
    const m = naInquiricao();
    for (let i = 0; i < 6; i++) {
      m.fazer({ tipo: 'PERGUNTAR', texto: 'E então?' });
      m.fazer(segmento('TESTEMUNHA'));
    }
    expect(m.tela.fase).toBe('ACUSACAO');
    expect(m.acoes).toEqual(NADA);
  });

  it('acusação sem pausa: cada linha do promotor com os dois instrumentos, e só as dele', () => {
    const m = naInquiricao();
    m.fazer({ tipo: 'PERGUNTAR', texto: 'E então?' });
    m.fazer(segmento('TESTEMUNHA'));
    m.fazer({ tipo: 'ENCERRAR_FALA', participante: 'DEFESA' });
    const a = m.fazer(segmento('PROMOTOR'));
    const b = m.fazer(segmento('PROMOTOR'));
    expect(m.acoes).toEqual({
      ...NADA,
      contestar: { [a]: ['PELA_ORDEM', 'PROTESTO_EM_ATA'], [b]: ['PELA_ORDEM', 'PROTESTO_EM_ATA'] },
    });
  });

  it('acusação com pausa: só explicar; enviada a explicação, nada até o juiz decidir', () => {
    const m = naAcusacao();
    const linha = m.fazer(segmento('PROMOTOR'));
    const pedido = m.fazer({
      tipo: 'PEDIR_INTERVENCAO',
      intervencao: 'PELA_ORDEM',
      linhaContestadaSeq: linha,
    });
    expect(m.acoes).toEqual({ ...NADA, explicar: pedido });
    m.fazer({ tipo: 'FUNDAMENTAR_INTERVENCAO', intervencaoSeq: pedido, transcricao: 'Não foi isso.' });
    expect(m.acoes).toEqual(NADA);
    m.fazer(decisao(pedido));
    // A mesma linha ainda aceita o outro instrumento.
    expect(m.acoes.contestar).toEqual({ [linha]: ['PROTESTO_EM_ATA'] });
  });

  it('depois da última linha: dá para contestar qualquer linha do promotor até a fase encerrar', () => {
    const m = naAcusacao();
    const linha = m.fazer(segmento('PROMOTOR'));
    m.fazer({ tipo: 'CONCLUIR_FALA', participante: 'ACUSACAO' });
    expect(m.acoes).toEqual({ ...NADA, contestar: { [linha]: ['PELA_ORDEM', 'PROTESTO_EM_ATA'] } });
    const pedido = m.fazer({
      tipo: 'PEDIR_INTERVENCAO',
      intervencao: 'PELA_ORDEM',
      linhaContestadaSeq: linha,
    });
    m.fazer({ tipo: 'FUNDAMENTAR_INTERVENCAO', intervencaoSeq: pedido, transcricao: 'x' });
    m.fazer(decisao(pedido));
    expect(m.acoes).toEqual({ ...NADA, contestar: { [linha]: ['PROTESTO_EM_ATA'] } });
    m.fazer({ tipo: 'ENCERRAR_FALA', participante: 'ACUSACAO' });
    expect(m.acoes.contestar).toEqual({});
  });

  it('defesa: falar e encerrar, e as linhas do promotor não se contestam mais', () => {
    const m = naDefesa();
    expect(m.acoes).toEqual({ ...NADA, falar: true, encerrarDefesa: true });
    m.fazer({ tipo: 'FALAR', texto: 'Senhores jurados.' });
    expect(m.acoes.falar).toBe(true);
  });

  it('votação e fim: nada', () => {
    const m = naDefesa();
    m.fazer({ tipo: 'ENCERRAR_FALA', participante: 'DEFESA' });
    expect(m.acoes).toEqual(NADA);
    const voto = {
      materialidade: 'SIM' as const,
      autoria: 'NAO' as const,
      absolve: 'SIM' as const,
      opiniao: 'x',
      pesouMais: [],
    };
    m.fazer({
      tipo: 'REGISTRAR_VOTOS',
      votos: { J1: voto, J2: voto, J3: voto, J4: voto, J5: voto, J6: voto, J7: voto },
    });
    expect(m.tela.status).toBe('ENCERRADA');
    expect(m.acoes).toEqual(NADA);
  });
});
