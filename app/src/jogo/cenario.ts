/**
 * O cenário da arena: chão, borda, pilares, caixas e os blocos do fechamento.
 *
 * É a parte da arena que quase nunca muda — só quando uma caixa quebra ou um
 * bloco cai. Por isso mora numa camada fora da tela, pintada uma vez e copiada
 * a cada quadro; redesenha só as casas que mudaram (e as vizinhas que recebem
 * a sombra delas).
 *
 * O volume é "2,5D de brinquedo": cada bloco cabe na própria casa, com a face
 * de cima nos ~3/4 superiores e a face da frente embaixo. Nada invade a casa
 * vizinha, então ninguém fica escondido atrás de parede — a profundidade vem
 * da face da frente, do contorno e da sombra projetada no chão.
 */

import { ALTURA, LARGURA } from '@omi-bomba/rules';
import { COR } from './paleta';
import { acaso, arredondado, type Ctx } from './pincel';

export type Bloco = 'borda' | 'pilar' | 'fechado' | 'caixa';

/** Quanto da altura da casa é a face da frente do bloco. */
const FRENTE = 0.27;

const eBorda = (x: number, y: number): boolean => x === 0 || y === 0 || x === LARGURA - 1 || y === ALTURA - 1;
const ePilar = (x: number, y: number): boolean => x % 2 === 0 && y % 2 === 0;

/** O que há na casa: um dos blocos, ou `null` para chão. Fora da grade conta como borda. */
export function blocoEm(grade: string, x: number, y: number): Bloco | null {
  if (x < 0 || y < 0 || x >= LARGURA || y >= ALTURA) return 'borda';
  const c = grade[y * LARGURA + x];
  if (c === '2') return 'caixa';
  if (c !== '1') return null;
  if (eBorda(x, y)) return 'borda';
  return ePilar(x, y) ? 'pilar' : 'fechado';
}

/** As casas que mudaram entre duas grades (índices). Grades de tamanhos diferentes: todas. */
export function casasMudadas(antes: string, depois: string): number[] {
  const mudou: number[] = [];
  const todas = antes.length !== depois.length;
  for (let i = 0; i < depois.length; i++) if (todas || antes[i] !== depois[i]) mudou.push(i);
  return mudou;
}

