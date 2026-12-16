/**
 * As fichas dos itens.
 *
 * Cada item é reconhecido por três coisas ao mesmo tempo, porque a 24 px
 * nenhuma delas basta sozinha: a FORMA da ficha (círculo, quadrado, losango,
 * hexágono, escudo, estrela de pontas), a COR do miolo e o desenho dentro. As
 * cinco melhorias têm aro claro; a caveira não tem aro, é escura e pontuda —
 * dá para ver que é do mal antes de ver o que é.
 *
 * O mesmo desenho serve de ícone no placar (`agora = 0`: parado, sem brilho).
 */

import type { TipoItem } from '@omi-bomba/rules';
import { corpoDaBomba } from './bomba';
import { COR, COR_DO_ITEM } from './paleta';
import { arredondado, carimbo, type Ctx } from './pincel';

/** Polígono de cantos arredondados em volta de (cx, cy). `pontos` em unidades de `r`. */
function poligono(ctx: Ctx, cx: number, cy: number, r: number, pontos: readonly (readonly [number, number])[], raio: number): void {
  const n = pontos.length;
  const p = (k: number): [number, number] => {
    const q = pontos[((k % n) + n) % n]!;
    return [cx + q[0] * r, cy + q[1] * r];
  };
  const [ux, uy] = p(n - 1);
  const [ax, ay] = p(0);
  ctx.beginPath();
  ctx.moveTo((ux + ax) / 2, (uy + ay) / 2);
  for (let k = 0; k < n; k++) {
    const [x, y] = p(k);
    const [nx, ny] = p(k + 1);
    ctx.arcTo(x, y, (x + nx) / 2, (y + ny) / 2, raio * r);
  }
  ctx.closePath();
}

const LOSANGO = [[0, -1.12], [1.12, 0], [0, 1.12], [-1.12, 0]] as const;
const HEXAGONO = [[-0.56, -0.95], [0.56, -0.95], [1.1, 0], [0.56, 0.95], [-0.56, 0.95], [-1.1, 0]] as const;
const ESCUDO = [[-0.95, -0.92], [0.95, -0.92], [0.95, 0.2], [0, 1.12], [-0.95, 0.2]] as const;

/** O contorno da ficha de cada item, com "raio" `r`. */
function forma(ctx: Ctx, tipo: TipoItem, cx: number, cy: number, r: number): void {
  switch (tipo) {
    case 'FOGO':
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.closePath();
      break;
    case 'BOMBA':
      arredondado(ctx, cx - r * 0.93, cy - r * 0.93, r * 1.86, r * 1.86, r * 0.42);
      break;
    case 'VELOCIDADE':
      poligono(ctx, cx, cy, r, LOSANGO, 0.3);
      break;
    case 'CHUTE':
      poligono(ctx, cx, cy, r, HEXAGONO, 0.22);
      break;
    case 'LUVA':
      poligono(ctx, cx, cy, r, ESCUDO, 0.3);
      break;
    case 'CAVEIRA': {
      // Estrela de oito pontas secas: a única ficha sem canto redondo.
      ctx.beginPath();
      for (let k = 0; k < 16; k++) {
        const a = (k * Math.PI) / 8 - Math.PI / 2;
        const d = r * (k % 2 === 0 ? 1.16 : 0.86);
        if (k === 0) ctx.moveTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d);
        else ctx.lineTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d);
      }
      ctx.closePath();
      break;
    }
  }
}

/** Uma caveira com o centro em (cx, cy) e `s` de largura. Também vai em cima da cabeça de quem está amaldiçoado. */
export function desenharCaveira(ctx: Ctx, cx: number, cy: number, s: number, olhos: string = COR.maldicaoEscura): void {
  ctx.fillStyle = COR.osso;
  ctx.beginPath();
  ctx.arc(cx, cy - s * 0.1, s * 0.42, 0, Math.PI * 2);
  ctx.fill();
  arredondado(ctx, cx - s * 0.25, cy + s * 0.1, s * 0.5, s * 0.34, s * 0.1);
  ctx.fill();
  ctx.fillStyle = olhos;
  ctx.beginPath();
  ctx.ellipse(cx - s * 0.17, cy - s * 0.08, s * 0.12, s * 0.14, 0.25, 0, Math.PI * 2);
  ctx.ellipse(cx + s * 0.17, cy - s * 0.08, s * 0.12, s * 0.14, -0.25, 0, Math.PI * 2);
  ctx.fill();
  // Os dentes: dois riscos na mandíbula. Somem sozinhos quando não cabem.
  if (s >= 9) {
    ctx.fillStyle = COR.maldicaoEscura;
    const l = Math.max(1, s * 0.06);
    ctx.fillRect(cx - s * 0.1 - l / 2, cy + s * 0.24, l, s * 0.2);
    ctx.fillRect(cx + s * 0.1 - l / 2, cy + s * 0.24, l, s * 0.2);
  }
}

