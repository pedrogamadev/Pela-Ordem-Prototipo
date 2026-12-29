/**
 * O som do prólogo, do aviso e do plenário, criado na hora com Web Audio: não há arquivo de áudio nem licença para cuidar.
 * Tudo passa por um limitador, para nenhum efeito sair alto demais.
 */

export type Efeito =
  | 'BAR'
  | 'PASSOS'
  | 'CORACAO'
  | 'VENTO'
  | 'SIRENE'
  | 'MAQUINA'
  | 'CANETA'
  | 'METAL'
  | 'TIRO'
  | 'TELEFONE'
  | 'IMPACTO'
  | 'PORTA'
  | 'VEZ';

const CHAVE_DO_MUDO = 'pela-ordem:mudo';

type Destino = { ctx: BaseAudioContext; saida: AudioNode; ruido: AudioBuffer };

function criarRuido(ctx: BaseAudioContext): AudioBuffer {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const dados = buffer.getChannelData(0);
  for (let i = 0; i < dados.length; i++) dados[i] = Math.random() * 2 - 1;
  return buffer;
}

/** Sobe depressa e morre aos poucos. */
function envelope(d: Destino, em: number, dura: number, volume: number, ataque: number): GainNode {
  const g = d.ctx.createGain();
  g.gain.setValueAtTime(0.0001, em);
  g.gain.linearRampToValueAtTime(volume, em + ataque);
  g.gain.exponentialRampToValueAtTime(0.0001, em + dura);
  g.connect(d.saida);
  return g;
}

type Nota = {
  em: number;
  dura: number;
  de: number;
  ate?: number;
  volume: number;
  tipo?: OscillatorType;
  ataque?: number;
};

function nota(d: Destino, { em, dura, de, ate = de, volume, tipo = 'sine', ataque = 0.004 }: Nota) {
  const o = d.ctx.createOscillator();
  o.type = tipo;
  o.frequency.setValueAtTime(de, em);
  if (ate !== de) o.frequency.exponentialRampToValueAtTime(ate, em + dura);
  o.connect(envelope(d, em, dura, volume, ataque));
  o.start(em);
  o.stop(em + dura + 0.05);
}

type Chiado = Omit<Nota, 'tipo'> & { filtro: BiquadFilterType; q?: number };

/** Ruído filtrado: `de` e `ate` são a frequência do filtro. */
function chiado(d: Destino, { em, dura, de, ate = de, volume, filtro, q = 0.8, ataque = 0.002 }: Chiado) {
  const fonte = d.ctx.createBufferSource();
  fonte.buffer = d.ruido;
  fonte.loop = true;
  const f = d.ctx.createBiquadFilter();
  f.type = filtro;
  f.Q.value = q;
  f.frequency.setValueAtTime(de, em);
  if (ate !== de) f.frequency.exponentialRampToValueAtTime(ate, em + dura);
  fonte.connect(f).connect(envelope(d, em, dura, volume, ataque));
  // Começa num ponto diferente do ruído: dois toques seguidos não soam iguais.
  fonte.start(em, Math.random() * 1.5);
  fonte.stop(em + dura + 0.05);
}

const vezes = (n: number, fn: (i: number) => void) => {
  for (let i = 0; i < n; i++) fn(i);
};