function chao(ctx: Ctx, x: number, y: number, w: number, h: number, u: number, cx: number, cy: number): void {
  const junta = Math.max(1, Math.round(u * 0.03));
  ctx.fillStyle = COR.chaoJunta;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = (cx + cy) % 2 === 0 ? COR.chaoA : COR.chaoB;
  arredondado(ctx, x + junta, y + junta, w - 2 * junta, h - 2 * junta, u * 0.1);
  ctx.fill();
  // Um filete de luz em cima: é o que faz o ladrilho parecer peça e não tinta.
  ctx.fillStyle = COR.chaoLuz;
  ctx.globalAlpha = 0.5;
  ctx.fillRect(x + junta + u * 0.1, y + junta, w - 2 * junta - u * 0.2, Math.max(1, Math.round(u * 0.035)));
  ctx.globalAlpha = 1;
  // Pintas em uma casa a cada três, sempre as mesmas: quebra o carimbo sem virar ruído.
  const s = acaso(cx * 31 + 7, cy * 17 + 3);
  if (s < 0.34) {
    ctx.fillStyle = COR.chaoPinta;
    const r = Math.max(1, u * 0.035);
    for (let k = 0; k < 2; k++) {
      const px = x + w * (0.22 + 0.56 * acaso(cx * 13 + k, cy * 29));
      const py = y + h * (0.28 + 0.5 * acaso(cx * 5, cy * 11 + k));
      ctx.beginPath();
      ctx.arc(px, py, r * (1 + k * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** A sombra que os blocos de cima e da esquerda deitam nesta casa de chão (a luz vem de cima, à esquerda). */
function sombra(ctx: Ctx, x: number, y: number, w: number, h: number, u: number, grade: string, cx: number, cy: number): void {
  const cima = blocoEm(grade, cx, cy - 1) !== null;
  const esq = blocoEm(grade, cx - 1, cy) !== null;
  const canto = blocoEm(grade, cx - 1, cy - 1) !== null;
  const a = Math.round(u * 0.2);
  const l = Math.round(u * 0.13);
  ctx.fillStyle = '#060918';
  if (cima) {
    ctx.globalAlpha = 0.34;
    ctx.fillRect(x, y, w, Math.round(a * 0.62));
    ctx.globalAlpha = 0.16;
    ctx.fillRect(x, y + Math.round(a * 0.62), w, a - Math.round(a * 0.62));
  }
  if (esq) {
    ctx.globalAlpha = 0.24;
    ctx.fillRect(x, y + (cima ? a : 0), l, h - (cima ? a : 0));
  }
  if (canto && !cima && !esq) {
    ctx.globalAlpha = 0.2;
    ctx.fillRect(x, y, l, Math.round(a * 0.62));
  }
  ctx.globalAlpha = 1;
}

/** Um volume arredondado: contorno, face da frente e face de cima. Devolve a caixa da face de cima. */
function volume(
  ctx: Ctx, x: number, y: number, w: number, h: number, u: number,
  topo: string, frente: string, contorno: string, raio: number,
): [number, number, number, number, number] {
  const lw = Math.max(1, Math.round(u * 0.05));
  const hf = Math.round(h * FRENTE);
  ctx.fillStyle = contorno;
  arredondado(ctx, x, y, w, h, raio);
  ctx.fill();
  ctx.fillStyle = frente;
  arredondado(ctx, x + lw, y + lw, w - 2 * lw, h - 2 * lw, raio - lw);
  ctx.fill();
  const th = h - hf - lw;
  ctx.fillStyle = topo;
  arredondado(ctx, x + lw, y + lw, w - 2 * lw, th, raio - lw);
  ctx.fill();
  return [x + lw, y + lw, w - 2 * lw, th, lw];
}

/**
 * Um bloco solto (pilar, caixa ou bloco do fechamento) na caixa (x, y, w, h).
 * `u` é o lado da casa na mesma unidade; `semente` escolhe a variação.
 * Exportado porque o bloco que cai do céu é o mesmo desenho.
 */
export function desenharBloco(ctx: Ctx, tipo: Exclude<Bloco, 'borda'>, x: number, y: number, w: number, h: number, u: number, semente = 0): void {
  const m = Math.max(1, Math.round(u * 0.035));
  const bx = x + m;
  const by = y + m;
  const bw = w - 2 * m;
  const bh = h - m;
  const raio = u * 0.16;
  if (tipo === 'pilar') {
    const [tx, ty, tw, th] = volume(ctx, bx, by, bw, bh, u, COR.pilarTopo, COR.pilarFrente, COR.contorno, raio);
    // Uma placa mais clara no topo e a quina de baixo sombreada: pedra polida.
    ctx.fillStyle = COR.pilarLuz;
    arredondado(ctx, tx + tw * 0.14, ty + th * 0.14, tw * 0.72, th * 0.66, u * 0.09);
    ctx.fill();
    ctx.fillStyle = COR.pilarTopo;
    arredondado(ctx, tx + tw * 0.14, ty + th * 0.26, tw * 0.72, th * 0.54, u * 0.08);
    ctx.fill();
    ctx.fillStyle = COR.pilarSombra;
    ctx.globalAlpha = 0.55;
    ctx.fillRect(tx + u * 0.1, ty + th, tw - u * 0.2, Math.max(1, Math.round(u * 0.04)));
    ctx.globalAlpha = 1;
    return;
  }
  if (tipo === 'fechado') {
    const [tx, ty, tw, th] = volume(ctx, bx, by, bw, bh, u, COR.fechadoTopo, COR.fechadoFrente, COR.fechadoContorno, raio);
    ctx.fillStyle = COR.fechadoLuz;
    ctx.globalAlpha = 0.75;
    ctx.fillRect(tx + u * 0.12, ty + Math.max(1, u * 0.04), tw - u * 0.24, Math.max(1, Math.round(u * 0.06)));
    ctx.globalAlpha = 1;
    // A marca afundada no topo: bloco carimbado, diferente do pilar mesmo sem cor.
    ctx.strokeStyle = COR.fechadoMarca;
    ctx.lineWidth = Math.max(1, u * 0.07);
    ctx.lineCap = 'round';
    const mx = tx + tw / 2;
    const my = ty + th * 0.56;
    const k = Math.min(tw, th) * 0.2;
    ctx.beginPath();
    ctx.moveTo(mx - k, my - k);
    ctx.lineTo(mx + k, my + k);
    ctx.moveTo(mx + k, my - k);
    ctx.lineTo(mx - k, my + k);
    ctx.stroke();
    return;
  }
  // Caixa de madeira: moldura, tábuas e a frente ripada.
  const [tx, ty, tw, th, lw] = volume(ctx, bx, by, bw, bh, u, COR.caixaTopo, COR.caixaFrente, COR.caixaContorno, u * 0.1);
  const deitada = acaso(semente, 5) < 0.5;
  const fil = Math.max(1, Math.round(u * 0.045));
  ctx.fillStyle = COR.caixaLuz;
  ctx.fillRect(tx + fil, ty + fil * 0.5, tw - 2 * fil, fil);
  ctx.fillStyle = COR.caixaTabua;
  // A moldura do tampo.
  const mo = Math.max(1, Math.round(u * 0.09));
  ctx.fillRect(tx, ty + th - mo * 0.8, tw, mo * 0.8);
  ctx.fillRect(tx, ty + fil * 1.5, mo * 0.8, th - fil * 1.5);
  ctx.fillRect(tx + tw - mo * 0.8, ty + fil * 1.5, mo * 0.8, th - fil * 1.5);
  // Duas juntas de tábua, deitadas ou em pé conforme a caixa.
  for (const f of [0.36, 0.66]) {
    if (deitada) ctx.fillRect(tx + mo, ty + th * f, tw - 2 * mo, fil);
    else ctx.fillRect(tx + tw * f - fil / 2 + (f < 0.5 ? -tw * 0.02 : tw * 0.02), ty + fil * 2, fil, th - mo - fil * 2);
  }
  // A frente: sombra embaixo do tampo e ripas.
  const fy = ty + th;
  const fh = by + bh - lw - fy;
  ctx.fillStyle = COR.caixaFrenteSombra;
  ctx.fillRect(tx, fy, tw, Math.max(1, Math.round(fh * 0.3)));
  if (u >= 20) {
    ctx.fillRect(tx + tw * 0.3, fy, fil, fh);
    ctx.fillRect(tx + tw * 0.7 - fil, fy, fil, fh);
  }
}

/** A borda é uma muralha contínua: cada casa emenda nas vizinhas de borda e só mostra frente para dentro. */
function borda(ctx: Ctx, x: number, y: number, w: number, h: number, u: number, grade: string, cx: number, cy: number): void {
  const lw = Math.max(1, Math.round(u * 0.05));
  const sulDentro = cy < ALTURA - 1 && blocoEm(grade, cx, cy + 1) !== 'borda';
  const sulFora = cy === ALTURA - 1;
  const hf = sulDentro || sulFora ? Math.round(h * FRENTE) : 0;
  ctx.fillStyle = COR.bordaTopo;
  ctx.fillRect(x, y, w, h - hf);
  if (hf > 0) {
    ctx.fillStyle = COR.bordaFrente;
    ctx.fillRect(x, y + h - hf, w, hf);
  }
  // Juntas discretas entre as pedras, alternadas para não alinhar com o chão.
  ctx.fillStyle = COR.bordaJunta;
  const j = Math.max(1, Math.round(u * 0.035));
  const horizontal = cy === 0 || cy === ALTURA - 1;
  if (horizontal && cx > 0 && cx < LARGURA - 1) ctx.fillRect(x + (cx % 2 === 0 ? Math.round(w * 0.5) : 0), y, j, h - hf);
  if (!horizontal) ctx.fillRect(x, y + (cy % 2 === 0 ? Math.round(h * 0.5) : 0), w, j);
  // Luz na quina de cima de quem está na fileira do topo e na coluna da esquerda.
  ctx.fillStyle = COR.bordaLuz;
  if (cy === 0) ctx.fillRect(x, y + lw, w, Math.max(1, Math.round(u * 0.05)));
  if (cx === 0) ctx.fillRect(x + lw, y, Math.max(1, Math.round(u * 0.05)), h - hf);
  // Contorno: por fora da arena e na divisa com o que não é borda.
  ctx.fillStyle = COR.contorno;
  if (cy === 0) ctx.fillRect(x, y, w, lw);
  if (cx === 0) ctx.fillRect(x, y, lw, h);
  if (cx === LARGURA - 1) ctx.fillRect(x + w - lw, y, lw, h);
  if (sulFora) ctx.fillRect(x, y + h - lw, w, lw);
  if (sulDentro) {
    ctx.fillRect(x, y + h - lw, w, lw);
    ctx.globalAlpha = 0.5;
    ctx.fillRect(x, y + h - hf, w, Math.max(1, Math.round(lw * 0.6)));
    ctx.globalAlpha = 1;
  }
  if (cy > 0 && blocoEm(grade, cx, cy - 1) !== 'borda') ctx.fillRect(x, y, w, lw);
  if (cx < LARGURA - 1 && blocoEm(grade, cx + 1, cy) !== 'borda') ctx.fillRect(x + w - lw, y, lw, h);
  if (cx > 0 && blocoEm(grade, cx - 1, cy) !== 'borda') ctx.fillRect(x, y, lw, h);
}

interface Camada {
  tela: HTMLCanvasElement;
  ctx: Ctx;
  grade: string;
  casa: number;
  escala: number;
}

let camada: Camada | null = null;

function pintarCasa(c: Camada, grade: string, cx: number, cy: number): void {
  const k = c.casa * c.escala;
  // Divisas arredondadas para pixel inteiro: escala fracionária não abre fresta entre casas.
  const x = Math.round(cx * k);
  const y = Math.round(cy * k);
  const w = Math.round((cx + 1) * k) - x;
  const h = Math.round((cy + 1) * k) - y;
  const tipo = blocoEm(grade, cx, cy);
  if (tipo === 'borda') {
    borda(c.ctx, x, y, w, h, k, grade, cx, cy);
    return;
  }
  chao(c.ctx, x, y, w, h, k, cx, cy);
  sombra(c.ctx, x, y, w, h, k, grade, cx, cy);
  if (tipo) desenharBloco(c.ctx, tipo, x, y, w, h, k, cx * 57 + cy * 131);
}

/**
 * A camada pronta para copiar com `drawImage(tela, 0, 0, largura, altura)`.
 * `escala` é pixels do aparelho por pixel CSS.
 */
export function camadaDoCenario(grade: string, casa: number, escala: number): HTMLCanvasElement {
  if (!camada || camada.casa !== casa || camada.escala !== escala) {
    const tela = document.createElement('canvas');
    tela.width = Math.round(casa * LARGURA * escala);
    tela.height = Math.round(casa * ALTURA * escala);
    camada = { tela, ctx: tela.getContext('2d')!, grade: '', casa, escala };
  }
  if (camada.grade !== grade) {
    const mudou = casasMudadas(camada.grade, grade);
    // Cada casa que mudou repinta também a da direita, a de baixo e a da diagonal: é onde a sombra dela cai.
    const repintar = new Set<number>();
    for (const i of mudou) {
      const x = i % LARGURA;
      const y = Math.floor(i / LARGURA);
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1], [0, -1], [-1, 0]] as const) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < LARGURA && ny < ALTURA) repintar.add(ny * LARGURA + nx);
      }
    }
    for (const i of repintar) pintarCasa(camada, grade, i % LARGURA, Math.floor(i / LARGURA));
    camada.grade = grade;
  }
  return camada.tela;
}
