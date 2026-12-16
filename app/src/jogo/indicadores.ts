/**
 * O que a arena desenha EM VOLTA do boneco para dizer algo sobre ele: quem é
 * você, quem está protegido, quem está com a caveira. O corpo é assunto de
 * `personagens.ts`; aqui só entra o que fica no chão embaixo dele ou no ar
 * acima da cabeça.
 */

import { desenharCaveira } from './itens';
import { COR } from './paleta';
import { type Ctx } from './pincel';

/**
 * O anel sob o próprio boneco, no chão (os pés pisam em cy + 0,38·t).
 * `forte` de 0 a 1: na contagem ele pulsa e ganha a seta em cima.
 */
export function marcadorNoChao(ctx: Ctx, cx: number, cy: number, t: number, agora: number, forte: number): void {
  const py = cy + t * 0.38;
  const pulso = forte > 0 ? 0.5 + 0.5 * Math.sin(agora / 160) : 0;
  const rx = t * (0.43 + 0.05 * pulso * forte);
  const ry = rx * 0.42;
  ctx.strokeStyle = COR.contorno;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = Math.max(2, t * 0.12);
  ctx.beginPath();
  ctx.ellipse(cx, py, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = COR.voce;
  ctx.globalAlpha = 0.72 + 0.28 * forte;
  ctx.lineWidth = Math.max(1, t * 0.06);
  ctx.stroke();
  if (forte > 0) {
    // Um anel que se abre e some: chama o olho na contagem sem cobrir ninguém.
    const f = (agora % 900) / 900;
    ctx.globalAlpha = 0.6 * forte * (1 - f);
    ctx.lineWidth = Math.max(1, t * 0.05);
    ctx.beginPath();
    ctx.ellipse(cx, py, rx * (1 + 0.9 * f), ry * (1 + 0.9 * f), 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** A seta que aponta para o próprio boneco na contagem. `topo` é o y da ponta do enfeite da cabeça. */
export function setaDeVoce(ctx: Ctx, cx: number, topo: number, t: number, agora: number, forte: number): void {
  if (forte <= 0) return;
  const quique = Math.abs(Math.sin(agora / 230)) * t * 0.14;
  const a = t * 0.2;
  // Nunca sai da tela: na fileira de cima a seta encosta na borda.
  const y = Math.max(a * 1.35, topo - t * 0.1 - quique);
  ctx.globalAlpha = forte;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, y);
  ctx.lineTo(cx - a, y - a * 1.1);
  ctx.lineTo(cx + a, y - a * 1.1);
  ctx.closePath();
  ctx.strokeStyle = COR.contorno;
  ctx.lineWidth = Math.max(2, t * 0.11);
  ctx.stroke();
  ctx.fillStyle = COR.fogoClaro;
  ctx.fill();
  ctx.globalAlpha = 1;
}

/**
 * A bolha de quem acabou de voltar da borda. `resta` de 1 (acabou de voltar) a
 * 0 (a proteção acaba agora): no fim ela pisca, que é o aviso de que o fogo
 * volta a valer.
 */
export function bolha(ctx: Ctx, cx: number, cy: number, t: number, agora: number, resta: number, calmo: boolean): void {
  const fim = resta < 0.3;
  if (fim && Math.floor(agora / 90) % 2 === 0) return;
  const respira = calmo ? 0 : Math.sin(agora / 210) * 0.02;
  const r = t * (0.6 + respira);
  const y = cy - t * 0.15;
  ctx.fillStyle = COR.escudo;
  ctx.globalAlpha = 0.16;
  ctx.beginPath();
  ctx.arc(cx, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = COR.escudo;
  ctx.globalAlpha = 0.9;
  ctx.lineWidth = Math.max(1, t * 0.055);
  ctx.stroke();
  // O reflexo: um arco branco no alto, à esquerda. É o que faz dela vidro e não mancha.
  ctx.strokeStyle = COR.branco;
  ctx.globalAlpha = 0.85;
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1, t * 0.06);
  ctx.beginPath();
  ctx.arc(cx, y, r * 0.76, Math.PI * 1.12, Math.PI * 1.42);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/** A aura da maldição no chão, por baixo do boneco. */
export function auraDaMaldicao(ctx: Ctx, cx: number, cy: number, t: number, agora: number, calmo: boolean): void {
  const p = calmo ? 0.5 : 0.5 + 0.5 * Math.sin(agora / 200);
  ctx.fillStyle = COR.maldicao;
  ctx.globalAlpha = 0.22 + 0.2 * p;
  ctx.beginPath();
  ctx.ellipse(cx, cy + t * 0.36, t * (0.46 + 0.06 * p), t * (0.2 + 0.03 * p), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

/**
 * A caveira flutuando sobre a cabeça de quem está amaldiçoado. `topo` é o y da
 * ponta do enfeite da cabeça. Nos últimos instantes ela pisca: está passando.
 */
export function caveiraSobreACabeca(ctx: Ctx, cx: number, topo: number, t: number, agora: number, acabando: boolean, calmo: boolean): void {
  if (acabando && Math.floor(agora / 110) % 2 === 0) return;
  const r = t * 0.2;
  const boia = calmo ? 0 : Math.sin(agora / 260) * t * 0.035;
  const y = Math.max(r + 1, topo - r * 0.75 + boia);
  ctx.fillStyle = COR.contorno;
  ctx.beginPath();
  ctx.arc(cx, y, r + Math.max(1, t * 0.045), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COR.maldicaoEscura;
  ctx.beginPath();
  ctx.arc(cx, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = COR.maldicao;
  ctx.lineWidth = Math.max(1, t * 0.035);
  ctx.stroke();
  desenharCaveira(ctx, cx, y - r * 0.02, r * 1.5, COR.maldicaoEscura);
}
