/**
 * Os personagens, desenhados em código.
 *
 * Nada de imagem: desenhar em vez de carregar arquivo deixa o bundle leve,
 * escala sem serrilhar de 22 a 200 px e não abre a CSP para nada.
 *
 * Aqui vive o ESQUELETO, que é o mesmo para os oito: sombra, pés, corpo em
 * três tons, rosto, mãos e as poses. O que cada um tem de seu (silhueta, traço
 * da cabeça, marcas das costas) está em `boneco-moldes.ts`; as cores em
 * `boneco-cores.ts`; as contas de movimento em `boneco-anima.ts`.
 *
 * Nenhum estado por jogador: tudo é função do que chega por parâmetro. O mesmo
 * desenho serve aos cinco da arena e aos retratos das telas.
 */

import type { Personagem } from '@omi-bomba/protocol';
import type { Dir } from '@omi-bomba/rules';
import { augeDoPulo, detalheDe, faseDoPasso, morte, olhadela, piscando, pulo } from './boneco-anima';
import { VISUAL, paletaFantasma, paletaMaldita, paletaNormal, paletaQueimada, type Paleta } from './boneco-cores';
import { MOLDES, ORDEM, type Boca, type Ctx, type Molde, type Quadro } from './boneco-moldes';

export { VISUAL };

/** A cor de identidade: o anel do avatar, o placar, o nome no chat. */
export const corDoPersonagem = (p: Personagem): string => VISUAL[p].corpo;

/**
 * A pose do personagem. Quem desenha a arena diz o que está acontecendo; como
 * cada pose se parece é assunto deste arquivo.
 */
export interface Pose {
  /**
   * `normal`: parado ou andando (conforme `andando`). `carregando`: braços para
   * cima, com uma bomba na cabeça. `vitoria`: comemorando. `morrendo`: a
   * animação de quem foi pego, de `progresso` 0 a 1. `fantasma`: na borda.
   */
  tipo: 'normal' | 'carregando' | 'vitoria' | 'morrendo' | 'fantasma';
  /** De 0 a 1, para as poses que têm começo e fim (`morrendo`). */
  progresso?: number;
  /** Está de fato andando agora (`anda` sozinho não distingue parado de começo do passo). */
  andando?: boolean;
  /** Com a caveira: o personagem mostra que está amaldiçoado. */
  amaldicoado?: boolean;
  /**
   * A fase do passo, em voltas (uma volta são dois passos). Sem isto ela sai
   * da posição na arena; quem desenha fora dela (retrato, galeria) informa.
   */
  passo?: number;
}

const TAU = Math.PI * 2;
const NORMAL: Pose = { tipo: 'normal' };

/** Quanto cada personagem atrasa a comemoração em relação ao vizinho, em ms. */
const DEFASAGEM_DO_PULO = 97;

/**
 * O `tempo` que rende a melhor foto parada de uma pose: na vitória, o alto do
 * pulo (em 0 cada um estaria num ponto do ciclo, e alguns amassados no pouso).
 */
export const instanteDaFoto = (p: Personagem, tipo: Pose['tipo']): number =>
  tipo === 'vitoria' ? augeDoPulo(ORDEM[p] * DEFASAGEM_DO_PULO) : 0;

/** O corpo dos moldes vai até y = 0,36; encolhido, sobra chão para os pés aparecerem. */
const ESCALA = 0.92;
const BASE_DO_MOLDE = 0.36;
const BASE = 0.288;
/** Onde os pés pisam (o combinado com a arena é 0,38: é a sola). */
const CHAO = 0.335;

/** O que a camada cobre em volta do centro da casa, em casas. */
const CAMADA_X = 0.8;
const CAMADA_CIMA = 1.25;
const CAMADA_BAIXO = 0.6;

type Olhos = 'normal' | 'fechado' | 'feliz' | 'susto' | 'x' | 'tonto' | 'oco';
type Labios = Boca | 'onda';

