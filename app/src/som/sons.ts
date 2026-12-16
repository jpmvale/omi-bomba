/**
 * As receitas dos sons: cada efeito é uma função que monta os nós de Web Audio
 * e agenda tudo a partir de `t0`, no relógio do próprio contexto.
 *
 * Nenhuma receita sabe se o contexto é o de verdade ou um `OfflineAudioContext`:
 * é isso que deixa medir cada som (pico, duração, espectro) sem ouvido, e é por
 * isso que nada aqui usa `setTimeout` nem lê relógio de parede.
 *
 * O caráter é de brinquedo de arcade: timbre redondo (poucos harmônicos), nota
 * curta, tudo afinado na mesma escala (dó maior pentatônica) para que dois sons
 * que caiam juntos não briguem. Todo envelope sobe em rampa e fecha em zero —
 * ganho que salta é estalo.
 */

import type { NomeDoSom } from './tipos';

export interface OpcoesDaReceita {
  /** Qual versão do som (o item pego, ligou/desligou, réplica da explosão). */
  variante?: number;
  /** Fonte de acaso, de 0 a 1. No jogo é `Math.random`; na medição, uma semente. */
  acaso?: () => number;
  /** Chamada com cada fonte criada: é como a mesa sabe a hora de soltar os nós. */
  fonte?: (n: AudioScheduledSourceNode) => void;
}

/** Monta o som em `destino` a partir de `t0` e devolve o instante em que ele acaba. */
export type Receita = (ctx: BaseAudioContext, destino: AudioNode, t0: number, o?: OpcoesDaReceita) => number;

type Onda = 'sine' | 'triangle' | 'redonda' | 'oca';

interface Kit {
  c: BaseAudioContext;
  /** Acaso de 0 a 1. */
  r: () => number;
  f: (n: AudioScheduledSourceNode) => void;
  /** A variante pedida. */
  v: number;
  /** O fim da peça que acaba por último: é o fim do som. */
  fim: number;
}

const kit = (c: BaseAudioContext, o: OpcoesDaReceita | undefined): Kit => ({
  c,
  r: o?.acaso ?? Math.random,
  f: o?.fonte ?? (() => {}),
  v: o?.variante ?? 0,
  fim: 0,
});

/** Nota MIDI em hertz (69 = lá de 440). */
const hz = (nota: number): number => 440 * 2 ** ((nota - 69) / 12);

/** Um desvio pequeno em volta de 1: o mesmo som cem vezes não pode ser idêntico cem vezes. */
const perto = (k: Kit, fracao: number): number => 1 + (k.r() * 2 - 1) * fracao;

// ---------------------------------------------------------------------------
// O que se cria uma vez por contexto
// ---------------------------------------------------------------------------

interface Fixos {
  ruido: AudioBuffer;
  ondas: Partial<Record<Onda, PeriodicWave>>;
}
const fixos = new WeakMap<BaseAudioContext, Fixos>();

/**
 * Os dois timbres da casa, por harmônicos. `redonda` é quase um seno com um
 * pouco de corpo (o apito de brinquedo); `oca` só tem harmônicos ímpares e
 * poucos (o lado azedo: erro, caveira, alarme) — um quadrado sem a aspereza.
 */
const HARMONICOS: Record<'redonda' | 'oca', number[]> = {
  redonda: [0, 1, 0.38, 0.14, 0.05, 0.02],
  oca: [0, 1, 0, 0.3, 0, 0.11, 0, 0.04],
};

/** Dois segundos de ruído branco, gerados uma vez: toda explosão é um pedaço diferente dele. */
function fixosDe(c: BaseAudioContext): Fixos {
  let f = fixos.get(c);
  if (f) return f;
  const n = Math.floor(c.sampleRate * 2);
  const ruido = c.createBuffer(1, n, c.sampleRate);
  const dados = ruido.getChannelData(0);
  // Gerador próprio (xorshift) e não `Math.random`: a medição repete o mesmo ruído.
  let s = 0x2f6e2b1;
  for (let i = 0; i < n; i++) {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    dados[i] = ((s >>> 0) / 0xffffffff) * 2 - 1;
  }
  f = { ruido, ondas: {} };
  fixos.set(c, f);
  return f;
}

/**
 * Deixa pronto, antes do primeiro som, o que se cria uma vez (o ruído, os dois
 * timbres): a primeira explosão não paga essa conta no meio de um quadro.
 */
