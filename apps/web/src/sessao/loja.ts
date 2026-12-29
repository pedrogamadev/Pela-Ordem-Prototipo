import type {
  CasoDoAluno,
  CasoResumo,
  ComandoDoAluno,
  EventoPublico,
  Nivel,
  PrologoDoAluno,
  ResultadoDaPartida,
  Saude,
  Situacao,
} from '@pela-ordem/contracts';
import { type Estado, estadoInicial, evolve } from '@pela-ordem/engine';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { type Conexao, mensagemDoErro, type PortaDoServidor } from '../lib/servidor.ts';
import { proximaFala } from './abertura.ts';
import type { Instrumento } from './acoes.ts';
import { juntarAoRascunho } from './citacao.ts';
import { acertarHora, type HoraRecebida } from './cronometro.ts';
import {
  type ComandoDaTela,
  campoAberto,
  comandoDoCampo,
  esperaAteOEnvio,
  type NaoEnviado,
  semOEnviado,
} from './rascunho.ts';

export type Tela = 'ESCOLHA' | 'PROLOGO' | 'CASO' | 'CONVERSA' | 'AVISO' | 'AUTOS' | 'PLENARIO' | 'RESULTADO';

/** Lembra a partida em curso, os documentos já abertos e os grifos, para o F5 voltar a eles. */
export type Memoria = {
  ler(): string | null;
  gravar(sessaoId: string): void;
  lerLidos(): string[];
  gravarLidos(ids: string[]): void;
  lerGrifos(): string[];
  gravarGrifos(ids: string[]): void;
  /** Esquece tudo o que é da partida. */
  apagar(): void;
  /** O aviso de ficção já foi aceito alguma vez neste navegador. Não é da partida: `apagar` não mexe nele. */
  avisoConhecido(): boolean;
  gravarAvisoConhecido(): void;
};

type Partida = {
  sessaoId: string | null;
  /** Tudo o que chegou, na ordem do seq. Falta número quando o evento é interno: é normal. */
  eventos: EventoPublico[];
  /** Os eventos reduzidos pelo mesmo `evolve` do servidor. */
  estado: Estado;
  /** Quantas falas da abertura o juiz já disse na tela. `null` = a abertura passou, ou a página voltou de um F5. */
  abertura: number | null;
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
  /** O que está no campo aberto. Fica aqui, e não no componente, para não sumir junto com o campo. */
  rascunho: string;
  /** A parte do rascunho que está a caminho do servidor. */
  aCaminho: string | null;
  /** O prazo do campo está acabando: não dá mais para escrever, e o que há nele vai sozinho. */
  noLimite: boolean;
  /** Textos que não chegaram a tempo, para o aluno ver em vez de perder. */
  naoEnviados: NaoEnviado[];
  /** Quantas vezes algo de fora do campo pediu o foco para ele. O campo atende quando o número muda. */
  focosPedidos: number;
  resultado: ResultadoDaPartida | null;
  falhaDoResultado: string | null;
};