/**
 * Desenha o personagem com o centro da casa em (cx, cy) e `t` de lado.
 *
 * Ocupa x em cx ± 0,48·t e y de cy − 0,78·t (ponta do traço da cabeça) a
 * cy + 0,46·t (sombra); a sola dos pés fica em cy + 0,38·t. `tempo` (ms) move
 * tudo que vive sozinho; `anda` só serve de pista de que há movimento quando a
 * pose não diz (`pose.andando`).
 */
export function desenharPersonagem(
  ctx: CanvasRenderingContext2D,
  p: Personagem,
  cx: number,
  cy: number,
  t: number,
  olhando: Dir = 'BAIXO',
  anda = 0,
  tempo = 0,
  pose: Pose = NORMAL,
): void {
  let alfa = 1;
  if (pose.tipo === 'fantasma') alfa = 0.8;
  else if (pose.tipo === 'morrendo') {
    const pr = pose.progresso ?? 0;
    // Em 1 não sobra nada: nem corpo, nem sombra.
    if (pr >= 1) return;
    alfa = morte(pr).alfa;
  }
  if (alfa >= 1) {
    boneco(ctx, p, cx, cy, t, olhando, anda, tempo, pose);
    return;
  }
  if (alfa <= 0.01) return;
  emCamada(ctx, cx, cy, t, alfa, (c, x, y) => boneco(c, p, x, y, t, olhando, anda, tempo, pose));
}

let tela: HTMLCanvasElement | null = null;

/**
 * Translúcido de verdade: o boneco é feito de formas empilhadas, e baixar o
 * alfa de cada uma deixaria ver as de baixo através das de cima (o corpo tem
 * três camadas; somadas, ficaria quase opaco). Então ele é desenhado inteiro
 * numa tela à parte e carimbado de uma vez. Só fantasma e o fim da morte
 * passam por aqui: no máximo uns quatro por quadro.
 */
function emCamada(
  ctx: Ctx, cx: number, cy: number, t: number, alfa: number,
  desenhar: (c: Ctx, x: number, y: number) => void,
): void {
  const m = ctx.getTransform();
  const esc = Math.hypot(m.a, m.b) || 1;
  const larg = Math.ceil(CAMADA_X * 2 * t * esc) + 2;
  const alt = Math.ceil((CAMADA_CIMA + CAMADA_BAIXO) * t * esc) + 2;
  tela ??= document.createElement('canvas');
  // Só cresce: redimensionar a cada quadro realoca a tela.
  if (tela.width < larg) tela.width = larg;
  if (tela.height < alt) tela.height = alt;
  const c = tela.getContext('2d');
  if (!c) return;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, larg, alt);
  // O canto da camada cai num pixel inteiro do destino, para o carimbo não borrar.
  const reto = m.b === 0 && m.c === 0;
  const x0 = reto ? (Math.round(m.a * (cx - CAMADA_X * t) + m.e) - m.e) / m.a : cx - CAMADA_X * t;
  const y0 = reto ? (Math.round(m.d * (cy - CAMADA_CIMA * t) + m.f) - m.f) / m.d : cy - CAMADA_CIMA * t;
  c.setTransform(esc, 0, 0, esc, 0, 0);
  desenhar(c, cx - x0, cy - y0);
  const antes = ctx.globalAlpha;
  ctx.globalAlpha = antes * alfa;
  ctx.drawImage(tela, 0, 0, larg, alt, x0, y0, larg / esc, alt / esc);
  ctx.globalAlpha = antes;
}