export function prepararSons(c: BaseAudioContext): void {
  const f = fixosDe(c);
  onda(c, f, 'redonda');
  onda(c, f, 'oca');
}

function onda(c: BaseAudioContext, f: Fixos, nome: 'redonda' | 'oca'): PeriodicWave {
  let w = f.ondas[nome];
  if (!w) {
    const h = HARMONICOS[nome];
    w = c.createPeriodicWave(new Float32Array(h.length), new Float32Array(h));
    f.ondas[nome] = w;
  }
  return w;
}

function vestir(k: Kit, osc: OscillatorNode, o: Onda): void {
  if (o === 'sine' || o === 'triangle') osc.type = o;
  else osc.setPeriodicWave(onda(k.c, fixosDe(k.c), o));
}

/** Saturação suave (tanh): dá ao grave da explosão harmônicos que um alto-falante de celular toca. */
let curvaQuente: Float32Array<ArrayBuffer> | null = null;
function quente(k: Kit, d: AudioNode): WaveShaperNode {
  if (!curvaQuente) {
    curvaQuente = new Float32Array(1025);
    // Sai em ±0,6: saturado, o grave ficaria sempre no talo e mandaria na explosão inteira.
    for (let i = 0; i < 1025; i++) curvaQuente[i] = (0.6 * Math.tanh(2.2 * (i / 512 - 1))) / Math.tanh(2.2);
  }
  const w = k.c.createWaveShaper();
  w.curve = curvaQuente;
  w.connect(d);
  return w;
}

// ---------------------------------------------------------------------------
// As peças
// ---------------------------------------------------------------------------

/**
 * O envelope de todo som: sobe em rampa (`a`), segura (`s`), cai exponencial
 * até −60 dB em `q` e fecha em zero de verdade. Devolve o fim.
 */
function env(g: AudioParam, t: number, pico: number, a: number, q: number, s = 0): number {
  g.setValueAtTime(0, t);
  g.linearRampToValueAtTime(pico, t + a);
  if (s > 0) g.setValueAtTime(pico, t + a + s);
  g.exponentialRampToValueAtTime(pico * 0.001, t + a + s + q);
  g.linearRampToValueAtTime(0, t + a + s + q + 0.004);
  return t + a + s + q + 0.004;
}

interface Tom {
  /** Timbre; seno se ausente. */
  o?: Onda;
  /** Altura em Hz no começo e, se desliza, no fim (`f1`) depois de `tg` segundos. */
  f: number;
  f1?: number;
  tg?: number;
  /** Pico, ataque, queda, sustentação. */
  p: number;
  a?: number;
  q: number;
  s?: number;
  /** Vibrato: [Hz, desvio em cents]. */
  vib?: [number, number];
}

/** Uma nota: oscilador com envelope, que pode deslizar de altura. */
function tom(k: Kit, d: AudioNode, t: number, x: Tom): void {
  const osc = k.c.createOscillator();
  const g = k.c.createGain();
  vestir(k, osc, x.o ?? 'sine');
  osc.frequency.setValueAtTime(x.f, t);
  if (x.f1) osc.frequency.exponentialRampToValueAtTime(x.f1, t + (x.tg ?? x.q));
  g.gain.value = 0;
  const fim = env(g.gain, t, x.p, x.a ?? 0.004, x.q, x.s);
  osc.connect(g).connect(d);
  osc.start(t);
  osc.stop(fim + 0.002);
  k.f(osc);
  if (x.vib) {
    const lfo = k.c.createOscillator();
    const fundo = k.c.createGain();
    lfo.frequency.value = x.vib[0];
    fundo.gain.value = x.vib[1];
    lfo.connect(fundo).connect(osc.detune);
    lfo.start(t);
    lfo.stop(fim + 0.002);
    k.f(lfo);
  }
  k.fim = Math.max(k.fim, fim);
}

interface Chiado {
  tipo?: BiquadFilterType;
  /** Frequência do filtro no começo e, se varre, no fim (`f1`) depois de `tg` segundos. */
  f: number;
  f1?: number;
  tg?: number;
  Q?: number;
  p: number;
  a?: number;
  q: number;
  s?: number;
}

