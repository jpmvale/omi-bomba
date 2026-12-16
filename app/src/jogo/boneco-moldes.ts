/**
 * Os oito moldes: o que cada personagem tem de seu.
 *
 * O esqueleto é comum (corpo em peça única, mãos e pés soltos, olhos, boca) e
 * vive em `personagens.ts`; por isso as animações servem para todos. Aqui fica
 * o que muda de um para outro: a silhueta do corpo, o traço da cabeça, as
 * marcas das costas e as medidas do rosto.
 *
 * Tudo em unidades de casa, com a origem no centro da casa e y para baixo: os
 * pés pisam em y = 0,38 e a ponta do traço da cabeça não passa de y = −0,78.
 */

import type { Personagem } from '@omi-bomba/protocol';
import { ruido, type Detalhe } from './boneco-anima';
import type { Paleta } from './boneco-cores';

export type Ctx = CanvasRenderingContext2D;

/** O que o molde precisa saber do quadro que está sendo desenhado. */
export interface Quadro {
  v: Paleta;
  lod: Detalhe;
  /** Espessura do contorno, em casas. */
  lw: number;
  tempo: number;
  /** Defasagem do personagem, em radianos: os oito não balançam em coro. */
  f: number;
  /** 0 de frente, 1 de costas, 2 de lado (olhando para +x). */
  vista: 0 | 1 | 2;
  /** Inclinação do traço da cabeça, em radianos (o passo e o vento da corrida). */
  bal: number;
  /** Altura do traço da cabeça: 1 inteiro, menos quando há uma bomba em cima. */
  est: number;
  /** 1 aceso, 0 apagado (chamuscado): a chama, a fagulha e a brasa morrem. */
  viva: number;
  /** Opacidade de base do boneco (fantasma, sumindo). */
  alfa: number;
}

export type Boca = 'sorriso' | 'aberta' | 'o' | 'reta' | 'presa' | 'gato';

export interface Molde {
  /** Meia largura do corpo na altura das mãos. */
  larg: number;
  /** y do topo da cabeça, onde nasce o traço. */
  topo: number;
  /** Olhos: meia distância entre eles, altura, raio horizontal, raio vertical. */
  olho: readonly [number, number, number, number];
  boca: Boca;
  /** Meia largura da boca. */
  bocaL: number;
  /** Pálpebra de cima, como fração do olho coberta (0 = olho inteiro). */
  palpebra: number;
  /** Sobrancelha: 0 sem, positivo zangada (ponta de dentro para baixo). */
  bravo: number;
  bochecha: boolean;
  /** Olho claro mesmo pequeno: num corpo escuro, olho escuro não se vê. */
  olhoClaro: boolean;
  /** Traça o caminho do corpo (quem chama já deu `beginPath`). Subcaminhos no MESMO sentido. */
  corpo(ctx: Ctx, q: Quadro): void;
  /** O traço da cabeça, atrás do corpo. Origem no topo da cabeça. */
  atras(ctx: Ctx, q: Quadro): void;
  /** O que vai por cima do corpo em qualquer vista. Coordenadas do corpo. */
  sobre?(ctx: Ctx, q: Quadro): void;
  /** As marcas das costas: é o que faz as costas parecerem costas. */
  costas(ctx: Ctx, q: Quadro): void;
}

const TAU = Math.PI * 2;

// --- Ferramentas de forma ---

/** Completa a metade direita (do topo à base, pontos x,y) com o espelho. */
function espelhar(metade: readonly number[]): number[] {
  const todos = [...metade];
  for (let i = metade.length - 2; i >= 0; i -= 2) {
    const x = metade[i] as number;
    if (x !== 0) todos.push(-x, metade[i + 1] as number);
  }
  return todos;
}

/**
 * Curva fechada e macia: cada ponto é controle de uma quadrática e a curva
 * passa pelos pontos médios. Um ponto repetido vira quina.
 */