function boneco(
  ctx: Ctx, p: Personagem, cx: number, cy: number, t: number,
  olhando: Dir, anda: number, tempo: number, pose: Pose,
): void {
  const m = MOLDES[p];
  const i = ORDEM[p];
  const f = i * 0.9;
  const tipo = pose.tipo;
  const lod = detalheDe(t);
  // O contorno nunca tem menos de ~1 px: é ele que segura a silhueta na casa de 24.
  const lw = Math.max(0.03, 1.05 / t);

  // Morrer e comemorar são sempre de frente: a graça está no rosto.
  const deFrente = tipo === 'morrendo' || tipo === 'vitoria';
  const vista: 0 | 1 | 2 = deFrente || olhando === 'BAIXO' ? 0 : olhando === 'CIMA' ? 1 : 2;
  const lado = !deFrente && olhando === 'ESQUERDA' ? -1 : 1;
  const maldito = pose.amaldicoado === true && tipo !== 'morrendo';

  let v: Paleta = maldito ? paletaMaldita(p) : paletaNormal(p);
  // O corpo: sobe/desce, amassa, inclina.
  let dy = 0;
  let sx = 1;
  let sy = 1;
  let gira = 0;
  // O traço da cabeça.
  let bal = vista === 2 ? -0.1 : 0;
  let est = 1;
  let viva = 1;
  // O rosto.
  let olhos: Olhos = piscando(i, tempo) ? 'fechado' : 'normal';
  let labios: Labios = m.boca;
  let bocaK = 1;
  let ox = vista === 2 ? 0.7 : 0;
  let oy = 0;
  // Pés: quanto cada um está no ar (0..1) e quanto avançou (−1..1).
  let temPes = true;
  let arE = 0;
  let arD = 0;
  let av = 0;
  let pesY = 0;
  // Mãos, em casas a partir do centro (antes do espelho da vista de lado).
  const larg = m.larg * ESCALA;
  let mEx = -(larg + 0.035);
  let mEy = 0.1;
  let mDx = larg + 0.035;
  let mDy = 0.1;
  let sombra = 1;

  const respira = Math.sin(tempo / 520 + f);
  const andando = (pose.andando ?? anda > 0) && (tipo === 'normal' || tipo === 'carregando');

  if (tipo === 'normal' || tipo === 'carregando') {
    sy = 1 + 0.022 * respira;
    sx = 1 - 0.012 * respira;
    mEy += 0.012 * respira;
    mDy += 0.012 * respira;
    if (andando) {
      // Quem anda para a esquerda ou para cima vê a posição diminuir: a fase
      // roda ao contrário, e o pé que estava no ar andaria para trás.
      const sinal = olhando === 'ESQUERDA' || olhando === 'CIMA' ? -1 : 1;
      const th = TAU * (pose.passo ?? faseDoPasso(cx, cy, t)) * sinal;
      const s = Math.sin(th);
      arE = Math.max(0, -s);
      arD = Math.max(0, s);
      av = Math.cos(th);
      // O corpo sobe no meio de cada passo e gingando de um pé para o outro.
      dy -= 0.035 * Math.abs(s);
      if (vista === 2) {
        gira = 0.05;
        bal = -0.2 + 0.05 * s;
      } else {
        gira = 0.075 * av;
        bal = -0.12 * av;
        mEy += 0.04 * av;
        mDy -= 0.04 * av;
      }
    } else if (vista === 0 && lod === 2 && tipo === 'normal') {
      // Só no retrato grande: na arena o olhar diz para onde o boneco vai.
      ox = 0.85 * olhadela(i, tempo);
    }
    if (tipo === 'carregando') {
      // As mãos seguram a bomba por baixo (a arena a desenha em y = −0,68, raio 0,26).
      mEx = -0.255;
      mDx = 0.255;
      mEy = mDy = -0.535 - dy;
      est = 0.5;
      oy = -0.75;
      sy *= 0.97;
    }
    if (maldito) {
      olhos = 'tonto';
      labios = 'onda';
      gira += 0.06 * Math.sin(tempo / 300 + f);
    }
  } else if (tipo === 'vitoria') {
    const pl = pulo(tempo, i * DEFASAGEM_DO_PULO);
    dy = -0.17 * pl.alto;
    sy = pl.sy;
    sx = 2 - pl.sy;
    pesY = dy * 0.82;
    sombra = 1 - 0.35 * pl.alto;
    olhos = 'feliz';
    labios = 'aberta';
    bocaK = 1.25;
    // Braços para o alto, abanando.
    const abana = Math.sin(tempo / 90 + f) * 0.03;
    mEx = -(larg + 0.07) + abana;
    mDx = larg + 0.07 + abana;
    mEy = mDy = -0.2 + dy * 1.15;
    bal = 0.25 * Math.sin(tempo / 130 + f);
  } else if (tipo === 'morrendo') {
    const mo = morte(pose.progresso ?? 0);
    dy = mo.dy;
    sx = mo.sx;
    sy = mo.sy;
    gira = mo.gira;
    viva = 1 - mo.queimado;
    v = paletaQueimada(p, mo.queimado);
    pesY = mo.dy * 0.6;
    if (mo.ato === 0) {
      olhos = 'susto';
      labios = 'o';
      bocaK = 1.5;
      mEx -= 0.035 * mo.k;
      mDx += 0.035 * mo.k;
      mEy = mDy = 0.1 - 0.42 * Math.sin((Math.PI / 2) * mo.k) + dy;
    } else {
      olhos = mo.ato === 1 && mo.k < 0.5 ? 'tonto' : 'x';
      labios = 'onda';
      const cai = mo.ato === 1 ? mo.k : 1;
      mEy = mDy = 0.1 - 0.42 * (1 - cai) * (1 - cai) + (mo.ato > 1 ? 0.2 * (mo.ato === 2 ? mo.k : 1) : 0);
      mEx = -(larg * sx + 0.07);
      mDx = larg * sx + 0.07;
      bal = mo.gira * 2;
      est = Math.max(0.35, 1 - mo.queimado * 0.35 - (mo.ato === 2 ? 0.3 * mo.k : mo.ato === 3 ? 0.3 : 0));
    }
    sombra = mo.ato === 0 ? 1 - 0.3 * Math.sin(Math.PI * mo.k) : 1;
  } else {
    // Fantasma: flutua, sem pés nem sombra, de olho fundo.
    v = paletaFantasma(p);
    dy = -0.085 + 0.035 * Math.sin(tempo / 560 + f);
    sy = 1 + 0.02 * respira;
    temPes = false;
    sombra = 0;
    olhos = olhos === 'fechado' ? 'fechado' : 'oco';
    labios = 'o';
    mEx = -(larg - 0.02);
    mDx = larg - 0.02;
    mEy = mDy = 0.02 + dy + 0.02 * Math.sin(tempo / 560 + f + 1);
    bal += 0.08 * Math.sin(tempo / 700 + f);
    // Deslizando de lado, inclina para onde vai: a cauda fica para trás.
    if (vista === 2 && (pose.andando ?? anda > 0)) gira = 0.1;
  }

  const q: Quadro = { v, lod, lw, tempo, f, vista, bal, est, viva, alfa: 1 };

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(t * lado, t);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // --- Sombra no chão ---
  if (sombra > 0) {
    ctx.fillStyle = 'rgba(5,7,22,0.34)';
    ctx.beginPath();
    ctx.ellipse(0, 0.4, (larg + 0.03) * sombra * Math.min(1.25, sx), 0.058 * sombra, 0, 0, TAU);
    ctx.fill();
  }

  // --- Pés ---
  if (temPes) {
    if (vista === 2) {
      // De lado, um pé vai à frente e o outro atrás; o de trás desenha primeiro.
      pe(ctx, q, 0.02 - 0.14 * av, CHAO - 0.07 * arE + pesY, 0.025);
      pe(ctx, q, 0.02 + 0.14 * av, CHAO - 0.07 * arD + pesY, 0.025);
    } else {
      pe(ctx, q, -0.15, CHAO - 0.065 * arE + pesY, 0);
      pe(ctx, q, 0.15, CHAO - 0.065 * arD + pesY, 0);
    }
  }

  // --- Mãos que ficam atrás do corpo ---
  const maoAtras = vista === 1 && tipo !== 'carregando';
  if (maoAtras) {
    mao(ctx, q, mEx + 0.03, mEy + dy);
    mao(ctx, q, mDx - 0.03, mDy + dy);
  } else if (vista === 2 && tipo !== 'carregando') {
    // A mão de lá espia pela frente do corpo: é mais uma pista de para onde ele vai.
    mao(ctx, q, larg + 0.01 - 0.1 * av, 0.15 + dy);
  }

  // --- Corpo ---
  ctx.save();
  ctx.translate(0, BASE + dy);
  if (gira !== 0) ctx.rotate(gira);
  ctx.scale(sx * ESCALA, sy * ESCALA);
  ctx.translate(0, -BASE_DO_MOLDE);

  // O traço da cabeça nasce atrás do corpo.
  ctx.save();
  ctx.translate(0, m.topo);
  if (bal !== 0) ctx.rotate(bal);
  if (est !== 1) ctx.scale(1, est);
  m.atras(ctx, q);
  ctx.restore();

  corpo(ctx, m, q, !temPes);
  if (m.sobre) m.sobre(ctx, q);
  if (vista !== 1) rosto(ctx, m, q, olhos, labios, bocaK, ox, oy, tempo);
  ctx.restore();

  // --- Mãos da frente ---
  if (!maoAtras) {
    if (vista === 2 && tipo !== 'carregando') {
      // A de cá fica baixa e para trás, longe da boca.
      mao(ctx, q, -0.1 + 0.12 * av, 0.2 + dy - 0.025 * Math.abs(av));
    } else {
      mao(ctx, q, mEx, mEy + dy);
      mao(ctx, q, mDx, mDy + dy);
    }
  }
  ctx.restore();
}