/** Um sopro de ruído filtrado: estalo, fumaça, vento, a cauda da explosão. */
function chiado(k: Kit, d: AudioNode, t: number, x: Chiado): void {
  const src = k.c.createBufferSource();
  const filtro = k.c.createBiquadFilter();
  const g = k.c.createGain();
  src.buffer = fixosDe(k.c).ruido;
  // Em laço e partindo de um ponto qualquer: nunca acaba antes do envelope.
  src.loop = true;
  filtro.type = x.tipo ?? 'lowpass';
  filtro.Q.value = x.Q ?? 0.7;
  filtro.frequency.setValueAtTime(x.f, t);
  if (x.f1) filtro.frequency.exponentialRampToValueAtTime(x.f1, t + (x.tg ?? x.q));
  g.gain.value = 0;
  const fim = env(g.gain, t, x.p, x.a ?? 0.002, x.q, x.s);
  src.connect(filtro).connect(g).connect(d);
  src.start(t, k.r() * 1.9);
  src.stop(fim + 0.002);
  k.f(src);
  k.fim = Math.max(k.fim, fim);
}

/** [nota MIDI, começo, duração, força (1), quanto sobra no fim da nota (0,3)]. */
type Nota = [nota: number, comeco: number, duracao: number, forca?: number, resto?: number];

/**
 * Uma melodia de uma voz só: UM oscilador e UM ganho para a frase inteira, com
 * a altura trocando enquanto o ganho está em zero. Uma fanfarra de dez notas
 * custa dois nós, não vinte.
 */
function frase(k: Kit, d: AudioNode, t: number, onda: Onda, notas: Nota[], pico: number, afinacao = 1): void {
  const osc = k.c.createOscillator();
  const g = k.c.createGain();
  vestir(k, osc, onda);
  g.gain.value = 0;
  let fim = t;
  for (const [nota, comeco, duracao, forca = 1, resto = 0.3] of notas) {
    const ti = t + comeco;
    const p = pico * forca;
    osc.frequency.setValueAtTime(hz(nota) * afinacao, ti);
    g.gain.setValueAtTime(0, ti);
    g.gain.linearRampToValueAtTime(p, ti + 0.006);
    g.gain.exponentialRampToValueAtTime(p * resto, ti + duracao - 0.012);
    g.gain.linearRampToValueAtTime(0, ti + duracao - 0.002);
    fim = Math.max(fim, ti + duracao);
  }
  osc.connect(g).connect(d);
  osc.start(t);
  osc.stop(fim + 0.002);
  k.f(osc);
  k.fim = Math.max(k.fim, fim);
}

/** Um passa-baixas no caminho: arredonda o timbre `oca` sem tirar o caráter. */
function abafar(k: Kit, d: AudioNode, corte: number): BiquadFilterNode {
  const f = k.c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = corte;
  f.Q.value = 0.5;
  f.connect(d);
  return f;
}

// ---------------------------------------------------------------------------
// Os sons
// ---------------------------------------------------------------------------

/** A variante de `pegou` para cada item bom. A caveira tem som próprio. */
export const VARIANTE_DO_ITEM = { FOGO: 0, VELOCIDADE: 1, BOMBA: 2, CHUTE: 3, LUVA: 4 } as const;

/** As figuras de `pegou`: sempre subindo, um intervalo por item; os raros (chute, luva) ganham três notas. */
const FIGURAS_DE_ITEM: Nota[][] = [
  [[76, 0, 0.06], [81, 0.06, 0.17, 1, 0.02]],
  [[72, 0, 0.036], [76, 0.036, 0.036], [79, 0.072, 0.036], [84, 0.108, 0.15, 1, 0.02]],
  [[72, 0, 0.06], [79, 0.06, 0.17, 1, 0.02]],
  [[69, 0, 0.05], [76, 0.05, 0.05], [81, 0.1, 0.18, 1, 0.02]],
  [[74, 0, 0.05], [79, 0.05, 0.05], [86, 0.1, 0.18, 1, 0.02]],
];

type Montar = (k: Kit, d: AudioNode, t: number) => void;