export type Loja = Partida & {
  tela: Tela;
  ia: Saude['ia'] | null;
  casos: CasoResumo[] | null;
  casoId: string | null;
  /** As cenas do caso escolhido. */
  prologo: PrologoDoAluno | null;
  nivel: Nivel;
  caso: CasoDoAluno | null;
  /** O aviso de ficção aparece uma vez por partida, entre a conversa e os autos. */
  avisoVisto: boolean;
  /** Quem já aceitou o aviso noutra partida o vê de novo, mas sem a animação de entrada. */
  avisoConhecido: boolean;
  /** Ids dos documentos que o aluno já abriu. É deles que sai a linha do tempo. */
  lidos: string[];
  /** Ids das frases grifadas nos autos: "D11:1". */
  grifos: string[];
  carregando: boolean;
  /** Falha fora da partida: carregar casos, abrir autos, criar a sessão. */
  falha: string | null;

  iniciar(): Promise<void>;
  /** A IA pode ter sido trocada no painel técnico, em outra janela. */
  conferirIa(): Promise<void>;
  /** Passa as cenas do caso. Se elas não carregarem, abre direto a página dele. */
  escolherCaso(casoId: string): Promise<void>;
  /** Abre a página do caso, onde se escolhe a dificuldade. */
  verDificuldade(): void;
  escolherNivel(nivel: Nivel): void;
  /** Busca o caso e abre a conversa com o cliente. */
  conversarComCliente(): Promise<void>;
  /** Volta à conversa com o caso já aberto. */
  reverConversa(): void;
  /** Sai da conversa. Na primeira vez da partida, passa antes pelo aviso de ficção. */
  lerAutos(): void;
  aceitarAviso(): void;
  marcarLido(documentoId: string): void;
  /** Grifa a frase, ou tira o grifo dela. */
  alternarGrifo(trechoId: string): void;
  /** Volta ao catálogo. */
  voltarParaEscolha(): void;
  /** Volta à página do caso que estava aberto, para trocar a dificuldade ou jogar de novo. */
  voltarAoCaso(): void;
  /** Cria a partida e começa pela abertura da sessão. */
  entrarNoPlenario(): Promise<void>;
  /** Passa à fala seguinte da abertura. Depois da última, o jogo começa. */
  seguirAbertura(): void;
  pularAbertura(): void;
  /** true = o servidor aceitou. false = `recusa` diz por quê, e quem digitou mantém o texto. */
  enviar(comando: ComandoDaTela): Promise<boolean>;
  /** 1º passo da intervenção, com um clique. */
  contestar(linhaContestadaSeq: number, intervencao: Instrumento): Promise<boolean>;
  escrever(texto: string): void;
  /** Põe a citação no fim do que já está escrito e leva o foco ao campo. */
  citar(citacao: string): void;
  focarCampo(): void;
  /** Envia o que está no campo, com o comando do campo aberto. Só apaga depois do aceite. */
  enviarRascunho(): Promise<boolean>;
  dispensarNaoEnviado(chave: string): void;
  avisar(recusa: string | null): void;
  mostrarResultado(): void;
  carregarResultado(): Promise<void>;
  sairDaPartida(): Promise<void>;
};

