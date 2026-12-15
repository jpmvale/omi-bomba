/**
 * O barramento mestre: por onde todo som passa antes de sair.
 *
 *   vozes → entrada → compressor → acerto → teto → volume → saída
 *
 * O compressor segura a soma quando muita coisa soa junta (uma corrente de
 * explosões em cima da fanfarra); o teto é um limitador de verdade — uma curva
 * que nunca devolve mais que −1,4 dBFS, entre o que entrar. O volume do jogador
 * vem DEPOIS dos dois: assim a dinâmica é a mesma em qualquer volume, e a
 * medição feita uma vez vale para todos.
 */

/** O que o teto deixa passar, no máximo (0,85 ≈ −1,4 dBFS). */
export const TETO = 0.85;
/** Até aqui o teto não mexe no sinal; daqui para cima, dobra suave até `TETO`. */
const TETO_RETO = 0.6;

/**
 * O compressor do navegador soma sozinho um ganho de compensação que depende
 * do limiar e da razão (com estes números, medido no Chromium: +4,6 dB).
 * `ACERTO` desfaz isso, para o som baixo sair como entrou.
 */
const ACERTO = 0.59;

let curvaDoTeto: Float32Array<ArrayBuffer> | null = null;

function teto(): Float32Array<ArrayBuffer> {
  if (curvaDoTeto) return curvaDoTeto;
  const n = 2049;
  const curva = new Float32Array(n);
  const folga = TETO - TETO_RETO;
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    const m = Math.abs(x);
    const y = m <= TETO_RETO ? m : TETO_RETO + folga * Math.tanh((m - TETO_RETO) / folga);
    curva[i] = Math.sign(x) * y;
  }
  curvaDoTeto = curva;
  return curva;
}

export interface Barra {
  /** Onde as vozes se ligam. */
  entrada: GainNode;
  /** O volume do jogador (0 no mudo). */
  volume: GainNode;
}

export function criarBarra(ctx: BaseAudioContext, destino: AudioNode = ctx.destination): Barra {
  const entrada = ctx.createGain();
  const compressor = ctx.createDynamicsCompressor();
  const acerto = ctx.createGain();
  const limite = ctx.createWaveShaper();
  const volume = ctx.createGain();

  compressor.threshold.value = -15;
  compressor.knee.value = 9;
  compressor.ratio.value = 5;
  // Ataque curto, mas não zero: o estalo da explosão passa inteiro e o corpo é que é segurado.
  compressor.attack.value = 0.004;
  compressor.release.value = 0.16;
  acerto.gain.value = ACERTO;
  limite.curve = teto();

  entrada.connect(compressor).connect(acerto).connect(limite).connect(volume).connect(destino);
  return { entrada, volume };
}

/** O ganho de um volume de 0 a 1: ao quadrado, que é como o ouvido conta. */
export const ganhoDoVolume = (volume: number): number => volume * volume;