/** Cada efeito agenda tudo o que toca a partir de `t`, em segundos. */
const EFEITOS: Record<Efeito, (d: Destino, t: number) => void> = {
  BAR: (d, t) => {
    chiado(d, { em: t, dura: 5.5, de: 420, ate: 620, volume: 0.1, filtro: 'bandpass', ataque: 1.2 });
    // Uma tacada, e as bolas batendo.
    for (const [atraso, de] of [
      [1.3, 1900],
      [1.42, 1500],
      [1.58, 1700],
    ] as const)
      nota(d, { em: t + atraso, dura: 0.07, de, ate: de * 0.7, volume: 0.22, tipo: 'triangle' });
  },
  PASSOS: (d, t) =>
    // Quem anda vai embora: cada passo soa mais longe.
    vezes(10, (i) => {
      const em = t + 0.7 + i * 0.44;
      const longe = 0.88 ** i;
      chiado(d, { em, dura: 0.09, de: 1100 * longe, volume: 0.42 * longe, filtro: 'lowpass' });
      nota(d, { em, dura: 0.1, de: 130, ate: 60, volume: 0.4 * longe });
    }),
  CORACAO: (d, t) =>
    vezes(5, (i) => {
      const em = t + 0.4 + i * 1.05;
      nota(d, { em, dura: 0.2, de: 78, ate: 44, volume: 0.75, ataque: 0.012 });
      nota(d, { em: em + 0.24, dura: 0.24, de: 66, ate: 38, volume: 0.55, ataque: 0.012 });
    }),
  VENTO: (d, t) => {
    chiado(d, { em: t, dura: 3, de: 260, ate: 520, volume: 0.4, filtro: 'bandpass', ataque: 1.4 });
    chiado(d, { em: t + 2, dura: 3.4, de: 480, ate: 240, volume: 0.36, filtro: 'bandpass', ataque: 1.3 });
  },
  SIRENE: (d, t) =>
    // Longe: baixa, abafada, subindo e descendo devagar.
    vezes(3, (i) => {
      const em = t + 0.2 + i * 1.7;
      nota(d, { em, dura: 1.1, de: 560, ate: 820, volume: 0.12, tipo: 'triangle', ataque: 0.35 });
      nota(d, { em: em + 0.8, dura: 1.2, de: 820, ate: 540, volume: 0.12, tipo: 'triangle', ataque: 0.3 });
    }),
  MAQUINA: (d, t) => {
    let em = t + 0.5;
    vezes(26, () => {
      chiado(d, { em, dura: 0.04, de: 2700, volume: 0.42, filtro: 'bandpass', q: 1.4 });
      nota(d, { em, dura: 0.03, de: 210, ate: 120, volume: 0.16, tipo: 'square' });
      em += 0.07 + Math.random() * 0.1;
    });
    // O sino do fim da linha.
    nota(d, { em: em + 0.05, dura: 0.9, de: 2090, volume: 0.09 });
  },
  CANETA: (d, t) => {
    let em = t + 0.6;
    vezes(18, () => {
      const dura = 0.09 + Math.random() * 0.12;
      chiado(d, { em, dura, de: 4600, ate: 5800, volume: 0.26, filtro: 'bandpass', q: 1.6, ataque: 0.03 });
      em += dura + 0.05 + Math.random() * 0.12;
    });
  },
  METAL: (d, t) => {
    // O arame, e depois os pés no chão.
    for (const [i, de] of [1240, 1870, 2630].entries())
      nota(d, { em: t + 0.7 + i * 0.05, dura: 0.9, de, volume: 0.07, tipo: 'triangle' });
    chiado(d, { em: t + 0.7, dura: 0.5, de: 3200, volume: 0.13, filtro: 'bandpass', q: 5 });
    chiado(d, { em: t + 3.1, dura: 0.16, de: 700, volume: 0.45, filtro: 'lowpass' });
    nota(d, { em: t + 3.1, dura: 0.22, de: 110, ate: 48, volume: 0.6 });
  },
  TIRO: (d, t) => {
    // Junto com o clarão, 0,6 s depois de a cena abrir.
    const em = t + 0.6;
    chiado(d, { em, dura: 0.6, de: 6500, ate: 260, volume: 0.85, filtro: 'lowpass' });
    nota(d, { em, dura: 0.55, de: 150, ate: 32, volume: 0.8 });
    // O eco no muro, e o ouvido zumbindo.
    chiado(d, { em: em + 0.34, dura: 0.7, de: 900, ate: 220, volume: 0.2, filtro: 'lowpass' });
    chiado(d, { em: em + 0.78, dura: 0.9, de: 600, ate: 180, volume: 0.1, filtro: 'lowpass' });
    nota(d, { em: em + 0.1, dura: 2.8, de: 3650, volume: 0.012, ataque: 0.3 });
  },
  TELEFONE: (d, t) => {
    // As teclas 1, 9 e 0, e o tom de chamada.
    for (const [i, tons] of [
      [697, 1209],
      [852, 1477],
      [941, 1336],
    ].entries())
      for (const de of tons) nota(d, { em: t + 0.5 + i * 0.26, dura: 0.16, de, volume: 0.1 });
    for (const atraso of [1.7, 3.5])
      nota(d, { em: t + atraso, dura: 1, de: 425, volume: 0.09, ataque: 0.03 });
  },
  IMPACTO: (d, t) => {
    nota(d, { em: t, dura: 2.2, de: 105, ate: 34, volume: 0.9 });
    nota(d, { em: t, dura: 3, de: 55, volume: 0.28, tipo: 'sawtooth' });
    chiado(d, { em: t, dura: 1.8, de: 900, ate: 90, volume: 0.4, filtro: 'lowpass' });
  },
  PORTA: (d, t) => {
    // O trinco, junto com o começo do giro, 1,3 s depois de a cena abrir.
    const em = t + 1.25;
    chiado(d, { em, dura: 0.12, de: 1500, ate: 500, volume: 0.4, filtro: 'lowpass' });
    nota(d, { em, dura: 0.3, de: 125, ate: 48, volume: 0.6 });
    // A madeira cede, e o murmúrio da plateia vem de dentro.
    nota(d, { em: em + 0.1, dura: 1.1, de: 66, ate: 92, volume: 0.05, tipo: 'sawtooth', ataque: 0.3 });
    chiado(d, { em: em + 0.2, dura: 4, de: 340, ate: 480, volume: 0.22, filtro: 'bandpass', ataque: 1 });
    chiado(d, { em: em + 0.4, dura: 3.6, de: 980, ate: 760, volume: 0.07, filtro: 'bandpass', ataque: 1.1 });
  },
  VEZ: (d, t) => {
    // Duas notas subindo, baixas: avisa sem assustar quem está lendo.
    nota(d, { em: t, dura: 0.5, de: 587, volume: 0.16, tipo: 'triangle', ataque: 0.012 });
    nota(d, { em: t + 0.14, dura: 0.8, de: 880, volume: 0.15, tipo: 'triangle', ataque: 0.012 });
  },
};