const partidaVazia = (): Partida => ({
  sessaoId: null,
  eventos: [],
  estado: estadoInicial(),
  abertura: null,
  hora: null,
  conectouEm: null,
  linhaNovaEm: Number.NEGATIVE_INFINITY,
  conexao: 'CONECTANDO',
  situacao: null,
  enviando: false,
  recusa: null,
  rascunho: '',
  aCaminho: null,
  noLimite: false,
  naoEnviados: [],
  focosPedidos: 0,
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
  let alarme: ReturnType<typeof setTimeout> | undefined;
  /** Campo cujo envio automático já disparou. É um só por campo. */
  let jaDisparou: string | null = null;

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

    /** O campo fechou ou virou outro. O que sobrou nele vira aviso; o que está a caminho espera a resposta. */
    const aoFecharCampo = (antes: Estado, depois: Estado): Partial<Partida> => {
      const campo = campoAberto(antes);
      if (!campo || campo.chave === campoAberto(depois)?.chave) return {};
      const { rascunho, aCaminho, naoEnviados } = get();
      const texto = semOEnviado(rascunho, aCaminho);
      return {
        rascunho: '',
        noLimite: false,
        ...(texto.trim()
          ? { naoEnviados: [...naoEnviados, { chave: campo.chave, tipo: campo.tipo, texto }] }
          : {}),
      };
    };

    /** Refeito a cada evento e a cada acerto da hora: o prazo ou a conta dele pode ter mudado. */
    const agendarEnvio = () => {
      clearTimeout(alarme);
      const { estado, hora } = get();
      const campo = campoAberto(estado);
      if (!campo || campo.prazoEm === null || !hora || campo.chave === jaDisparou) return;
      const { chave, prazoEm } = campo;
      alarme = setTimeout(() => void enviarNoLimite(chave), esperaAteOEnvio(prazoEm, hora, agoraLocal()));
    };

    const enviarNoLimite = async (chave: string) => {
      jaDisparou = chave;
      set({ noLimite: true });
      // Envio manual em curso: se for aceito, o campo fica vazio e não há o que repetir.
      await semEnvioEmCurso();
      if (campoAberto(get().estado)?.chave === chave) await get().enviarRascunho();
    };

    const semEnvioEmCurso = () =>
      new Promise<void>((pronto) => {
        if (!get().enviando) return pronto();
        const parar = loja.subscribe((s) => {
          if (s.enviando) return;
          parar();
          pronto();
        });
      });

    /**
     * Envia um comando. `aoTerminar` entra na mesma atualização que destrava os botões: ninguém vê o campo
     * destravado e ainda cheio com o que já foi aceito.
     */
    const despachar = async (
      comando: ComandoDaTela,
      aoTerminar: (aceito: boolean, s: Loja) => Partial<Partida> = () => ({}),
    ): Promise<boolean> => {
      const { sessaoId, enviando, estado } = get();
      if (!sessaoId || enviando) return false;
      set({ enviando: true, recusa: null });
      let recusa: string | null = null;
      try {
        await porta.enviar(sessaoId, { ...comando, comandoId: crypto.randomUUID() } as ComandoDoAluno);
        await proximoEvento(estado.ultimoSeq);
      } catch (e) {
        recusa = mensagemDoErro(e);
      }
      const aceito = recusa === null;
      // Quem saiu da partida no meio do envio já está com o estado de outra.
      if (get().sessaoId === sessaoId) set((s) => ({ enviando: false, recusa, ...aoTerminar(aceito, s) }));
      return aceito;
    };

    const receber = (ev: EventoPublico) => {
      const { estado: antes, eventos, hora, conectouEm, caso } = get();
      if (ev.seq <= antes.ultimoSeq) return;
      const estado = evolve(antes, ev);
      set({
        eventos: [...eventos, ev],
        estado,
        ...aoFecharCampo(antes, estado),
        hora: hora && acertarHora(hora, ev.em, agoraLocal()),
        ...(ev.tipo === 'SEGMENTO_FALADO' && ev.autor === 'PROMOTOR' ? { linhaNovaEm: agoraLocal() } : {}),
        ...(ev.tipo === 'FASE_INICIADA' ? { recusa: null } : {}),
      });
      agendarEnvio();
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

    const largarPartida = () => {
      pararDeAcompanhar();
      clearTimeout(alarme);
      jaDisparou = null;
    };

    const acompanhar = (sessaoId: string, abertura: number | null = null) => {
      largarPartida();
      memoria.gravar(sessaoId);
      set({ ...partidaVazia(), sessaoId, abertura, tela: 'PLENARIO' });
      pararDeAcompanhar = porta.acompanhar(sessaoId, {
        aoEvento: receber,
        aoHora: (hora) => {
          set((s) => ({
            hora: { ...hora, recebidaEm: agoraLocal() },
            conectouEm: s.conectouEm ?? hora.agora,
          }));
          agendarEnvio();
        },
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

    const esquecerPartida = (tela: 'ESCOLHA' | 'CASO') => {
      largarPartida();
      memoria.apagar();
      // Sem a lista de casos, a falha continua à vista: é ela que oferece tentar de novo.
      set((s) => ({
        ...partidaVazia(),
        tela,
        caso: null,
        lidos: [],
        grifos: [],
        falha: s.casos ? null : s.falha,
      }));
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
      prologo: null,
      nivel: 'FACIL',
      caso: null,
      avisoVisto: false,
      avisoConhecido: false,
      lidos: [],
      grifos: [],
      carregando: false,
      falha: null,

      iniciar: () =>
        carregar(async () => {
          const sessaoId = memoria.ler();
          if (sessaoId) {
            set({ lidos: memoria.lerLidos(), grifos: memoria.lerGrifos() });
            acompanhar(sessaoId);
          }
          const [saude, casos] = await Promise.all([porta.saude(), porta.listarCasos()]);
          set((s) => ({ ia: saude.ia, casos, casoId: s.casoId ?? casos[0]?.id ?? null }));
        }),

      conferirIa: async () => {
        const saude = await porta.saude().catch(() => null);
        if (saude) set({ ia: saude.ia });
      },

      escolherCaso: (casoId) =>
        carregar(async () => {
          // As cenas são só clima: sem elas, o jogo segue.
          const prologo = await porta.abrirPrologo(casoId).catch(() => null);
          set({ casoId, prologo, tela: prologo ? 'PROLOGO' : 'CASO' });
        }),
      verDificuldade: () => set({ tela: 'CASO' }),
      escolherNivel: (nivel) => set({ nivel }),

      conversarComCliente: () =>
        carregar(async () => {
          const { casoId, nivel } = get();
          if (!casoId) return;
          const caso = await porta.abrirCaso(casoId, nivel);
          memoria.gravarLidos([]);
          memoria.gravarGrifos([]);
          set({ caso, lidos: [], grifos: [], avisoVisto: false, tela: 'CONVERSA' });
        }),

      reverConversa: () => set({ tela: 'CONVERSA' }),
      lerAutos: () =>
        set((s) =>
          s.avisoVisto ? { tela: 'AUTOS' } : { tela: 'AVISO', avisoConhecido: memoria.avisoConhecido() },
        ),
      aceitarAviso: () => {
        memoria.gravarAvisoConhecido();
        set({ avisoVisto: true, tela: 'AUTOS' });
      },

      marcarLido: (documentoId) => {
        const { lidos } = get();
        if (lidos.includes(documentoId)) return;
        const agora = [...lidos, documentoId];
        memoria.gravarLidos(agora);
        set({ lidos: agora });
      },

      alternarGrifo: (trechoId) => {
        const { grifos } = get();
        const agora = grifos.includes(trechoId)
          ? grifos.filter((id) => id !== trechoId)
          : [...grifos, trechoId];
        memoria.gravarGrifos(agora);
        set({ grifos: agora });
      },

      voltarParaEscolha: () => esquecerPartida('ESCOLHA'),
      voltarAoCaso: () => esquecerPartida('CASO'),

      entrarNoPlenario: () =>
        carregar(async () => {
          const { casoId, nivel } = get();
          if (casoId) acompanhar((await porta.criarSessao(casoId, nivel)).id, 0);
        }),
      seguirAbertura: () =>
        set((s) => (s.abertura === null ? {} : { abertura: proximaFala(s.eventos, s.abertura) })),
      pularAbertura: () => set({ abertura: null }),

      enviar: (comando) => despachar(comando),

      escrever: (rascunho) => {
        if (!get().noLimite) set({ rascunho });
      },

      citar: (citacao) => {
        const { estado, rascunho, escrever, focarCampo } = get();
        // O campo fechou entre o desenho do botão e o clique: o texto cairia no próximo campo.
        if (!campoAberto(estado)) return;
        escrever(juntarAoRascunho(rascunho, citacao));
        focarCampo();
      },

      focarCampo: () => set((s) => ({ focosPedidos: s.focosPedidos + 1 })),

      enviarRascunho: async () => {
        const { estado, rascunho, enviando } = get();
        const campo = campoAberto(estado);
        const texto = rascunho.trim();
        if (!campo || !texto || enviando) return false;
        set({ aCaminho: rascunho });
        return despachar(comandoDoCampo(campo, texto), (aceito, s) => {
          const aberto = campoAberto(s.estado)?.chave === campo.chave;
          if (aceito)
            return { aCaminho: null, ...(aberto ? { rascunho: semOEnviado(s.rascunho, rascunho) } : {}) };
          if (aberto) return { aCaminho: null };
          // Recusado depois de o campo fechar. Junta com o que foi digitado durante o envio, se houver.
          const { chave, tipo } = campo;
          const resto = s.naoEnviados.find((n) => n.chave === chave)?.texto;
          return {
            aCaminho: null,
            naoEnviados: [
              ...s.naoEnviados.filter((n) => n.chave !== chave),
              { chave, tipo, texto: resto ? `${texto} ${resto}` : texto },
            ],
          };
        });
      },

      dispensarNaoEnviado: (chave) =>
        set((s) => ({ naoEnviados: s.naoEnviados.filter((n) => n.chave !== chave) })),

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
        esquecerPartida('ESCOLHA');
        // A tela já voltou ao início. Se o servidor caiu, a partida caiu junto.
        if (sessaoId) await porta.abandonar(sessaoId).catch(() => {});
      },
    };
  });
}