function miolo(ctx: Ctx, tipo: TipoItem, cx: number, cy: number, g: number): void {
  const claro = '#fffdf2';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  switch (tipo) {
    case 'FOGO': {
      // Labareda: gota amarela com miolo branco.
      const gota = (k: number, dy: number): void => {
        ctx.beginPath();
        ctx.moveTo(cx + g * 0.08 * k, cy - g * 0.92 * k + dy);
        ctx.bezierCurveTo(cx + g * 0.75 * k, cy - g * 0.15 * k + dy, cx + g * 0.72 * k, cy + g * 0.78 * k + dy, cx, cy + g * 0.8 * k + dy);
        ctx.bezierCurveTo(cx - g * 0.72 * k, cy + g * 0.78 * k + dy, cx - g * 0.7 * k, cy + g * 0.05 * k + dy, cx - g * 0.3 * k, cy - g * 0.25 * k + dy);
        ctx.bezierCurveTo(cx - g * 0.12 * k, cy - g * 0.02 * k + dy, cx - g * 0.05 * k, cy - g * 0.5 * k + dy, cx + g * 0.08 * k, cy - g * 0.92 * k + dy);
        ctx.fill();
      };
      ctx.fillStyle = '#7a1408';
      gota(1.16, 0);
      ctx.fillStyle = '#ffe36a';
      gota(1, 0);
      ctx.fillStyle = claro;
      gota(0.5, g * 0.32);
      break;
    }
    case 'BOMBA': {
      corpoDaBomba(ctx, cx - g * 0.06, cy + g * 0.16, g * 0.66);
      ctx.fillStyle = COR.fogoBorda;
      ctx.beginPath();
      ctx.arc(cx + g * 0.52, cy - g * 0.66, g * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = claro;
      ctx.beginPath();
      ctx.arc(cx + g * 0.52, cy - g * 0.66, g * 0.11, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'VELOCIDADE': {
      // Duas setas para a frente.
      for (const [cor, lw] of [['#0c3f8a', 0.42], [claro, 0.24]] as const) {
        ctx.strokeStyle = cor;
        ctx.lineWidth = g * lw;
        for (const dx of [-0.36, 0.22]) {
          ctx.beginPath();
          ctx.moveTo(cx + (dx - 0.16) * g, cy - g * 0.42);
          ctx.lineTo(cx + (dx + 0.26) * g, cy);
          ctx.lineTo(cx + (dx - 0.16) * g, cy + g * 0.42);
          ctx.stroke();
        }
      }
      break;
    }
    case 'CHUTE': {
      // Uma bota de lado: cano, pé e a sola escura.
      const bota = (folga: number): void => {
        arredondado(ctx, cx - g * 0.52 - folga, cy - g * 0.72 - folga, g * 0.56 + 2 * folga, g * 1.1 + 2 * folga, g * 0.16 + folga);
        ctx.fill();
        arredondado(ctx, cx - g * 0.52 - folga, cy - g * 0.02 - folga, g * 1.2 + 2 * folga, g * 0.62 + 2 * folga, g * 0.26 + folga);
        ctx.fill();
      };
      ctx.fillStyle = '#0b4a30';
      bota(g * 0.12);
      ctx.fillStyle = claro;
      bota(0);
      ctx.fillStyle = '#0b4a30';
      ctx.fillRect(cx - g * 0.5, cy + g * 0.42, g * 1.16, g * 0.13);
      break;
    }
    case 'LUVA': {
      // Uma luva de forno: mão redonda, polegar de lado e o punho.
      const luva = (folga: number): void => {
        arredondado(ctx, cx - g * 0.34 - folga, cy - g * 0.74 - folga, g * 0.88 + 2 * folga, g * 1.14 + 2 * folga, g * 0.4 + folga);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(cx - g * 0.48, cy - g * 0.02, g * 0.24 + folga, g * 0.36 + folga, -0.5, 0, Math.PI * 2);
        ctx.fill();
        arredondado(ctx, cx - g * 0.36 - folga, cy + g * 0.36 - folga, g * 0.92 + 2 * folga, g * 0.4 + 2 * folga, g * 0.1 + folga);
        ctx.fill();
      };
      ctx.fillStyle = '#7a1c52';
      luva(g * 0.12);
      ctx.fillStyle = claro;
      luva(0);
      ctx.fillStyle = '#7a1c52';
      ctx.fillRect(cx - g * 0.36, cy + g * 0.34, g * 0.92, g * 0.11);
      break;
    }
    case 'CAVEIRA':
      desenharCaveira(ctx, cx, cy + g * 0.04, g * 1.5);
      break;
  }
}

/** A ficha parada com o centro em (cx, cy), para uma casa de lado `t`. */
export function ficha(ctx: Ctx, tipo: TipoItem, cx: number, cy: number, t: number): void {
  const cor = COR_DO_ITEM[tipo];
  const r = t * 0.38;
  const lw = Math.max(1, t * 0.055);
  ctx.fillStyle = COR.contorno;
  forma(ctx, tipo, cx, cy, r);
  ctx.fill();
  let dentro = r - lw;
  if (tipo !== 'CAVEIRA') {
    ctx.fillStyle = '#fff6e0';
    forma(ctx, tipo, cx, cy, dentro);
    ctx.fill();
    dentro -= Math.max(1, t * 0.045);
  }
  const g = ctx.createLinearGradient(0, cy - dentro, 0, cy + dentro);
  g.addColorStop(0, cor.luz);
  g.addColorStop(0.45, cor.face);
  g.addColorStop(1, cor.sombra);
  ctx.fillStyle = g;
  forma(ctx, tipo, cx, cy, dentro);
  ctx.fill();
  miolo(ctx, tipo, cx, cy, dentro * (tipo === 'CAVEIRA' ? 0.78 : 0.74));
}

/** Um brilho de quatro pontas. */
export function cintilar(ctx: Ctx, cx: number, cy: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.quadraticCurveTo(cx, cy, cx + r, cy);
  ctx.quadraticCurveTo(cx, cy, cx, cy + r);
  ctx.quadraticCurveTo(cx, cy, cx - r, cy);
  ctx.quadraticCurveTo(cx, cy, cx, cy - r);
  ctx.fill();
}

/**
 * O item numa casa de lado `t` com o canto em (px, py). Com `agora = 0` é o
 * ícone parado (placar, regras); com tempo, flutua e cintila. Fora da ficha
 * o fundo fica transparente.
 */
export function desenharItem(ctx: Ctx, px: number, py: number, t: number, tipo: TipoItem, agora: number): void {
  const cx = px + t / 2;
  let cy = py + t / 2;
  if (agora === 0) {
    ficha(ctx, tipo, cx, cy, t);
    return;
  }
  const fase = px * 0.37 + py * 0.23;
  cy += Math.sin(agora / 280 + fase) * t * 0.04 - t * 0.04;
  if (tipo === 'CAVEIRA') {
    // A caveira não brilha: respira uma aura roxa.
    const p = 0.5 + 0.5 * Math.sin(agora / 240 + fase);
    ctx.fillStyle = COR.maldicao;
    ctx.globalAlpha = 0.16 + 0.2 * p;
    ctx.beginPath();
    ctx.arc(cx, cy, t * (0.46 + 0.05 * p), 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ficha(ctx, tipo, cx, cy, t);
  if (tipo !== 'CAVEIRA') {
    // Uma cintilada no canto a cada ~2 s, cada ficha na sua hora.
    const ciclo = ((agora + fase * 400) % 2100) / 2100;
    if (ciclo < 0.22) {
      const k = Math.sin((ciclo / 0.22) * Math.PI);
      ctx.fillStyle = COR.branco;
      ctx.globalAlpha = 0.95 * k;
      cintilar(ctx, cx + t * 0.25, cy - t * 0.27, t * 0.2 * k);
      ctx.globalAlpha = 1;
    }
  }
}

/**
 * O item na arena: o mesmo de `desenharItem`, mas a ficha vem de um carimbo
 * (o degradê e os caminhos são feitos uma vez por tamanho) e `escalaXY` deixa
 * o efeito de aparecer esticá-la.
 */
export function desenharItemNaArena(ctx: Ctx, px: number, py: number, t: number, tipo: TipoItem, agora: number, escala: number, tamanho = 1): void {
  const lado = Math.round(t * escala);
  const c = carimbo(`item:${tipo}:${lado}`, lado, lado, (k) => {
    k.scale(lado / t, lado / t);
    ficha(k, tipo, t / 2, t / 2, t);
  });
  const cx = px + t / 2;
  const fase = px * 0.37 + py * 0.23;
  const cy = py + t / 2 + Math.sin(agora / 280 + fase) * t * 0.04 - t * 0.04;
  // A sombra fica no chão enquanto a ficha flutua: é ela que dá a altura.
  ctx.fillStyle = '#060918';
  ctx.globalAlpha = 0.32;
  ctx.beginPath();
  ctx.ellipse(cx, py + t * 0.86, t * 0.27 * tamanho, t * 0.08 * tamanho, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  if (tipo === 'CAVEIRA') {
    const p = 0.5 + 0.5 * Math.sin(agora / 240 + fase);
    ctx.fillStyle = COR.maldicao;
    ctx.globalAlpha = 0.16 + 0.2 * p;
    ctx.beginPath();
    ctx.arc(cx, cy, t * (0.46 + 0.05 * p) * tamanho, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  const s = t * tamanho;
  ctx.drawImage(c, cx - s / 2, cy - s / 2, s, s);
  if (tipo !== 'CAVEIRA' && tamanho === 1) {
    const ciclo = ((agora + fase * 400) % 2100) / 2100;
    if (ciclo < 0.22) {
      const k = Math.sin((ciclo / 0.22) * Math.PI);
      ctx.fillStyle = COR.branco;
      ctx.globalAlpha = 0.95 * k;
      cintilar(ctx, cx + t * 0.25, cy - t * 0.27, t * 0.2 * k);
      ctx.globalAlpha = 1;
    }
  }
}