export function macio(ctx: Ctx, p: readonly number[]): void {
  const n = p.length;
  let ax = p[n - 2] as number;
  let ay = p[n - 1] as number;
  ctx.moveTo((ax + (p[0] as number)) / 2, (ay + (p[1] as number)) / 2);
  for (let i = 0; i < n; i += 2) {
    ax = p[i] as number;
    ay = p[i + 1] as number;
    ctx.quadraticCurveTo(ax, ay, (ax + (p[(i + 2) % n] as number)) / 2, (ay + (p[(i + 3) % n] as number)) / 2);
  }
  ctx.closePath();
}

/** Polígono fechado, espelhado em x quando `lado` é −1. */
function poligono(ctx: Ctx, p: readonly number[], lado = 1): void {
  ctx.moveTo((p[0] as number) * lado, p[1] as number);
  for (let i = 2; i < p.length; i += 2) ctx.lineTo((p[i] as number) * lado, p[i + 1] as number);
  ctx.closePath();
}

function circulo(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.moveTo(x + r, y);
  ctx.arc(x, y, r, 0, TAU);
}

/** Estrela de quatro pontas (a fagulha). */
export function estrela(ctx: Ctx, x: number, y: number, r: number, giro: number): void {
  for (let i = 0; i < 8; i++) {
    const a = giro + (i * Math.PI) / 4;
    const d = i % 2 === 0 ? r : r * 0.38;
    const px = x + Math.cos(a) * d;
    const py = y + Math.sin(a) * d;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/** Contorno escuro por fora, cor por dentro: o acabamento de toda forma fechada. */
export function pintar(ctx: Ctx, q: Quadro, cor: string): void {
  ctx.lineWidth = q.lw * 2;
  ctx.strokeStyle = q.v.contorno;
  ctx.stroke();
  ctx.fillStyle = cor;
  ctx.fill();
}

/** O mesmo para um traço aberto (pavio, caule, galho): escuro grosso, cor por cima. */
function cordao(ctx: Ctx, q: Quadro, grossura: number, cor: string): void {
  ctx.lineWidth = grossura + q.lw * 2;
  ctx.strokeStyle = q.v.contorno;
  ctx.stroke();
  ctx.lineWidth = grossura;
  ctx.strokeStyle = cor;
  ctx.stroke();
}

// --- Pavio: a bolinha de pólvora, com o pavio aceso ---

const C_PAVIO = espelhar([0, -0.42, 0.22, -0.42, 0.38, -0.25, 0.39, 0.06, 0.3, 0.34, 0, 0.36]);

const pavio: Molde = {
  larg: 0.36, topo: -0.41, olho: [0.13, -0.09, 0.075, 0.095],
  boca: 'aberta', bocaL: 0.065, palpebra: 0, bravo: 0, bochecha: true, olhoClaro: false,
  corpo: (ctx) => macio(ctx, C_PAVIO),
  atras(ctx, q) {
    const b = Math.sin(q.tempo / 380 + q.f) * 0.02;
    const px = 0.12 + b;
    const py = -0.23;
    ctx.beginPath();
    ctx.moveTo(0, 0.06);
    ctx.bezierCurveTo(-0.04, -0.12, 0.15 + b, -0.08, px, py);
    cordao(ctx, q, 0.05, '#dcb87c');
    if (q.viva < 0.5) return;
    // A fagulha estala: muda de tamanho e de giro a cada instante, sem sortear nada.
    const n = Math.floor(q.tempo / 75);
    const r = 0.07 + 0.035 * ruido(n + q.f);
    ctx.beginPath();
    estrela(ctx, px, py - 0.02, r, n * 0.9);
    ctx.fillStyle = '#ff8a1f';
    ctx.fill();
    ctx.beginPath();
    estrela(ctx, px, py - 0.02, r * 0.62, n * 0.9 + 0.6);
    ctx.fillStyle = q.v.detalhe;
    ctx.fill();
    if (q.lod > 0) {
      ctx.beginPath();
      circulo(ctx, px, py - 0.02, r * 0.22);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }
  },
  sobre(ctx, q) {
    // O bocal de onde sai o pavio.
    ctx.beginPath();
    ctx.ellipse(0, -0.395, 0.085, 0.04, 0, 0, TAU);
    ctx.lineWidth = q.lw * 1.4;
    ctx.strokeStyle = q.v.contorno;
    ctx.stroke();
    ctx.fillStyle = q.v.sombra;
    ctx.fill();
  },
  costas(ctx, q) {
    // A cinta de papel do rojão, que de frente o rosto esconde.
    ctx.beginPath();
    ctx.moveTo(-0.31, -0.02);
    ctx.quadraticCurveTo(0, 0.12, 0.31, -0.02);
    ctx.lineWidth = 0.1;
    ctx.strokeStyle = q.v.sombra;
    ctx.stroke();
    if (q.lod > 0) {
      ctx.lineWidth = 0.025;
      ctx.strokeStyle = q.v.luz;
      ctx.stroke();
    }
  },
};

// --- Brasa: uma gota de fogo, a labareda é a própria cabeça ---

const C_BRASA = espelhar([0, -0.35, 0.19, -0.35, 0.33, -0.2, 0.41, 0.07, 0.31, 0.34, 0, 0.36]);

/** A língua de fogo do meio, na escala `k` (1 por fora; menor para o miolo). */
function labareda(ctx: Ctx, q: Quadro, k: number, base: number): void {
  const alt = k * q.est * (0.5 + 0.5 * q.viva);
  const tx = (0.05 * Math.sin(q.tempo / 170 + q.f) + q.bal * 0.35) * k;
  const ty = base - (0.47 + 0.03 * Math.sin(q.tempo / 95 + q.f * 2)) * alt;
  const w = 0.2 * k;
  ctx.moveTo(-w, base);
  ctx.bezierCurveTo(-w * 1.4, base - 0.2 * alt, -w * 0.25, base - 0.24 * alt, tx, ty);
  ctx.bezierCurveTo(w * 0.15 + tx * 0.4, base - 0.3 * alt, w * 1.4, base - 0.24 * alt, w, base);
  ctx.closePath();
}

const brasa: Molde = {
  larg: 0.36, topo: -0.34, olho: [0.125, -0.05, 0.072, 0.085],
  boca: 'sorriso', bocaL: 0.06, palpebra: 0, bravo: 0.55, bochecha: false, olhoClaro: false,
  corpo(ctx, q) {
    macio(ctx, C_BRASA);
    labareda(ctx, q, 1, -0.27);
    // As duas labaredas de lado, cada uma no seu ritmo.
    const alt = q.est * (0.5 + 0.5 * q.viva);
    const a = Math.sin(q.tempo / 140 + q.f) * 0.03;
    const b = Math.sin(q.tempo / 115 + q.f + 2) * 0.03;
    ctx.moveTo(-0.27, -0.13);
    ctx.quadraticCurveTo(-0.37, -0.13 - 0.2 * alt, -0.26 + a, -0.13 - (0.38 + a) * alt);
    ctx.quadraticCurveTo(-0.2, -0.36, -0.08, -0.3);
    ctx.closePath();
    ctx.moveTo(0.08, -0.3);
    ctx.quadraticCurveTo(0.2, -0.36, 0.26 + b, -0.13 - (0.36 - b) * alt);
    ctx.quadraticCurveTo(0.37, -0.13 - 0.2 * alt, 0.27, -0.13);
    ctx.closePath();
  },
  atras() { /* a labareda é do corpo */ },
  sobre(ctx, q) {
    ctx.beginPath();
    labareda(ctx, q, 0.62, -0.3);
    ctx.fillStyle = q.v.detalhe;
    ctx.fill();
    if (q.viva > 0.5) {
      ctx.beginPath();
      labareda(ctx, q, 0.34, -0.31);
      ctx.fillStyle = '#fff1a3';
      ctx.fill();
    }
  },
  costas(ctx, q) {
    // O fogo escorre pelas costas.
    ctx.beginPath();
    ctx.moveTo(-0.15, -0.2);
    ctx.quadraticCurveTo(0, -0.3, 0.15, -0.2);
    ctx.quadraticCurveTo(0.13, 0.02, 0, 0.16);
    ctx.quadraticCurveTo(-0.13, 0.02, -0.15, -0.2);
    ctx.fillStyle = q.v.sombra;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-0.08, -0.22);
    ctx.quadraticCurveTo(0, -0.28, 0.08, -0.22);
    ctx.quadraticCurveTo(0.06, -0.06, 0, 0.04);
    ctx.quadraticCurveTo(-0.06, -0.06, -0.08, -0.22);
    ctx.fillStyle = q.v.detalhe;
    ctx.fill();
  },
};

// --- Faísca: uma estrela gordinha, com a crista estalando ---

const C_FAISCA = espelhar([
  0, -0.36, 0.17, -0.36, 0.27, -0.16, 0.46, -0.11, 0.46, -0.11, 0.33, 0.07, 0.31, 0.34, 0, 0.36,
]);

const faisca: Molde = {
  larg: 0.32, topo: -0.35, olho: [0.125, -0.1, 0.078, 0.088],
  boca: 'aberta', bocaL: 0.085, palpebra: 0, bravo: 0, bochecha: false, olhoClaro: false,
  corpo: (ctx) => macio(ctx, C_FAISCA),
  atras(ctx, q) {
    // As pontas mudam de tamanho aos trancos: é o estalo.
    const n = Math.floor(q.tempo / 110);
    const j = (k: number): number => (q.viva < 0.5 ? 0.7 : 0.82 + 0.3 * ruido(n + k * 7.3 + q.f));
    const j0 = j(0);
    const j1 = j(1);
    const j2 = j(2);
    ctx.beginPath();
    ctx.moveTo(-0.18, 0.06);
    ctx.lineTo(-0.25 * j1, -0.17 * j1);
    ctx.lineTo(-0.085, -0.09);
    ctx.lineTo(0, -0.345 * j0);
    ctx.lineTo(0.085, -0.09);
    ctx.lineTo(0.25 * j2, -0.17 * j2);
    ctx.lineTo(0.18, 0.06);
    ctx.closePath();
    pintar(ctx, q, q.v.detalhe);
    if (q.lod === 0 || q.viva < 0.5) return;
    // Uma centelha solta perto da cabeça, que aparece e some.
    const m = Math.floor(q.tempo / 280);
    if ((q.tempo / 280) % 1 > 0.55) return;
    const lado = ruido(m + q.f) > 0.5 ? 1 : -1;
    ctx.beginPath();
    estrela(ctx, lado * (0.3 + 0.1 * ruido(m * 3.1)), -0.26 + 0.2 * ruido(m * 1.7), 0.05, m);
    ctx.fillStyle = q.v.detalhe;
    ctx.fill();
  },
  costas(ctx, q) {
    ctx.beginPath();
    estrela(ctx, 0, -0.03, 0.15, Math.PI / 2);
    ctx.fillStyle = q.v.luz;
    ctx.fill();
  },
};

// --- Névoa: uma nuvem, com os gomos ondulando ---

const C_NEVOA = espelhar([0, -0.26, 0.26, -0.28, 0.4, -0.12, 0.42, 0.16, 0.31, 0.34, 0, 0.36]);
/** Os gomos: x, y, raio. */
const GOMOS = [0, -0.25, 0.165, -0.2, -0.17, 0.135, 0.2, -0.17, 0.135, -0.33, 0.03, 0.105, 0.33, 0.03, 0.105] as const;

const nevoa: Molde = {
  larg: 0.39, topo: -0.4, olho: [0.135, -0.04, 0.072, 0.085],
  boca: 'o', bocaL: 0.05, palpebra: 0.42, bravo: 0, bochecha: true, olhoClaro: false,
  corpo(ctx, q) {
    macio(ctx, C_NEVOA);
    for (let i = 0; i < GOMOS.length; i += 3) {
      const r = (GOMOS[i + 2] as number) * (1 + 0.06 * Math.sin(q.tempo / 420 + i + q.f));
      circulo(ctx, GOMOS[i] as number, GOMOS[i + 1] as number, r);
    }
  },
  atras(ctx, q) {
    // Um fiapo de vapor subindo: bolinhas cada vez menores, em S.
    const o = q.tempo / 520 + q.f;
    ctx.beginPath();
    circulo(ctx, 0.04 + 0.03 * Math.sin(o), -0.1, 0.075);
    circulo(ctx, -0.04 + 0.04 * Math.sin(o + 1.3), -0.21 + 0.012 * Math.sin(o * 1.4), 0.058);
    if (q.lod > 0) circulo(ctx, 0.03 + 0.05 * Math.sin(o + 2.6), -0.3 + 0.015 * Math.sin(o * 1.4 + 1), 0.04);
    pintar(ctx, q, q.v.detalhe);
  },
  costas(ctx, q) {
    // Um redemoinho.
    ctx.beginPath();
    ctx.arc(0, 0, 0.14, 0.4, Math.PI * 1.5);
    ctx.arc(0, -0.05, 0.09, Math.PI * 1.5, Math.PI * 0.5);
    ctx.arc(0, -0.01, 0.045, Math.PI * 0.5, Math.PI * 1.3);
    ctx.lineWidth = 0.045;
    ctx.strokeStyle = q.v.luz;
    ctx.stroke();
  },
};

// --- Trovão: um bloco pesado, com dois chifres de raio ---

const C_TROVAO = espelhar([
  0, -0.42, 0.32, -0.42, 0.42, -0.4, 0.42, -0.2, 0.39, 0.1, 0.38, 0.3, 0.3, 0.36, 0, 0.36,
]);
const RAIO = [0.12, 0.06, 0.21, -0.13, 0.15, -0.12, 0.31, -0.35, 0.265, -0.16, 0.33, -0.17, 0.3, 0.06] as const;
const RAIO_COSTAS = [0.05, -0.22, -0.1, 0, -0.01, 0, -0.06, 0.18, 0.11, -0.05, 0.02, -0.05, 0.1, -0.22] as const;

const trovao: Molde = {
  larg: 0.39, topo: -0.41, olho: [0.14, -0.08, 0.066, 0.075],
  boca: 'presa', bocaL: 0.075, palpebra: 0, bravo: 0.75, bochecha: false, olhoClaro: false,
  corpo: (ctx) => macio(ctx, C_TROVAO),
  atras(ctx, q) {
    // De tempos em tempos os chifres relampejam.
    const ciclo = (q.tempo + q.f * 400) % 2300;
    const clarao = q.viva > 0.5 && ciclo > 2180;
    ctx.beginPath();
    poligono(ctx, RAIO, 1);
    poligono(ctx, RAIO, -1);
    pintar(ctx, q, clarao ? '#ffffff' : q.v.detalhe);
    if (clarao && q.lod > 0) {
      ctx.beginPath();
      ctx.moveTo(-0.28, -0.3);
      ctx.lineTo(-0.1, -0.24);
      ctx.lineTo(-0.02, -0.33);
      ctx.lineTo(0.12, -0.25);
      ctx.lineTo(0.28, -0.3);
      ctx.lineWidth = 0.03;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    }
  },
  costas(ctx, q) {
    ctx.beginPath();
    poligono(ctx, RAIO_COSTAS);
    ctx.fillStyle = q.v.detalhe;
    ctx.fill();
  },
};

// --- Musgo: um monte baixo e largo, com um broto ---

const C_MUSGO = espelhar([0, -0.29, 0.23, -0.29, 0.4, -0.14, 0.45, 0.15, 0.34, 0.34, 0, 0.36]);

const musgo: Molde = {
  larg: 0.4, topo: -0.28, olho: [0.16, -0.02, 0.055, 0.065],
  boca: 'sorriso', bocaL: 0.085, palpebra: 0, bravo: 0, bochecha: true, olhoClaro: false,
  corpo: (ctx) => macio(ctx, C_MUSGO),
  atras(ctx, q) {
    ctx.rotate(0.13 * Math.sin(q.tempo / 650 + q.f));
    ctx.beginPath();
    ctx.moveTo(0, 0.06);
    ctx.quadraticCurveTo(0.04, -0.1, 0, -0.22);
    cordao(ctx, q, 0.045, q.v.sombra);
    // Duas folhas, uma maior que a outra.
    ctx.beginPath();
    ctx.moveTo(0, -0.21);
    ctx.quadraticCurveTo(0.06, -0.42, 0.27, -0.4);
    ctx.quadraticCurveTo(0.2, -0.2, 0, -0.21);
    ctx.moveTo(0, -0.21);
    ctx.quadraticCurveTo(-0.14, -0.18, -0.2, -0.33);
    ctx.quadraticCurveTo(-0.07, -0.38, 0, -0.21);
    pintar(ctx, q, q.v.detalhe);
    if (q.lod > 0) {
      ctx.beginPath();
      ctx.moveTo(0.03, -0.24);
      ctx.lineTo(0.18, -0.35);
      ctx.moveTo(-0.03, -0.24);
      ctx.lineTo(-0.13, -0.3);
      ctx.lineWidth = q.lw * 0.6;
      ctx.strokeStyle = q.v.sombra;
      ctx.stroke();
    }
  },
  sobre(ctx, q) {
    if (q.lod === 0 || q.vista === 1) return;
    // Pintas de musgo.
    ctx.beginPath();
    circulo(ctx, -0.3, 0.12, 0.035);
    circulo(ctx, -0.24, 0.19, 0.022);
    circulo(ctx, 0.27, -0.14, 0.028);
    ctx.fillStyle = q.v.sombra;
    ctx.fill();
  },
  costas(ctx, q) {
    ctx.beginPath();
    circulo(ctx, -0.1, -0.06, 0.1);
    circulo(ctx, 0.12, 0.05, 0.08);
    circulo(ctx, -0.14, 0.14, 0.05);
    circulo(ctx, 0.17, -0.12, 0.04);
    ctx.fillStyle = q.v.sombra;
    ctx.fill();
  },
};

// --- Coral: uma pílula alta, com dois galhos de coral ---

const C_CORAL = espelhar([0, -0.44, 0.2, -0.44, 0.32, -0.3, 0.33, 0, 0.33, 0.22, 0.26, 0.35, 0, 0.36]);

const coral: Molde = {
  larg: 0.33, topo: -0.42, olho: [0.12, -0.12, 0.075, 0.098],
  boca: 'gato', bocaL: 0.07, palpebra: 0, bravo: 0, bochecha: true, olhoClaro: false,
  corpo: (ctx) => macio(ctx, C_CORAL),
  atras(ctx, q) {
    // Os galhos balançam devagar, como debaixo d'água, um atrasado do outro.
    for (const k of [-1, 1]) {
      const o = 0.025 * Math.sin(q.tempo / 700 + q.f + k);
      ctx.beginPath();
      ctx.moveTo(k * 0.12, 0.08);
      ctx.quadraticCurveTo(k * 0.15, -0.1, k * 0.24 + o, -0.2);
      ctx.moveTo(k * 0.16, -0.05);
      ctx.lineTo(k * 0.33 + o, -0.09);
      ctx.moveTo(k * 0.185, -0.12);
      ctx.lineTo(k * 0.12 + o, -0.22);
      cordao(ctx, q, 0.078, q.v.detalhe);
      if (q.lod > 0) {
        ctx.beginPath();
        circulo(ctx, k * 0.24 + o, -0.2, 0.024);
        circulo(ctx, k * 0.33 + o, -0.09, 0.024);
        circulo(ctx, k * 0.12 + o, -0.22, 0.024);
        ctx.fillStyle = q.v.luz;
        ctx.fill();
      }
    }
  },
  costas(ctx, q) {
    ctx.beginPath();
    circulo(ctx, -0.12, -0.14, 0.06);
    circulo(ctx, 0.12, -0.05, 0.075);
    circulo(ctx, -0.08, 0.09, 0.055);
    circulo(ctx, 0.14, 0.17, 0.04);
    ctx.fillStyle = q.v.luz;
    ctx.fill();
  },
};

// --- Carvão: uma pedra facetada, com uma brasa ainda acesa no topo ---

const C_CARVAO = [-0.2, -0.42, 0.17, -0.43, 0.39, -0.23, 0.41, 0.1, 0.29, 0.36, -0.29, 0.36, -0.42, 0.08, -0.37, -0.25] as const;
const LASCA = [-0.15, 0.06, -0.06, -0.19, 0.09, -0.13, 0.17, 0.06] as const;

const carvao: Molde = {
  larg: 0.38, topo: -0.41, olho: [0.13, -0.08, 0.078, 0.08],
  boca: 'reta', bocaL: 0.06, palpebra: 0.34, bravo: 0, bochecha: false, olhoClaro: true,
  corpo: (ctx) => poligono(ctx, C_CARVAO),
  atras(ctx, q) {
    // A lasca em brasa: pulsa entre o laranja e o amarelo.
    const pulso = 0.5 + 0.5 * Math.sin(q.tempo / 260 + q.f);
    ctx.beginPath();
    poligono(ctx, LASCA);
    pintar(ctx, q, q.viva > 0.5 ? (pulso > 0.5 ? '#ffb04a' : q.v.detalhe) : q.v.sombra);
    if (q.viva > 0.5) {
      ctx.beginPath();
      ctx.moveTo(-0.07, 0.03);
      ctx.lineTo(-0.01, -0.11);
      ctx.lineTo(0.09, 0.03);
      ctx.closePath();
      ctx.fillStyle = pulso > 0.5 ? '#ffe27a' : '#ffb04a';
      ctx.fill();
    }
    if (q.lod === 0) return;
    // Fumacinha: sobe, encolhe e some.
    for (let i = 0; i < 2; i++) {
      const a = (q.tempo / 1500 + i / 2 + q.f) % 1;
      ctx.globalAlpha = q.alfa * (1 - a) * 0.75;
      ctx.beginPath();
      circulo(ctx, 0.02 + 0.05 * Math.sin(a * 6 + i * 2), -0.25 - 0.14 * a, 0.055 * (1 - 0.4 * a));
      ctx.fillStyle = '#d5dae4';
      ctx.fill();
    }
    ctx.globalAlpha = q.alfa;
  },
  sobre(ctx, q) {
    if (q.lod === 0 || q.vista === 1 || q.viva < 0.5) return;
    // Uma rachadura quente no canto.
    ctx.beginPath();
    ctx.moveTo(0.36, 0.02);
    ctx.lineTo(0.27, 0.1);
    ctx.lineTo(0.31, 0.17);
    ctx.lineTo(0.22, 0.27);
    ctx.lineWidth = 0.028;
    ctx.strokeStyle = q.v.detalhe;
    ctx.stroke();
  },
  costas(ctx, q) {
    ctx.beginPath();
    ctx.moveTo(-0.12, -0.26);
    ctx.lineTo(0.02, -0.12);
    ctx.lineTo(-0.07, -0.02);
    ctx.lineTo(0.08, 0.1);
    ctx.lineTo(0.02, 0.22);
    ctx.moveTo(0.02, -0.12);
    ctx.lineTo(0.17, -0.17);
    ctx.lineWidth = 0.04;
    ctx.strokeStyle = q.viva > 0.5 ? q.v.detalhe : q.v.sombra;
    ctx.stroke();
  },
};

export const MOLDES: Record<Personagem, Molde> = { pavio, brasa, faisca, nevoa, trovao, musgo, coral, carvao };

/** A posição de cada um na lista: é o que defasa as animações. */
export const ORDEM: Record<Personagem, number> = {
  pavio: 0, brasa: 1, faisca: 2, nevoa: 3, trovao: 4, musgo: 5, coral: 6, carvao: 7,
};
