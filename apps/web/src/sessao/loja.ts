import type {
  CasoDoAluno,
  CasoResumo,
  ComandoDoAluno,
  EventoPublico,
  Nivel,
  ResultadoDaPartida,
  Saude,
  Situacao,
} from '@pela-ordem/contracts';
import { type Estado, estadoInicial, evolve } from '@pela-ordem/engine';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { type Conexao, mensagemDoErro, type PortaDoServidor } from '../lib/servidor.ts';
import type { Instrumento } from './acoes.ts';
import { acertarHora, type HoraRecebida } from './cronometro.ts';

export type Tela = 'ESCOLHA' | 'AUTOS' | 'PLENARIO' | 'RESULTADO';

/** Lembra a partida em curso, para o F5 voltar a ela. */
export type Memoria = { ler(): string | null; gravar(sessaoId: string): void; apagar(): void };

/** Omit em união perde os campos de cada comando; este distribui. */
type SemId<C> = C extends unknown ? Omit<C, 'comandoId'> : never;
export type ComandoDaTela = SemId<ComandoDoAluno>;

type Partida = {
  sessaoId: string | null;
  /** Tudo o que chegou, na ordem do seq. Falta número quando o evento é interno: é normal. */
  eventos: EventoPublico[];
  /** Os eventos reduzidos pelo mesmo `evolve` do servidor. */
  estado: Estado;
  hora: HoraRecebida | null;
  /** Hora do jogo quando a página conectou. O que é mais antigo que isso é reenvio. */
  conectouEm: number | null;
  /** Quando chegou a última linha do promotor, no relógio local. */
  linhaNovaEm: number;
  conexao: Conexao;
  situacao: Situacao | null;
  /** Há um comando a caminho: trava os botões, para o clique duplo não enviar duas vezes. */
  enviando: boolean;
  /** Por que o servidor recusou o último comando. */
  recusa: string | null;
  resultado: ResultadoDaPartida | null;
  falhaDoResultado: string | null;
};

export type Loja = Partida & {
  tela: Tela;
  ia: Saude['ia'] | null;
  casos: CasoResumo[] | null;
  casoId: string | null;
  nivel: Nivel;
  caso: CasoDoAluno | null;
  carregando: boolean;
  /** Falha fora da partida: carregar casos, abrir autos, criar a sessão. */
  falha: string | null;

  iniciar(): Promise<void>;
  escolherCaso(casoId: string): void;
  escolherNivel(nivel: Nivel): void;
  lerAutos(): Promise<void>;
  voltarParaEscolha(): void;
  entrarNoPlenario(): Promise<void>;
  /** true = o servidor aceitou. false = `recusa` diz por quê, e quem digitou mantém o texto. */
  enviar(comando: ComandoDaTela): Promise<boolean>;
  /** 1º passo da intervenção, com um clique. */
  contestar(linhaContestadaSeq: number, intervencao: Instrumento): Promise<boolean>;
  avisar(recusa: string | null): void;
  mostrarResultado(): void;
  carregarResultado(): Promise<void>;
  sairDaPartida(): Promise<void>;
};

const partidaVazia = (): Partida => ({
  sessaoId: null,
  eventos: [],
  estado: estadoInicial(),
  hora: null,
  conectouEm: null,
  linhaNovaEm: Number.NEGATIVE_INFINITY,
  conexao: 'CONECTANDO',
  situacao: null,
  enviando: false,
  recusa: null,
  resultado: null,
  falhaDoResultado: null,
});

/**
 * Quando chega linha nova, o balão troca e a ata rola debaixo do ponteiro. Um clique que já estava a caminho
 * cairia na linha errada, então os primeiros instantes não contam.
 */
const PROTECAO_DO_CLIQUE_MS = 350;

/** O evento de um comando aceito costuma chegar antes da resposta. Se atrasar, os botões esperam até isto. */
const ESPERA_PELO_EVENTO_MS = 1_500;