/**
 * Um pé: meia-lua escura, com a ponta virada para `bico`. O contorno é a mesma
 * forma, maior, pintada por baixo: traçar custa o dobro de preencher, e são
 * quatro ou cinco bolinhas por boneco, por quadro.
 */
function pe(ctx: Ctx, q: Quadro, x: number, y: number, bico: number): void {
  const rx = 0.105 + Math.abs(bico);
  ctx.beginPath();
  ctx.ellipse(x + bico, y, rx + q.lw, 0.062 + q.lw, 0, 0, TAU);
  ctx.fillStyle = q.v.contorno;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x + bico, y, rx, 0.062, 0, 0, TAU);
  ctx.fillStyle = q.v.pe;
  ctx.fill();
}

/** O raio da mão, em casas. */
const MAO = 0.074;

/** Uma mão: bolinha clara solta do corpo. */
function mao(ctx: Ctx, q: Quadro, x: number, y: number): void {
  ctx.beginPath();
  ctx.arc(x, y, MAO + q.lw, 0, TAU);
  ctx.fillStyle = q.v.contorno;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, MAO, 0, TAU);
  ctx.fillStyle = q.v.mao;
  ctx.fill();
}

/** A cauda do fantasma: um fiapo que balança, emendado na base do corpo. */
function cauda(ctx: Ctx, m: Molde, q: Quadro): void {
  const o = Math.sin(q.tempo / 330 + q.f);
  const l = m.larg * 0.62;
  const px = 0.1 * o + 0.06;
  ctx.moveTo(-l, 0.2);
  ctx.lineTo(l, 0.2);
  ctx.bezierCurveTo(l, 0.36, 0.05 + px * 0.4, 0.4, px + 0.02, 0.56);
  ctx.bezierCurveTo(px - 0.1, 0.46, -l, 0.42, -l, 0.2);
  ctx.closePath();
}