/** O zumbido grave que fica por baixo de tudo, com um fio agudo que nunca se resolve. */
function criarAmbiente({ ctx, saida }: Destino): GainNode {
  const volume = ctx.createGain();
  volume.gain.value = 0;
  volume.connect(saida);
  const filtro = ctx.createBiquadFilter();
  filtro.type = 'lowpass';
  filtro.frequency.value = 340;
  filtro.connect(volume);
  const vozes: [OscillatorType, number, number, AudioNode][] = [
    ['sawtooth', 55, 0.06, filtro],
    ['sawtooth', 55.4, 0.06, filtro],
    ['sine', 82.4, 0.07, filtro],
    ['sine', 622, 0.006, volume],
    ['sine', 659, 0.005, volume],
  ];
  for (const [tipo, frequencia, forca, para] of vozes) {
    const o = ctx.createOscillator();
    o.type = tipo;
    o.frequency.value = frequencia;
    const g = ctx.createGain();
    g.gain.value = forca;
    o.connect(g).connect(para);
    o.start();
  }
  // O filtro abre e fecha devagar: o som respira.
  const respiro = ctx.createOscillator();
  respiro.frequency.value = 0.11;
  const quanto = ctx.createGain();
  quanto.gain.value = 110;
  respiro.connect(quanto).connect(filtro.frequency);
  respiro.start();
  return volume;
}

/** Limitador e saída. Vale para o jogo e para medir o som sem tocar. */
export function criarMesa(ctx: BaseAudioContext) {
  const mestre = ctx.createGain();
  mestre.gain.value = 0.7;
  const limitador = ctx.createDynamicsCompressor();
  limitador.threshold.value = -14;
  limitador.knee.value = 6;
  limitador.ratio.value = 14;
  limitador.attack.value = 0.002;
  limitador.release.value = 0.22;
  limitador.connect(mestre).connect(ctx.destination);
  const base: Destino = { ctx, saida: limitador, ruido: criarRuido(ctx) };
  return {
    mestre,
    ambiente: criarAmbiente(base),
    /** Toca os efeitos juntos, a partir de `t`. Devolve o volume deles, para poder calá-los. */
    tocar(efeitos: readonly Efeito[], t: number): GainNode {
      const palco = ctx.createGain();
      palco.connect(limitador);
      for (const e of efeitos) EFEITOS[e]({ ...base, saida: palco }, t);
      return palco;
    },
  };
}

const VOLUME = 0.7;

function levar(ctx: BaseAudioContext, volume: AudioParam, ate: number, segundos: number) {
  volume.cancelScheduledValues(ctx.currentTime);
  volume.setValueAtTime(volume.value, ctx.currentTime);
  volume.linearRampToValueAtTime(ate, ctx.currentTime + segundos);
}

let ligado: { ctx: AudioContext; mesa: ReturnType<typeof criarMesa> } | null = null;
let palco: GainNode | null = null;
let mudo: boolean | null = null;
const ouvintes = new Set<() => void>();

const calarPalco = (segundos: number) => {
  if (ligado && palco) levar(ligado.ctx, palco.gain, 0, segundos);
  palco = null;
};

export const som = {
  /** Precisa vir de um clique ou de uma tecla: sem isso, o navegador não deixa tocar. */
  ligar() {
    if (!ligado) {
      if (!globalThis.AudioContext) return;
      const ctx = new AudioContext();
      ligado = { ctx, mesa: criarMesa(ctx) };
      ligado.mesa.mestre.gain.value = som.mudo() ? 0 : VOLUME;
    }
    void ligado.ctx.resume();
  },

  /** Troca de cena: cala o que ainda toca, começa os efeitos novos e leva o ambiente ao volume pedido. */
  cena(efeitos: readonly Efeito[], ambiente: number) {
    if (!ligado) return;
    const { ctx, mesa } = ligado;
    calarPalco(0.35);
    palco = mesa.tocar(efeitos, ctx.currentTime + 0.05);
    levar(ctx, mesa.ambiente.gain, ambiente, 1.2);
  },

  /** Some aos poucos. */
  parar() {
    if (!ligado) return;
    calarPalco(0.8);
    levar(ligado.ctx, ligado.mesa.ambiente.gain, 0, 1);
    // Quem saiu com o som pausado não pode voltar a um som congelado no meio.
    void ligado.ctx.resume();
  },

  pausar(pausado: boolean) {
    if (ligado) void (pausado ? ligado.ctx.suspend() : ligado.ctx.resume());
  },

  mudo(): boolean {
    mudo ??= localStorage.getItem(CHAVE_DO_MUDO) === '1';
    return mudo;
  },

  alternarMudo() {
    mudo = !som.mudo();
    localStorage.setItem(CHAVE_DO_MUDO, mudo ? '1' : '0');
    if (ligado) levar(ligado.ctx, ligado.mesa.mestre.gain, mudo ? 0 : VOLUME, 0.15);
    for (const avisar of ouvintes) avisar();
  },

  aoMudar(avisar: () => void) {
    ouvintes.add(avisar);
    return () => ouvintes.delete(avisar);
  },
};