export function criarLoja(
  porta: PortaDoServidor,
  memoria: Memoria,
  agoraLocal: () => number = () => performance.now(),
): StoreApi<Loja> {
  let pararDeAcompanhar = () => {};

  return createStore<Loja>()((set, get, loja) => {
    /** Uma falha de rede numa ação fora da partida vira `falha`, com a tela no mesmo lugar. */
    const carregar = async (acao: () => Promise<void>) => {
      if (get().carregando) return;
      set({ carregando: true, falha: null });
      try {
        await acao();
      } catch (e) {
        set({ falha: mensagemDoErro(e) });
      } finally {
        set({ carregando: false });
      }
    };

    const receber = (ev: EventoPublico) => {
      const { estado, eventos, hora, conectouEm, caso } = get();
      if (ev.seq <= estado.ultimoSeq) return;
      set({
        eventos: [...eventos, ev],
        estado: evolve(estado, ev),
        hora: hora && acertarHora(hora, ev.em, agoraLocal()),
        ...(ev.tipo === 'SEGMENTO_FALADO' && ev.autor === 'PROMOTOR' ? { linhaNovaEm: agoraLocal() } : {}),
        ...(ev.tipo === 'FASE_INICIADA' ? { recusa: null } : {}),
      });
      // Depois de um F5, é a ata que diz qual caso e nível estão em jogo.
      if (ev.tipo === 'SESSAO_INICIADA' && !caso) void abrirCasoDaSessao(ev.casoId, ev.nivel);
      if (ev.tipo === 'VEREDITO_PROFERIDO' && conectouEm !== null && ev.em <= conectouEm)
        get().mostrarResultado();
    };

    const abrirCasoDaSessao = async (casoId: string, nivel: Nivel) => {
      set({ casoId, nivel });
      try {
        set({ caso: await porta.abrirCaso(casoId, nivel) });
      } catch (e) {
        set({ recusa: mensagemDoErro(e) });
      }
    };

    const acompanhar = (sessaoId: string) => {
      pararDeAcompanhar();
      memoria.gravar(sessaoId);
      set({ ...partidaVazia(), sessaoId, tela: 'PLENARIO' });
      pararDeAcompanhar = porta.acompanhar(sessaoId, {
        aoEvento: receber,
        aoHora: (hora) =>
          set((s) => ({
            hora: { ...hora, recebidaEm: agoraLocal() },
            conectouEm: s.conectouEm ?? hora.agora,
          })),
        aoSituacao: (situacao) => {
          set({ situacao });
          // Depois de qualquer uma das três não vem mais nada: sem isto, o navegador ficaria reconectando.
          pararDeAcompanhar();
          if (situacao.situacao === 'AVALIACAO_PRONTA' && get().tela === 'RESULTADO')
            void get().carregarResultado();
        },
        aoConexao: (conexao) => set({ conexao }),
      });
    };

    const esquecerPartida = () => {
      pararDeAcompanhar();
      memoria.apagar();
      set({ ...partidaVazia(), tela: 'ESCOLHA', caso: null });
    };

    const proximoEvento = (seq: number) =>
      new Promise<void>((pronto) => {
        if (get().estado.ultimoSeq > seq) return pronto();
        const desistir = setTimeout(fim, ESPERA_PELO_EVENTO_MS);
        const parar = loja.subscribe((s) => {
          if (s.estado.ultimoSeq > seq) fim();
        });
        function fim() {
          clearTimeout(desistir);
          parar();
          pronto();
        }
      });

    return {
      ...partidaVazia(),
      tela: 'ESCOLHA',
      ia: null,
      casos: null,
      casoId: null,
      nivel: 'FACIL',
      caso: null,
      carregando: false,
      falha: null,

      iniciar: () =>
        carregar(async () => {
          const sessaoId = memoria.ler();
          if (sessaoId) acompanhar(sessaoId);
          const [saude, casos] = await Promise.all([porta.saude(), porta.listarCasos()]);
          set((s) => ({ ia: saude.ia, casos, casoId: s.casoId ?? casos[0]?.id ?? null }));
        }),

      escolherCaso: (casoId) => set({ casoId }),
      escolherNivel: (nivel) => set({ nivel }),

      lerAutos: () =>
        carregar(async () => {
          const { casoId, nivel } = get();
          if (casoId) set({ caso: await porta.abrirCaso(casoId, nivel), tela: 'AUTOS' });
        }),

      voltarParaEscolha: esquecerPartida,

      entrarNoPlenario: () =>
        carregar(async () => {
          const { casoId, nivel } = get();
          if (casoId) acompanhar((await porta.criarSessao(casoId, nivel)).id);
        }),

      enviar: async (comando) => {
        const { sessaoId, enviando, estado } = get();
        if (!sessaoId || enviando) return false;
        set({ enviando: true, recusa: null });
        try {
          await porta.enviar(sessaoId, { ...comando, comandoId: crypto.randomUUID() } as ComandoDoAluno);
          await proximoEvento(estado.ultimoSeq);
          return true;
        } catch (e) {
          set({ recusa: mensagemDoErro(e) });
          return false;
        } finally {
          set({ enviando: false });
        }
      },

      contestar: async (linhaContestadaSeq, intervencao) => {
        const { linhaNovaEm, hora, enviar } = get();
        if (agoraLocal() - linhaNovaEm < PROTECAO_DO_CLIQUE_MS / (hora?.velocidade ?? 1)) return false;
        return enviar({ tipo: 'PEDIR_INTERVENCAO', intervencao, linhaContestadaSeq });
      },

      avisar: (recusa) => set({ recusa }),

      mostrarResultado: () => {
        set({ tela: 'RESULTADO' });
        void get().carregarResultado();
      },

      carregarResultado: async () => {
        const { sessaoId } = get();
        if (!sessaoId) return;
        set({ falhaDoResultado: null });
        try {
          const resultado = await porta.resultado(sessaoId);
          if (get().sessaoId !== sessaoId) return;
          // A avaliação pode ter terminado enquanto esta resposta, ainda pendente, vinha pela rede.
          const pendente = resultado.avaliacao.situacao === 'PENDENTE';
          if (pendente && get().situacao?.situacao === 'AVALIACAO_PRONTA') return get().carregarResultado();
          set({ resultado });
        } catch (e) {
          set({ falhaDoResultado: mensagemDoErro(e) });
        }
      },

      sairDaPartida: async () => {
        const { sessaoId } = get();
        esquecerPartida();
        // A tela já voltou ao início. Se o servidor caiu, a partida caiu junto.
        if (sessaoId) await porta.abandonar(sessaoId).catch(() => {});
      },
    };
  });
}