/**
 * O corpo em três tons, sem gradiente: a mesma forma pintada três vezes, cada
 * vez um pouco mais para cima, recortada pela primeira. Sobra a sombra em
 * meia-lua embaixo e um fio de luz na borda de cima, que é o que destaca o
 * boneco do chão.
 */
function corpo(ctx: Ctx, m: Molde, q: Quadro, comCauda: boolean): void {
  const v = q.v;
  const tracar = (): void => {
    ctx.beginPath();
    m.corpo(ctx, q);
    if (comCauda) cauda(ctx, m, q);
  };
  tracar();
  if (v.borda !== null) {
    ctx.lineWidth = q.lw * 3.7;
    ctx.strokeStyle = v.borda;
    ctx.stroke();
  }
  ctx.lineWidth = q.lw * 2;
  ctx.strokeStyle = v.contorno;
  ctx.stroke();
  ctx.fillStyle = v.sombra;
  ctx.fill();

  ctx.save();
  ctx.clip();
  ctx.translate(0, -0.085);
  tracar();
  ctx.fillStyle = v.luz;
  ctx.fill();
  ctx.translate(0.012, 0.038);
  tracar();
  ctx.fillStyle = v.corpo;
  ctx.fill();
  ctx.translate(-0.012, 0.047);
  if (q.vista === 1) m.costas(ctx, q);
  if (q.lod > 0) {
    // O brilho de brinquedo, no ombro.
    ctx.beginPath();
    ctx.ellipse(-m.larg * 0.56, m.topo + 0.2, 0.07, 0.036, -0.7, 0, TAU);
    if (q.lod > 1) circulo(ctx, -m.larg * 0.56 + 0.085, m.topo + 0.135, 0.02);
    ctx.fillStyle = v.luz;
    ctx.fill();
  }
  ctx.restore();
}