const MONTAR: Record<NomeDoSom, Montar> = {
  // ---- interface -----------------------------------------------------------

  /** Um toque de tecla de brinquedo: um pingo que cai de altura, com um fio de contato. */
  clique(k, d, t) {
    const f = 620 * perto(k, 0.04);
    chiado(k, d, t, { tipo: 'bandpass', f: 2200, Q: 1.2, p: 0.25, a: 0.001, q: 0.02 });
    tom(k, d, t, { f: f * 1.45, f1: f, tg: 0.03, p: 0.2, a: 0.002, q: 0.06 });
  },

  /** Duas notas: subindo ligou, descendo desligou. */
  alternar(k, d, t) {
    const [a, b] = k.v === 0 ? [81, 76] : [76, 81];
    frase(k, d, t, 'redonda', [[a, 0, 0.055], [b, 0.058, 0.13, 1, 0.02]], 0.2);
  },

  /** Alguém chegou: sobe uma quinta, com um brilho na ponta. */
  entrou(k, d, t) {
    tom(k, d, t + 0.09, { f: hz(86), p: 0.04, q: 0.18 });
    frase(k, d, t, 'redonda', [[67, 0, 0.09], [74, 0.09, 0.26, 1, 0.01]], 0.2);
  },

  /** Alguém saiu: a mesma quinta, descendo e mais curta. */
  saiu(k, d, t) {
    frase(k, d, t, 'redonda', [[74, 0, 0.09], [67, 0.09, 0.22, 0.85, 0.01]], 0.18);
  },

  /** Pronto: a tríade subindo depressa, a última nota aberta. */
  pronto(k, d, t) {
    tom(k, d, t + 0.13, { f: hz(91), p: 0.045, q: 0.2 });
    frase(k, d, t, 'redonda', [[72, 0, 0.062], [76, 0.065, 0.062], [79, 0.13, 0.3, 1, 0.01]], 0.21);
  },

  /** Mensagem: duas bolhas. */
  chat(k, d, t) {
    const f = perto(k, 0.05);
    tom(k, d, t, { f: 470 * f, f1: 860 * f, tg: 0.07, p: 0.17, a: 0.005, q: 0.09 });
    tom(k, d, t + 0.085, { f: 640 * f, f1: 1150 * f, tg: 0.06, p: 0.11, a: 0.005, q: 0.1 });
  },

  /** Erro: dois zumbidos graves, o segundo meio tom abaixo. Abafado para não raspar. */
  // Não mais grave que isto: abaixo de ~220 Hz o alto-falante do celular não entrega a fundamental.
  erro(k, d, t) {
    const b = abafar(k, d, 1600);
    frase(k, b, t, 'oca', [[58, 0, 0.1, 1, 0.6], [57, 0.125, 0.19, 1, 0.15]], 0.3);
  },

  /** Aviso: um sininho neutro (fundamental e dois parciais que somem antes). */
  aviso(k, d, t) {
    const f = hz(79);
    tom(k, d, t, { f: f * 2, p: 0.05, a: 0.003, q: 0.22 });
    tom(k, d, t, { f: f * 3.01, p: 0.02, a: 0.003, q: 0.12 });
    tom(k, d, t, { f, p: 0.19, a: 0.003, q: 0.42 });
  },

  /** 3, 2, 1: um toque de bloco de madeira, sempre na mesma altura. */
  contagem(k, d, t) {
    tom(k, d, t, { o: 'redonda', f: hz(79), p: 0.07, a: 0.003, q: 0.09 });
    tom(k, d, t, { f: hz(67) * 1.35, f1: hz(67), tg: 0.022, p: 0.32, a: 0.003, q: 0.17 });
  },

  /** Vai!: o acorde de dó rasgado de baixo para cima, uma oitava acima da contagem. */
  vai(k, d, t) {
    [72, 76, 79, 84].forEach((n, i) => {
      tom(k, d, t + i * 0.016, { o: 'redonda', f: hz(n), p: i === 3 ? 0.1 : 0.15, a: 0.005, s: 0.1, q: 0.42 });
    });
  },

  // ---- a partida -----------------------------------------------------------

  /** Soltar a bomba: um "plop" que afunda e o pavio pegando ("tss"). */
  bomba(k, d, t) {
    const f = perto(k, 0.06);
    tom(k, d, t, { o: 'redonda', f: 330 * f, f1: 130 * f, tg: 0.07, p: 0.36, a: 0.003, q: 0.13 });
    chiado(k, d, t + 0.025, { tipo: 'bandpass', f: 3000, Q: 2, p: 0.45, a: 0.012, q: 0.17 });
  },

  /**
   * A explosão, em três tempos: o estalo (ruído médio-agudo, 40 ms), o corpo
   * (um grave que despenca de ~150 para 40 Hz e um ronco de ruído médio,
   * saturados juntos, mais um soco) e a cauda (ruído cujo filtro fecha
   * enquanto o volume cai — o fogo abafando).
   *
   * A variante 1 é a réplica de uma corrente: sem o grave longo, mais curta.
   * Dez bombas juntas são UMA explosão e duas réplicas, não dez somadas.
   */
  explosao(k, d, t) {
    const f = perto(k, 0.1);
    const dur = perto(k, 0.15);
    // Nada de chiado fino: todo o ruído da explosão passa por um teto de agudos.
    const r = abafar(k, d, 5200);
    if (k.v === 1) {
      chiado(k, r, t, { tipo: 'bandpass', f: 1900, Q: 0.6, p: 0.8, a: 0.001, q: 0.03 });
      tom(k, d, t, { o: 'triangle', f: 230 * f, f1: 80, tg: 0.1, p: 0.4, a: 0.002, q: 0.17 });
      chiado(k, r, t, { f: 1800, f1: 300, tg: 0.25 * dur, Q: 0.8, p: 1.1, a: 0.004, q: 0.42 * dur });
      return;
    }
    const s = quente(k, d);
    // O estalo.
    chiado(k, r, t, { tipo: 'bandpass', f: 2400, Q: 0.6, p: 1.1, a: 0.001, q: 0.045 });
    // O corpo: o grave que despenca e o ronco (ruído médio), saturados JUNTOS —
    // um modula o outro, e é esse grão que sobra num alto-falante sem grave.
    tom(k, s, t, { f: 150 * f, f1: 40, tg: 0.32, p: 0.6, a: 0.004, s: 0.03, q: 0.5 * dur });
    chiado(k, s, t, { tipo: 'bandpass', f: 520 * f, f1: 170, tg: 0.35 * dur, Q: 0.9, p: 1.6, a: 0.004, s: 0.04, q: 0.5 * dur });
    // O soco, no médio-grave.
    tom(k, d, t, { o: 'triangle', f: 300 * f, f1: 70, tg: 0.14, p: 0.45, a: 0.002, q: 0.22 });
    // A cauda: o fogo abafando.
    chiado(k, r, t, { f: 3000, f1: 260, tg: 0.5 * dur, Q: 0.8, p: 1.4, a: 0.005, s: 0.05, q: 0.78 * dur });
  },

  /** Caixa quebrando: madeira — duas batidas ocas e as lascas. */
  caixa(k, d, t) {
    const f = perto(k, 0.12);
    chiado(k, d, t, { tipo: 'bandpass', f: 1100 * f, Q: 1.5, p: 1.2, a: 0.001, q: 0.06 });
    tom(k, d, t, { o: 'triangle', f: 340 * f, f1: 220 * f, tg: 0.04, p: 0.26, a: 0.002, q: 0.07 });
    tom(k, d, t + 0.036, { o: 'triangle', f: 255 * f, f1: 170 * f, tg: 0.04, p: 0.18, a: 0.002, q: 0.08 });
    chiado(k, d, t + 0.03, { tipo: 'bandpass', f: 700 * f, Q: 2, p: 0.8, a: 0.002, q: 0.1 });
  },

  /** Pegou item: uma figura que sobe, diferente por item, com um brilho na última nota. */
  pegou(k, d, t) {
    const figura = FIGURAS_DE_ITEM[k.v] ?? FIGURAS_DE_ITEM[0]!;
    const ultima = figura[figura.length - 1]!;
    tom(k, d, t + ultima[1], { f: hz(ultima[0] + 12), p: 0.04, q: 0.14 });
    frase(k, d, t, 'redonda', figura, 0.21);
  },

  /** Caveira: um trítono descendo, com duas vozes desafinadas batendo uma na outra. Azedo e curto. */
  caveira(k, d, t) {
    const b = abafar(k, d, 1500);
    const notas: Nota[] = [[69, 0, 0.09, 1, 0.5], [63, 0.1, 0.22, 1, 0.04]];
    frase(k, b, t, 'oca', notas, 0.17, 1.022);
    frase(k, b, t, 'oca', notas, 0.19);
  },

  /** Passou a caveira adiante: desce e volta subindo — o alívio de quem se livrou. */
  passou(k, d, t) {
    tom(k, d, t, { o: 'redonda', f: 587, f1: 392, tg: 0.06, p: 0.17, a: 0.004, q: 0.07 });
    tom(k, d, t + 0.07, { o: 'redonda', f: 392, f1: 659, tg: 0.07, p: 0.2, a: 0.004, q: 0.13 });
  },

  /** Chute: um "pof" seco com o toque do pé. */
  chute(k, d, t) {
    const f = perto(k, 0.07);
    chiado(k, d, t, { f: 1400, p: 0.7, a: 0.001, q: 0.04 });
    tom(k, d, t, { o: 'triangle', f: 520 * f, f1: 300 * f, tg: 0.03, p: 0.24, a: 0.002, q: 0.05 });
    tom(k, d, t, { f: 215 * f, f1: 86 * f, tg: 0.06, p: 0.42, a: 0.002, q: 0.12 });
  },

  /** Levantou a bomba: um "uip" que sobe uma oitava. */
  levantou(k, d, t) {
    const f = perto(k, 0.04);
    tom(k, d, t, { o: 'redonda', f: 262 * f, f1: 523 * f, tg: 0.11, p: 0.2, a: 0.008, q: 0.17 });
  },

  /** Arremesso: o vento da bomba passando, com um fio de tom que cai. */
  arremesso(k, d, t) {
    const f = perto(k, 0.08);
    tom(k, d, t, { f: 540 * f, f1: 300 * f, tg: 0.18, p: 0.1, a: 0.012, q: 0.2 });
    chiado(k, d, t, { tipo: 'bandpass', f: 600 * f, f1: 1900 * f, tg: 0.13, Q: 1.4, p: 1.1, a: 0.03, q: 0.2 });
  },

  /** Quique: borracha — a altura salta para cima. */
  quique(k, d, t) {
    const f = perto(k, 0.08);
    tom(k, d, t, { o: 'redonda', f: 230 * f, f1: 430 * f, tg: 0.05, p: 0.26, a: 0.003, q: 0.12 });
  },

  /** Pouso da bomba arremessada: um baque pequeno. */
  pouso(k, d, t) {
    const f = perto(k, 0.08);
    chiado(k, d, t, { f: 900, p: 0.6, a: 0.001, q: 0.035 });
    tom(k, d, t, { o: 'triangle', f: 330 * f, f1: 190 * f, tg: 0.03, p: 0.22, a: 0.002, q: 0.045 });
    tom(k, d, t, { f: 175 * f, f1: 82 * f, tg: 0.05, p: 0.2, a: 0.002, q: 0.085 });
  },

  /** Alguém caiu: quatro notas descendo e a fumaça. */
  morte(k, d, t) {
    chiado(k, d, t, { f: 1800, f1: 500, tg: 0.2, p: 0.5, a: 0.01, q: 0.26 });
    frase(k, d, t, 'redonda', [[79, 0, 0.07], [76, 0.07, 0.07], [72, 0.14, 0.07], [67, 0.21, 0.22, 1, 0.02]], 0.2);
  },

  /**
   * A própria morte: outra coisa, para não se confundir com a dos outros — um
   * baque, e um lamento tremido que escorrega duas oitavas para baixo.
   */
  morri(k, d, t) {
    const b = abafar(k, d, 1600);
    tom(k, d, t, { f: 120, f1: 46, tg: 0.22, p: 0.6, a: 0.003, q: 0.36 });
    chiado(k, d, t, { f: 1300, f1: 300, tg: 0.4, p: 0.6, a: 0.004, q: 0.5 });
    tom(k, b, t + 0.03, { o: 'oca', f: 494, f1: 110, tg: 0.6, p: 0.3, a: 0.012, s: 0.12, q: 0.6, vib: [9, 45] });
  },

  /** Voltou da borda: o arpejo sobe, e um brilho sobe por cima dele. */
  voltou(k, d, t) {
    frase(k, d, t, 'sine', [[84, 0.18, 0.065], [88, 0.245, 0.065], [91, 0.31, 0.3, 1, 0.01]], 0.07);
    frase(k, d, t, 'redonda', [[72, 0, 0.06], [76, 0.06, 0.06], [79, 0.12, 0.06], [84, 0.18, 0.34, 1, 0.01]], 0.2);
  },

  /** A arena começou a fechar: três idas e voltas de um alarme de brinquedo. */
  fechando(k, d, t) {
    const b = abafar(k, d, 1500);
    const notas: Nota[] = [];
    for (let i = 0; i < 6; i++) notas.push([i % 2 ? 69 : 74, i * 0.13, i === 5 ? 0.22 : 0.115, 1, i === 5 ? 0.05 : 0.55]);
    frase(k, b, t, 'oca', notas, 0.22);
  },

  /** Um bloco da arena caindo: pedra no chão. Toca a cada 0,4 s por até 45 s, então é discreto. */
  bloco(k, d, t) {
    const f = perto(k, 0.1);
    chiado(k, d, t, { tipo: 'bandpass', f: 520 * f, Q: 1.1, p: 1.5, a: 0.001, q: 0.07 });
    tom(k, d, t, { o: 'triangle', f: 300 * f, f1: 150 * f, tg: 0.03, p: 0.2, a: 0.002, q: 0.05 });
    tom(k, d, t, { f: 132 * f, f1: 52, tg: 0.08, p: 0.22, a: 0.002, q: 0.15 });
  },

  // ---- fins ----------------------------------------------------------------

  /** Venci a rodada: sobe o arpejo e abre o acorde. */
  venceuRodada(k, d, t) {
    const a = t + 0.24;
    tom(k, d, a, { o: 'redonda', f: hz(76), p: 0.1, a: 0.006, s: 0.08, q: 0.4 });
    tom(k, d, a, { o: 'redonda', f: hz(79), p: 0.1, a: 0.006, s: 0.08, q: 0.4 });
    tom(k, d, a, { o: 'triangle', f: hz(48), p: 0.2, a: 0.006, s: 0.08, q: 0.4 });
    frase(k, d, t, 'redonda', [[72, 0, 0.08], [76, 0.08, 0.08], [79, 0.16, 0.08], [84, 0.24, 0.5, 1, 0.01]], 0.22);
  },

  /** Perdi a rodada: três notas descendo, sem drama. */
  perdeuRodada(k, d, t) {
    frase(k, d, t, 'triangle', [[43, 0.34, 0.4, 1, 0.02]], 0.2);
    frase(k, d, t, 'redonda', [[67, 0, 0.16], [65, 0.17, 0.16], [62, 0.34, 0.4, 1, 0.02]], 0.2);
  },

  /** Empate: um dar de ombros — vai, vai, sobe um pouco e volta. */
  empate(k, d, t) {
    frase(k, d, t, 'redonda', [[67, 0, 0.1], [67, 0.12, 0.1], [69, 0.24, 0.1], [67, 0.36, 0.32, 1, 0.02]], 0.19);
  },

  /** Venci a partida: a fanfarra, com baixo, uma segunda voz e o brilho no fim. */
  venceuPartida(k, d, t) {
    frase(k, d, t, 'triangle', [[48, 0, 0.3], [55, 0.33, 0.22], [52, 0.57, 0.22], [48, 0.81, 0.85, 1, 0.02]], 0.22);
    frase(k, d, t, 'redonda', [[64, 0.33, 0.22], [72, 0.57, 0.22], [76, 0.81, 0.8, 1, 0.01]], 0.11);
    frase(k, d, t, 'redonda', [[72, 0.81, 0.8, 1, 0.01]], 0.09);
    frase(k, d, t, 'sine', [[88, 0.97, 0.07], [91, 1.04, 0.07], [96, 1.11, 0.45, 1, 0.01]], 0.05);
    frase(
      k, d, t, 'redonda',
      [[67, 0, 0.1], [72, 0.11, 0.1], [76, 0.22, 0.1], [79, 0.33, 0.22], [76, 0.57, 0.11], [79, 0.69, 0.11], [84, 0.81, 0.85, 1, 0.01]],
      0.23,
    );
  },

  /** Perdi a partida: a pentatônica menor descendo devagar até o lá. */
  perdeuPartida(k, d, t) {
    frase(k, d, t, 'triangle', [[45, 0, 0.46], [41, 0.48, 0.44], [45, 0.94, 0.62, 1, 0.02]], 0.2);
    frase(
      k, d, t, 'redonda',
      [[69, 0, 0.22], [67, 0.24, 0.22], [64, 0.48, 0.22], [60, 0.72, 0.2], [57, 0.94, 0.62, 1, 0.02]],
      0.2,
    );
  },
};

export const NOMES_DOS_SONS = Object.keys(MONTAR) as NomeDoSom[];

/** As receitas pelo nome, na forma que roda em qualquer contexto de áudio. */
export const RECEITAS = Object.fromEntries(
  NOMES_DOS_SONS.map((nome) => {
    const receita: Receita = (ctx, destino, t0, o) => {
      const k = kit(ctx, o);
      k.fim = t0;
      MONTAR[nome](k, destino, t0);
      return k.fim;
    };
    return [nome, receita];
  }),
) as Record<NomeDoSom, Receita>;
