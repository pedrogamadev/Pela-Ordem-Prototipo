import type {
  Alegacao,
  Comando,
  EventoInterno,
  MetricasFala,
  Nivel,
  TipoIntervencao,
  VotoJurado,
  VotosDoJuri,
} from '@pela-ordem/contracts';
import { aplicar } from './decide.ts';
import { type Estado, estadoInicial } from './estado.ts';

/** Mesa de testes: aplica comandos com um relógio manual e guarda a ata. Só para testes. */
export class Mesa {
  estado: Estado = estadoInicial();
  ata: EventoInterno[] = [];
  agora = 1_000_000;

  passar(ms: number): this {
    this.agora += ms;
    return this;
  }

  ok(cmd: Comando): EventoInterno[] {
    const r = aplicar(this.estado, cmd, this.agora);
    if (!r.ok) throw new Error(`${cmd.tipo} recusado: ${r.erro.codigo} ${r.erro.mensagem}`);
    this.estado = r.valor.estado;
    this.ata.push(...r.valor.eventos);
    return r.valor.eventos;
  }

  /** Os dois passos da intervenção, um logo depois do outro. Devolve o evento do pedido. */
  intervir(i: {
    intervencao: TipoIntervencao;
    linhaContestadaSeq: number;
    transcricao: string;
    metricas?: MetricasFala;
  }): EventoInterno {
    const { transcricao, metricas, ...passo1 } = i;
    const [pedido] = this.ok({ tipo: 'PEDIR_INTERVENCAO', ...passo1 });
    if (!pedido) throw new Error('sem pedido');
    this.ok({
      tipo: 'FUNDAMENTAR_INTERVENCAO',
      intervencaoSeq: pedido.seq,
      transcricao,
      ...(metricas ? { metricas } : {}),
    });
    return pedido;
  }

  recusa(cmd: Comando): string {
    const r = aplicar(this.estado, cmd, this.agora);
    if (r.ok) throw new Error(`${cmd.tipo} deveria ser recusado`);
    return r.erro.codigo;
  }

  ultimo(): EventoInterno {
    const e = this.ata.at(-1);
    if (!e) throw new Error('ata vazia');
    return e;
  }
}

export function iniciar(
  mesa: Mesa,
  nivel: Nivel = 'MEDIO',
  ritoVersao = 'juri-prototipo@1',
  semente = 42,
): Mesa {
  mesa.ok({
    tipo: 'INICIAR_SESSAO',
    casoId: 'teste',
    casoVersao: 1,
    casoHash: 'h',
    nivel,
    semente,
    ritoVersao,
  });
  return mesa;
}

export function seg(
  autor: 'JUIZ' | 'PROMOTOR' | 'TESTEMUNHA',
  texto: string,
  alegacoes: Alegacao[] = [],
): Comando {
  return { tipo: 'REGISTRAR_SEGMENTO', autor, texto, emocao: 'neutro', alegacoes, destacar: false };
}

export const DISTORCAO: Alegacao[] = [
  { fatoId: 'F7', distorcida: true, armadilhaId: 'R1' },
  { fatoId: 'F8', distorcida: true, armadilhaId: 'R1' },
];
export const SILENCIO: Alegacao[] = [{ fatoId: 'F11', distorcida: false, armadilhaId: 'R2' }];

/** Leva a mesa até a fala da acusação, depois de uma pergunta à testemunha. */
export function ateAcusacao(mesa: Mesa, nivel: Nivel = 'MEDIO'): Mesa {
  iniciar(mesa, nivel);
  mesa.ok(seg('JUIZ', 'Declaro aberta a sessão.'));
  mesa.ok({ tipo: 'ENCERRAR_FALA', participante: 'JUIZ' });
  mesa.ok({ tipo: 'PERGUNTAR', texto: 'A senhora viu o rosto?' });
  mesa.ok(seg('TESTEMUNHA', 'Não vi o rosto.'));
  mesa.ok({ tipo: 'ENCERRAR_FALA', participante: 'DEFESA' });
  return mesa;
}

/** Procura a linha da ata (seq) do último segmento do promotor. */
export function ultimaLinhaDoPromotor(mesa: Mesa): number {
  const e = [...mesa.ata].reverse().find((x) => x.tipo === 'SEGMENTO_FALADO' && x.autor === 'PROMOTOR');
  if (!e) throw new Error('sem linha do promotor');
  return e.seq;
}

export function votos(
  padrao: Partial<VotoJurado>,
  por: Partial<Record<keyof VotosDoJuri, Partial<VotoJurado>>> = {},
): VotosDoJuri {
  const base: VotoJurado = {
    materialidade: 'SIM',
    autoria: 'SIM',
    absolve: 'NAO',
    opiniao: 'ok',
    pesouMais: [],
    ...padrao,
  };
  const ids = ['J1', 'J2', 'J3', 'J4', 'J5', 'J6', 'J7'] as const;
  return Object.fromEntries(ids.map((id) => [id, { ...base, ...(por[id] ?? {}) }])) as VotosDoJuri;
}