function circulo(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.moveTo(x + r, y);
  ctx.arc(x, y, r, 0, TAU);
}

function rosto(
  ctx: Ctx, m: Molde, q: Quadro, olhos: Olhos, labios: Labios, bocaK: number,
  ox: number, oy: number, tonto: number,
): void {
  const v = q.v;
  const [dx, y, rx, ry] = m.olho;
  // De lado o rosto escorrega para a frente e o olho de lá estreita.
  const desl = q.vista === 2 ? m.larg * 0.36 : 0;
  const ap = q.vista === 2 ? 0.8 : 1;
  const xe = desl - dx * ap;
  const xd = desl + dx * ap;
  const rxd = q.vista === 2 ? rx * 0.74 : rx;

  if (m.bochecha && q.lod > 0 && (olhos === 'normal' || olhos === 'fechado' || olhos === 'feliz')) {
    ctx.fillStyle = v.bochecha;
    ctx.beginPath();
    ctx.ellipse(xe - rx * 0.9, y + ry + 0.035, 0.05, 0.03, 0, 0, TAU);
    if (q.vista !== 2) {
      ctx.moveTo(xd + rx * 0.9 + 0.05, y + ry + 0.035);
      ctx.ellipse(xd + rx * 0.9, y + ry + 0.035, 0.05, 0.03, 0, 0, TAU);
    }
    ctx.fill();
  }

  const pal = olhos === 'normal' ? m.palpebra : 0;
  olho(ctx, m, q, xe, y, rx, ry, olhos, ox, oy, pal, tonto, 0);
  olho(ctx, m, q, xd, y, rxd, ry, olhos, ox, oy, pal, tonto, 1);

  if (m.bravo > 0 && (olhos === 'normal' || olhos === 'fechado')) {
    // Sobrancelha zangada: a ponta de dentro desce e morde o olho.
    const b = m.bravo;
    ctx.beginPath();
    ctx.moveTo(xe - rx * 1.25, y - ry * (0.95 + 0.35 * b));
    ctx.lineTo(xe + rx * 1.0, y - ry * (0.95 - 0.55 * b));
    ctx.moveTo(xd + rxd * 1.25, y - ry * (0.95 + 0.35 * b));
    ctx.lineTo(xd - rxd * 1.0, y - ry * (0.95 - 0.55 * b));
    ctx.lineWidth = Math.max(q.lw * 1.3, 0.042);
    ctx.strokeStyle = v.contorno;
    ctx.stroke();
  }

  boca(ctx, q, labios, desl * 1.12, y + ry + 0.07, m.bocaL * bocaK * (q.vista === 2 ? 0.85 : 1));
}

