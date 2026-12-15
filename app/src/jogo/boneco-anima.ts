/**
 * O movimento dos bonecos. Parte pura: entra tempo, sai número.
 *
 * Nada aqui guarda estado por jogador. O mesmo desenho é chamado para cinco
 * bonecos na arena e para os retratos das telas, então toda animação é função
 * do que chega por parâmetro (tempo, fase do passo, progresso da pose).
 */

/** Quanto detalhe cabe: 0 na casa do celular, 1 na do desktop, 2 nos retratos grandes. */
export type Detalhe = 0 | 1 | 2;

/**
 * Abaixo de ~30 px o detalhe fino vira ruído (o brilho do olho tem meio pixel),
 * então o boneco simplifica sozinho. Acima de 64 px sobra espaço para textura.
 */
export const detalheDe = (t: number): Detalhe => (t < 30 ? 0 : t < 64 ? 1 : 2);

/** Ruído determinístico em 0..1: o "acaso" de uma faísca sem sortear nada. */
export function ruido(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

const PISCADA_MS = 130;

/**
 * Está de olho fechado? Cada personagem (`i` de 0 a 7) pisca num ritmo e numa
 * defasagem próprios, para os cinco da arena não piscarem em coro. A piscada
 * fica no FIM do período: em `tempo` 0 (o retrato parado) todos estão de olho
 * aberto.
 */
export function piscando(i: number, tempo: number): boolean {
  const periodo = 2600 + i * 410;
  const t = (((tempo + i * 700) % periodo) + periodo) % periodo;
  return t > periodo - PISCADA_MS;
}

/**
 * A fase do passo, em voltas: uma volta são DUAS casas (um pé por casa).
 *
 * Sai da posição, não de `anda`: `anda` recomeça em 0 a cada casa e não sabe
 * se esta é a casa do pé esquerdo ou do direito, e uma volta inteira por casa
 * dá 13 batidas de pé por segundo na velocidade máxima, que na tela é tremor.
 * A posição desenhada é contínua (já vem interpolada a 60 qps), e no centro
 * de cada casa a fase cai num múltiplo de meia volta, onde os pés estão juntos
 * no chão: parar ali não dá tranco.
 */
export const faseDoPasso = (cx: number, cy: number, t: number): number => (cx + cy) / (2 * t);

/**
 * A olhadela de quem está parado: de tempos em tempos os olhos vão a um lado e
 * voltam. Devolve −1 (esquerda) a 1 (direita); 0 na maior parte do tempo, e em
 * `tempo` 0, para o retrato parado olhar para quem o vê.
 */
export function olhadela(i: number, tempo: number): number {
  const periodo = 4700 + i * 370;
  // Sem defasagem de partida: o período de cada um já é outro, e em `tempo` 0
  // todos têm de estar olhando para a frente.
  const t = ((tempo % periodo) + periodo) % periodo;
  const ini = periodo - OLHADELA_MS;
  if (t < ini) return 0;
  const k = (t - ini) / OLHADELA_MS;
  // Vai depressa, fica, volta depressa.
  const forca = Math.min(1, k * 6, (1 - k) * 6);
  // O lado alterna a cada vez, sem sortear.
  const vez = Math.floor(tempo / periodo);
  return (vez % 2 === 0 ? 1 : -1) * forca;
}

const OLHADELA_MS = 1100;

/** O corpo no ciclo da comemoração. */
export interface Pulo {
  /** Altura do pulo, 0 no chão a 1 no alto. */
  alto: number;
  /** Escala vertical do corpo (estica na subida, amassa no pouso). */
  sy: number;
}

const VITORIA_MS = 780;
const NO_AR = 0.6;

/** O instante em que o pulo está no alto: é a foto parada da comemoração. */
export const augeDoPulo = (defasagem: number): number => (VITORIA_MS * NO_AR) / 2 - defasagem;

/** A comemoração: pulo, pouso amassado, de novo. */
export function pulo(tempo: number, defasagem: number): Pulo {
  const u = ((((tempo + defasagem) % VITORIA_MS) + VITORIA_MS) % VITORIA_MS) / VITORIA_MS;
  if (u < NO_AR) {
    const k = u / NO_AR;
    // Estica na saída e na chegada, mas entra e sai do esticão em ~3 quadros:
    // 10% de escala de um quadro para o outro é tranco, não elasticidade.
    const estica = Math.abs(Math.cos(Math.PI * k)) * Math.min(1, k * 10, (1 - k) * 10);
    return { alto: Math.sin(Math.PI * k), sy: 1 + 0.1 * estica };
  }
  const k = (u - NO_AR) / (1 - NO_AR);
  return { alto: 0, sy: 1 - 0.17 * Math.sin(Math.PI * k) * (1 - k * 0.4) };
}

/** A morte, quadro a quadro. */
export interface Morte {
  /** 0 susto, 1 chamuscado, 2 achatando, 3 sumindo. */
  ato: 0 | 1 | 2 | 3;
  /** Progresso dentro do ato, 0..1. */
  k: number;
  /** Deslocamento vertical do corpo, em casas (negativo sobe). */
  dy: number;
  sx: number;
  sy: number;
  /** Inclinação, em radianos. */
  gira: number;
  /** 0 inteiro, 1 fuligem. */
  queimado: number;
  /** Opacidade do que resta. Em `progresso` 1 é 0: não sobra nada. */
  alfa: number;
}

const SUSTO = 0.16;
const CHAMUSCA = 0.52;
const ACHATA = 0.78;

/**
 * Os quatro atos da morte, em ~1 s: leva o susto (pula esticado, olho
 * arregalado), fica chamuscado e tonto, desaba numa panqueca e some numa
 * fumacinha. Tom de desenho animado: ninguém sangra, vira fuligem.
 */
export function morte(progresso: number): Morte {
  const p = Math.min(1, Math.max(0, progresso));
  if (p < SUSTO) {
    const k = p / SUSTO;
    const s = Math.sin(Math.PI * k);
    return { ato: 0, k, dy: -0.13 * s, sx: 1 - 0.1 * s, sy: 1 + 0.2 * s, gira: 0, queimado: 0, alfa: 1 };
  }
  if (p < CHAMUSCA) {
    const k = (p - SUSTO) / (CHAMUSCA - SUSTO);
    // Pousa do susto com um amassado que morre rápido, e fica bambo. O seno
    // parte de zero: o amassado chega em dois quadros, não de um para o outro.
    const mola = 0.17 * Math.exp(-k * 5) * Math.sin(k * 14);
    return {
      ato: 1, k, dy: 0, sx: 1 + mola * 0.7, sy: 1 - mola,
      gira: 0.13 * Math.sin(k * Math.PI * 3) * (0.4 + 0.6 * k),
      queimado: Math.min(1, k * 3.2), alfa: 1,
    };
  }
  if (p < ACHATA) {
    const k = (p - CHAMUSCA) / (ACHATA - CHAMUSCA);
    const e = k * k;
    return { ato: 2, k, dy: 0, sx: 1 + 0.42 * e, sy: 1 - 0.85 * e, gira: 0, queimado: 1, alfa: 1 };
  }
  const k = (p - ACHATA) / (1 - ACHATA);
  return { ato: 3, k, dy: 0, sx: 1.42 - 0.3 * k, sy: 0.15 - 0.05 * k, gira: 0, queimado: 1, alfa: 1 - k };
}
