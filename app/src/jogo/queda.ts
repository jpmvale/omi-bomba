/**
 * A arena fechando: o aviso das próximas casas e o bloco que cai do céu.
 *
 * A espiral é geometria fixa (`ESPIRAL` do motor) e o passo em que cada bloco
 * cai sai de `fechaNoPasso` — então tudo aqui é calculado do relógio do quadro,
 * sem nada a mais vindo do servidor. O aviso responde "onde cai e quando": as
 * casas da fila ganham cantoneiras vermelhas que esquentam conforme a vez
 * chega, e a da vez ganha a sombra do bloco crescendo no chão.
 */

import { ESPIRAL, FECHAMENTO_INTERVALO_PASSOS, LARGURA } from '@omi-bomba/rules';
import { desenharBloco } from './cenario';
import { COR } from './paleta';
import { arredondado, carimbo, limitar, type Ctx } from './pincel';

/** Quantos passos o bloco leva caindo do céu até a casa. */
export const QUEDA_PASSOS = 12;
/** De que altura ele vem, em casas. */
const ALTURA_DA_QUEDA = 6;
/** Quantas casas da fila ficam marcadas. */
export const AVISADAS = 5;
/** O aviso começa este tanto de passos antes do primeiro bloco. */
export const AVISO_ANTES = 60;

/** O passo em que cai o bloco de número `k` da espiral. */
export const passoDaQueda = (fechaNoPasso: number, k: number): number => fechaNoPasso + k * FECHAMENTO_INTERVALO_PASSOS;

/** O primeiro bloco da espiral que ainda não caiu no passo (contínuo) `passoAgora`. */
export function proximoBloco(fechaNoPasso: number, passoAgora: number): number {
  if (passoAgora < fechaNoPasso) return 0;
  return Math.min(ESPIRAL.length, Math.floor((passoAgora - fechaNoPasso) / FECHAMENTO_INTERVALO_PASSOS) + 1);
}

/**
 * A altura do bloco (em casas) quando faltam `falta` passos para ele chegar:
 * queda de verdade, que acelera — sai devagar lá de cima e chega batendo.
 * `null` fora da janela da queda. Pura.
 */
export function alturaDoBloco(falta: number): number | null {
  if (falta <= 0 || falta > QUEDA_PASSOS) return null;
  const tau = 1 - falta / QUEDA_PASSOS;
  return ALTURA_DA_QUEDA * (1 - tau * tau);
}

/** Quanto a casa `k` da fila está perto da vez, de 0 (acabou de entrar na fila) a 1 (cai agora). Pura. */
export function calorDoAviso(fechaNoPasso: number, k: number, passoAgora: number): number {
  return limitar(1 - (passoDaQueda(fechaNoPasso, k) - passoAgora) / (AVISADAS * FECHAMENTO_INTERVALO_PASSOS));
}

/** As cantoneiras e o tom de perigo nas próximas casas. Vai por cima do cenário e por baixo de todo o resto. */
export function desenharAviso(ctx: Ctx, casa: number, fechaNoPasso: number, passoAgora: number, agora: number, calmo: boolean): void {
  if (passoAgora < fechaNoPasso - AVISO_ANTES) return;
  const primeiro = proximoBloco(fechaNoPasso, passoAgora);
  const m = Math.max(1, Math.round(casa * 0.07));
  const lw = Math.max(1.5, casa * 0.085);
  const braco = casa * 0.24;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let k = Math.min(ESPIRAL.length, primeiro + AVISADAS) - 1; k >= primeiro; k--) {
    const i = ESPIRAL[k]!;
    const x = (i % LARGURA) * casa;
    const y = Math.floor(i / LARGURA) * casa;
    const calor = Math.max(0.12, calorDoAviso(fechaNoPasso, k, passoAgora));
    // A da vez pulsa; as outras só esquentam. Para quem pediu menos movimento, nenhuma pulsa.
    const pulso = k === primeiro && !calmo ? 0.5 + 0.5 * Math.sin(agora / 70) : 1;
    ctx.fillStyle = COR.perigo;
    ctx.globalAlpha = 0.1 + 0.3 * calor * (0.6 + 0.4 * pulso);
    arredondado(ctx, x + m, y + m, casa - 2 * m, casa - 2 * m, casa * 0.14);
    ctx.fill();
    // Cantoneiras: quatro "L" que fecham sobre a casa conforme a vez chega.
    const folga = m + casa * 0.1 * (1 - calor);
    ctx.strokeStyle = calor > 0.7 ? COR.perigoClaro : COR.perigo;
    ctx.globalAlpha = 0.45 + 0.55 * calor;
    ctx.lineWidth = lw;
    ctx.beginPath();
    for (const [sx, sy] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) {
      const px = x + (sx === 0 ? folga : casa - folga);
      const py = y + (sy === 0 ? folga : casa - folga);
      const dx = sx === 0 ? braco : -braco;
      const dy = sy === 0 ? braco : -braco;
      ctx.moveTo(px + dx, py);
      ctx.lineTo(px, py);
      ctx.lineTo(px, py + dy);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** Os blocos no ar e a sombra de cada um na casa onde vai cair. Vai por cima de tudo que anda na arena. */
export function desenharQueda(ctx: Ctx, casa: number, fechaNoPasso: number, passoAgora: number, escala: number): void {
  if (passoAgora < fechaNoPasso - QUEDA_PASSOS) return;
  const primeiro = proximoBloco(fechaNoPasso, passoAgora);
  const lado = Math.max(4, Math.round(casa * escala));
  for (let k = primeiro; k < Math.min(ESPIRAL.length, primeiro + 3); k++) {
    const h = alturaDoBloco(passoDaQueda(fechaNoPasso, k) - passoAgora);
    if (h === null) continue;
    const i = ESPIRAL[k]!;
    const x = (i % LARGURA) * casa;
    const y = Math.floor(i / LARGURA) * casa;
    const perto = 1 - h / ALTURA_DA_QUEDA;
    // A sombra cresce e escurece na casa enquanto o bloco desce: é o "aqui, agora".
    ctx.fillStyle = '#060918';
    ctx.globalAlpha = 0.18 + 0.4 * perto;
    arredondado(ctx, x + casa * 0.5 * (1 - (0.45 + 0.5 * perto)), y + casa * (0.56 - 0.5 * (0.4 + 0.5 * perto)), casa * (0.45 + 0.5 * perto), casa * (0.4 + 0.5 * perto), casa * 0.2);
    ctx.fill();
    const bloco = carimbo(`bloco-fechado:${lado}`, lado, lado, (c) => desenharBloco(c, 'fechado', 0, 0, lado, lado, lado));
    // Surge do nada lá em cima: os primeiros instantes entram em fusão.
    ctx.globalAlpha = limitar((1 - h / ALTURA_DA_QUEDA) * 6);
    ctx.drawImage(bloco, x, y - h * casa, casa, casa);
  }
  ctx.globalAlpha = 1;
}