function olho(
  ctx: Ctx, m: Molde, q: Quadro, x: number, y: number, rx: number, ry: number,
  modo: Olhos, ox: number, oy: number, palpebra: number, tonto: number, qual: number,
): void {
  const v = q.v;
  const fio = Math.max(q.lw * 1.15, 0.036);
  // Olho fechado é só um risco: em corpo escuro (o Carvão) risco escuro some.
  ctx.strokeStyle = m.olhoClaro && modo !== 'normal' ? v.branco : v.contorno;
  ctx.lineWidth = fio;
  if (modo === 'fechado') {
    ctx.beginPath();
    ctx.moveTo(x - rx, y + ry * 0.2);
    ctx.quadraticCurveTo(x, y + ry * 0.75, x + rx, y + ry * 0.2);
    ctx.stroke();
    return;
  }
  if (modo === 'feliz') {
    ctx.beginPath();
    ctx.moveTo(x - rx, y + ry * 0.45);
    ctx.quadraticCurveTo(x, y - ry * 1.15, x + rx, y + ry * 0.45);
    ctx.stroke();
    return;
  }
  if (modo === 'x') {
    const a = rx * 0.9;
    ctx.beginPath();
    ctx.moveTo(x - a, y - a);
    ctx.lineTo(x + a, y + a);
    ctx.moveTo(x + a, y - a);
    ctx.lineTo(x - a, y + a);
    // Em claro: o corpo já é fuligem, e X escuro sobre fuligem não se vê.
    ctx.lineWidth = fio * 1.25;
    ctx.strokeStyle = v.branco;
    ctx.stroke();
    return;
  }
  if (modo === 'oco') {
    ctx.beginPath();
    ctx.ellipse(x, y, rx * 0.86, ry * 0.92, 0, 0, TAU);
    ctx.fillStyle = v.pupila;
    ctx.fill();
    return;
  }
  const k = modo === 'susto' ? 1.28 : 1;
  // O aro escuro é uma elipse maior por baixo: mais nítido que traçar, e mais barato.
  ctx.beginPath();
  ctx.ellipse(x, y, rx * k + q.lw * 0.8, ry * k + q.lw * 0.8, 0, 0, TAU);
  ctx.fillStyle = v.contorno;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x, y, rx * k, ry * k, 0, 0, TAU);
  ctx.fillStyle = v.branco;
  ctx.fill();

  let px = x + ox * rx * 0.3;
  let py = y + oy * ry * 0.3 + ry * 0.08;
  let pr = rx * 0.62;
  if (modo === 'susto') pr = rx * 0.3;
  if (modo === 'tonto') {
    // Cada olho roda para um lado: não acha onde parar.
    const g = qual === 0 ? 1 : -1;
    const a = (tonto / 150) * g + qual * 2.4;
    if (q.lod > 0) {
      // Com espaço, uma espiral girando no lugar da pupila.
      ctx.beginPath();
      for (let n = 0; n <= 14; n++) {
        const u = n / 14;
        const b = a + u * 9 * g;
        const ex = x + Math.cos(b) * rx * 0.82 * u;
        const ey = y + Math.sin(b) * ry * 0.82 * u;
        if (n === 0) ctx.moveTo(ex, ey);
        else ctx.lineTo(ex, ey);
      }
      ctx.lineWidth = Math.max(q.lw * 0.8, rx * 0.2);
      ctx.strokeStyle = v.pupila;
      ctx.stroke();
      return;
    }
    px = x + Math.cos(a) * rx * 0.36;
    py = y + Math.sin(a) * ry * 0.36;
    pr = rx * 0.42;
  }
  ctx.beginPath();
  ctx.ellipse(px, py, pr, pr * (ry / rx) * 0.98, 0, 0, TAU);
  ctx.fillStyle = v.pupila;
  ctx.fill();
  if (q.lod > 0 && modo === 'normal') {
    ctx.beginPath();
    ctx.arc(px - pr * 0.3, py - pr * 0.42, pr * 0.34, 0, TAU);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }
  if (palpebra > 0) {
    // A pálpebra é um pedaço de corpo por cima do olho, com a borda marcada.
    const h = (ry * 2 + q.lw * 1.6) * palpebra;
    ctx.fillStyle = v.corpo;
    ctx.fillRect(x - rx - q.lw, y - ry - q.lw, (rx + q.lw) * 2, h);
    ctx.beginPath();
    ctx.moveTo(x - rx - q.lw * 0.6, y - ry - q.lw + h);
    ctx.lineTo(x + rx + q.lw * 0.6, y - ry - q.lw + h);
    ctx.strokeStyle = v.contorno;
    ctx.stroke();
  }
}

function boca(ctx: Ctx, q: Quadro, tipo: Labios, x: number, y: number, l: number): void {
  const v = q.v;
  ctx.lineWidth = Math.max(q.lw * 1.1, 0.034);
  ctx.strokeStyle = v.contorno;
  ctx.beginPath();
  switch (tipo) {
    case 'sorriso':
      ctx.moveTo(x - l, y);
      ctx.quadraticCurveTo(x, y + l * 1.1, x + l, y);
      ctx.stroke();
      return;
    case 'reta':
      ctx.moveTo(x - l, y + 0.015);
      ctx.lineTo(x + l, y + 0.015);
      ctx.stroke();
      return;
    case 'gato':
      ctx.moveTo(x - l, y);
      ctx.quadraticCurveTo(x - l / 2, y + l * 0.95, x, y + 0.005);
      ctx.quadraticCurveTo(x + l / 2, y + l * 0.95, x + l, y);
      ctx.stroke();
      return;
    case 'onda':
      ctx.moveTo(x - l * 1.2, y + 0.02);
      ctx.bezierCurveTo(x - l * 0.6, y - 0.03, x - l * 0.3, y + 0.07, x, y + 0.02);
      ctx.bezierCurveTo(x + l * 0.3, y - 0.03, x + l * 0.6, y + 0.07, x + l * 1.2, y + 0.02);
      ctx.stroke();
      return;
    case 'o':
      ctx.ellipse(x, y + l * 0.55, l * 0.62, l * 0.8, 0, 0, TAU);
      ctx.fillStyle = v.pupila;
      ctx.fill();
      return;
    case 'presa':
      ctx.moveTo(x - l, y + 0.02);
      ctx.quadraticCurveTo(x, y - 0.012, x + l, y + 0.02);
      ctx.stroke();
      // O dente de fora.
      ctx.beginPath();
      ctx.moveTo(x + l * 0.1, y + 0.006);
      ctx.lineTo(x + l * 0.75, y + 0.012);
      ctx.lineTo(x + l * 0.45, y + l * 0.85);
      ctx.closePath();
      ctx.fillStyle = v.branco;
      ctx.fill();
      if (q.lod > 0) {
        ctx.lineWidth = q.lw * 0.7;
        ctx.stroke();
      }
      return;
    case 'aberta':
      ctx.moveTo(x - l, y - 0.005);
      ctx.lineTo(x + l, y - 0.005);
      ctx.bezierCurveTo(x + l, y + l * 1.55, x - l, y + l * 1.55, x - l, y - 0.005);
      ctx.closePath();
      ctx.fillStyle = v.pupila;
      ctx.fill();
      if (q.lod > 0) {
        ctx.beginPath();
        ctx.ellipse(x, y + l * 0.92, l * 0.5, l * 0.26, 0, 0, TAU);
        ctx.fillStyle = '#ff7088';
        ctx.fill();
      }
      return;
  }
}
