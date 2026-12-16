/**
 * A bomba: uma bola gordinha com gargalo, pavio e fagulha.
 *
 * O pavio é o relógio: encurta conforme o tempo passa, o corpo pulsa cada vez
 * mais rápido e, no último quarto, incha e pisca em vermelho. Tudo sai de
 * `falta` (passos até explodir) — então a bomba na mão ou no ar, que tem o
 * pavio parado, fica imóvel e com a ponta fria, sem regra nenhuma aqui.
 */

import { PAVIO_PASSOS } from '@omi-bomba/rules';
import { COR } from './paleta';
import { acaso, carimbo, limitar, pop, type Ctx } from './pincel';

/** Os passos finais em que a bomba avisa que vai explodir. */
const AVISO_PASSOS = 16;
/** O "pop" de quando ela é colocada, em ms. */
const POP_MS = 220;
/** O amassado de quando ela pousa de um arremesso, em ms. */
const POUSO_MS = 200;
/** Raio do corpo, em casas. */
export const RAIO_DA_BOMBA = 0.3;

/** De 0 (tranquila) a 1 (vai explodir agora). */
export const urgencia = (falta: number): number => limitar(1 - falta / AVISO_PASSOS);

/**
 * A fase do pulso, em voltas. É a integral da frequência (que sobe de ~1,6 para
 * ~7 pulsos por segundo), e não `tempo × frequência`: assim o pulso acelera
 * sem dar tranco, e com o pavio parado a fase para junto.
 */
export function faseDoPulso(falta: number): number {
  const e = limitar(PAVIO_PASSOS - falta, 0, PAVIO_PASSOS);
  return 0.08 * e + (0.27 * e * e * e) / (3 * PAVIO_PASSOS * PAVIO_PASSOS);
}

export interface Forma {
  /** Escala horizontal e vertical do corpo (amassa e estica), já com o inchaço. */
  sx: number;
  sy: number;
  /** De 0 a 1: quanto do vermelho de alerta aparece. */
  quente: number;
  /** De 0 a 1: quanto resta do pavio. */
  pavio: number;
}

/** A forma da bomba num instante. Pura: é o que os testes conferem. */
export function formaDaBomba(falta: number, nasceuHa = Infinity, pousouHa = Infinity): Forma {
  const u = urgencia(falta);
  const s = Math.sin(faseDoPulso(falta) * Math.PI * 2);
  const amp = 0.045 + 0.075 * u;
  let sx = 1 + amp * s;
  let sy = 1 - amp * s;
  const incha = 1 + 0.17 * u * u;
  sx *= incha;
  sy *= incha;
  if (nasceuHa < POP_MS) {
    const k = Math.max(0.2, pop(limitar(nasceuHa / POP_MS)));
    sx *= k;
    sy *= k;
  }
  if (pousouHa < POUSO_MS) {
    const k = Math.sin((pousouHa / POUSO_MS) * Math.PI) * 0.22;
    sx *= 1 + k;
    sy *= 1 - k;
  }
  return { sx, sy, quente: u * (0.35 + 0.65 * Math.max(0, s)), pavio: limitar(falta / PAVIO_PASSOS, 0.12, 1) };
}

/** O corpo, sem pavio: bola com contorno, luz e gargalo. Também é o miolo da ficha do item de bomba. */
export function corpoDaBomba(ctx: Ctx, cx: number, cy: number, r: number, quente = false): void {
  const lw = Math.max(1, r * 0.16);
  // Gargalo, atrás da bola: é de onde o pavio sai.
  ctx.save();
  ctx.translate(cx + r * 0.42, cy - r * 0.8);
  ctx.rotate(0.5);
  ctx.fillStyle = COR.contorno;
  ctx.fillRect(-r * 0.36 - lw * 0.6, -r * 0.3 - lw * 0.6, r * 0.72 + lw * 1.2, r * 0.6 + lw * 0.6);
  ctx.fillStyle = quente ? '#ffb199' : COR.bombaAnel;
  ctx.fillRect(-r * 0.36, -r * 0.3, r * 0.72, r * 0.5);
  ctx.restore();

  ctx.fillStyle = COR.contorno;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.05, cx, cy, r);
  if (quente) {
    g.addColorStop(0, '#ffb08a');
    g.addColorStop(0.5, COR.bombaQuente);
    g.addColorStop(1, '#a3121f');
  } else {
    g.addColorStop(0, COR.bombaLuz);
    g.addColorStop(0.55, '#2a3154');
    g.addColorStop(1, COR.bomba);
  }
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r - lw, 0, Math.PI * 2);
  ctx.fill();
  // O brilho: uma gota clara e um pontinho. É o que diz "bola" a 24 px.
  ctx.fillStyle = COR.bombaBrilho;
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.ellipse(cx - r * 0.36, cy - r * 0.38, r * 0.2, r * 0.13, -0.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

export interface OpcoesDaBomba {
  /** Pavio parado (na mão ou no ar): ponta fria, sem fagulha. */
  congelada?: boolean;
  /** Há quantos ms foi colocada (para o pop). */
  nasceuHa?: number;
  /** Há quantos ms pousou de um arremesso (para o amassado). */
  pousouHa?: number;
  /** Giro, em radianos: a bomba no ar roda. */
  giro?: number;
  /** Raio do corpo, em casas. */
  raio?: number;
  /** Semente da fagulha: bombas diferentes não faíscam em uníssono. */
  semente?: number;
}

/** A bomba com o centro do corpo em (cx, cy), numa casa de lado `t`. Não desenha a sombra. */
export function desenharBomba(ctx: Ctx, cx: number, cy: number, t: number, falta: number, agora: number, o: OpcoesDaBomba = {}, escala = 1): void {
  const r = t * (o.raio ?? RAIO_DA_BOMBA);
  const f = formaDaBomba(falta, o.nasceuHa, o.pousouHa);
  // O carimbo tem folga em volta do corpo para caber o gargalo.
  const lado = r * 2.8;
  const px = Math.max(8, Math.round(lado * escala));
  const normal = carimbo(`bomba:${px}`, px, px, (c) => {
    c.scale(px / lado, px / lado);
    corpoDaBomba(c, lado / 2, lado / 2, r);
  });
  ctx.save();
  // Amassa e estica com o pé no chão: a base fica onde está.
  ctx.translate(cx, cy + r);
  ctx.scale(f.sx, f.sy);
  ctx.translate(0, -r);
  if (o.giro) ctx.rotate(o.giro);
  ctx.drawImage(normal, -lado / 2, -lado / 2, lado, lado);
  if (f.quente > 0.02) {
    const quente = carimbo(`bombaq:${px}`, px, px, (c) => {
      c.scale(px / lado, px / lado);
      corpoDaBomba(c, lado / 2, lado / 2, r, true);
    });
    ctx.globalAlpha = f.quente;
    ctx.drawImage(quente, -lado / 2, -lado / 2, lado, lado);
    ctx.globalAlpha = 1;
  }

  // O pavio sai do gargalo e faz uma curva; a fagulha anda por ele até o corpo.
  const bx = r * 0.52;
  const by = -r * 0.98;
  const comp = r * (0.25 + 0.75 * f.pavio);
  const tx = bx + comp * 0.55;
  const ty = by - comp * 0.9;
  ctx.lineCap = 'round';
  ctx.strokeStyle = COR.contorno;
  ctx.lineWidth = Math.max(2, t * 0.11);
  ctx.beginPath();
  ctx.moveTo(bx, by);
  ctx.quadraticCurveTo(bx + comp * 0.75, by - comp * 0.3, tx, ty);
  ctx.stroke();
  ctx.strokeStyle = o.congelada ? '#9fb4d8' : COR.pavio;
  ctx.lineWidth = Math.max(1, t * 0.055);
  ctx.stroke();

  if (o.congelada) {
    // Ponta fria: um pontinho azul parado. Lê-se como "pausado" ao lado das que faíscam.
    ctx.fillStyle = COR.contorno;
    ctx.beginPath();
    ctx.arc(tx, ty, t * 0.085, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COR.pavioFrio;
    ctx.beginPath();
    ctx.arc(tx, ty, t * 0.06, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const quadro = Math.floor(agora / 55);
    const sem = o.semente ?? 0;
    const pisca = acaso(quadro, sem);
    const fr = t * (0.085 + 0.05 * pisca) * (1 + 0.5 * urgencia(falta));
    // Estrela de quatro pontas que troca de ângulo: fagulha, e não bolinha.
    ctx.fillStyle = COR.fogoMeio;
    estrela(ctx, tx, ty, fr * 1.5, fr * 0.55, quadro % 2 === 0 ? 0 : Math.PI / 4);
    ctx.fillStyle = COR.fogoNucleo;
    ctx.beginPath();
    ctx.arc(tx, ty, fr * 0.62, 0, Math.PI * 2);
    ctx.fill();
    // Três faíscas que pulam da ponta, sorteadas pelo tempo: sem estado, sem alocação.
    ctx.fillStyle = COR.fogoClaro;
    for (let k = 0; k < 3; k++) {
      const ciclo = 190 + k * 45;
      const n = Math.floor(agora / ciclo);
      const p = (agora % ciclo) / ciclo;
      const ang = -Math.PI / 2 + (acaso(n + sem, k * 7 + 1) - 0.5) * 2.6;
      const d = t * (0.08 + 0.2 * p);
      const tam = Math.max(1, t * 0.05 * (1 - p));
      ctx.fillRect(tx + Math.cos(ang) * d - tam / 2, ty + Math.sin(ang) * d + p * p * t * 0.1 - tam / 2, tam, tam);
    }
  }
  ctx.restore();
}

function estrela(ctx: Ctx, cx: number, cy: number, fora: number, dentro: number, ang: number): void {
  ctx.beginPath();
  for (let k = 0; k < 8; k++) {
    const r = k % 2 === 0 ? fora : dentro;
    const a = ang + (k * Math.PI) / 4;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (k === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

/** A sombra da bomba no chão em (cx, chaoY); encolhe e clareia com a altura (em casas). */
export function sombraDaBomba(ctx: Ctx, cx: number, chaoY: number, t: number, altura = 0, largura = 1): void {
  const k = 1 / (1 + altura * 0.9);
  ctx.fillStyle = '#060918';
  ctx.globalAlpha = 0.38 * k;
  ctx.beginPath();
  ctx.ellipse(cx, chaoY, t * 0.3 * k * largura, t * 0.11 * k, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

/** Riscos de velocidade atrás da bomba chutada. (dx, dy) é para onde ela vai. */
export function rastroDaBomba(ctx: Ctx, cx: number, cy: number, t: number, dx: number, dy: number, agora: number): void {
  ctx.strokeStyle = COR.poeira;
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1, t * 0.06);
  for (let k = -1; k <= 1; k++) {
    const desloca = ((agora / 90 + k * 0.37) % 1 + 1) % 1;
    const lado = k * t * 0.2;
    const ini = t * (0.36 + 0.1 * Math.abs(k) + desloca * 0.12);
    const comp = t * (0.34 - 0.1 * Math.abs(k));
    ctx.globalAlpha = 0.6 - 0.15 * Math.abs(k);
    ctx.beginPath();
    ctx.moveTo(cx - dx * ini - dy * lado, cy - dy * ini - dx * lado);
    ctx.lineTo(cx - dx * (ini + comp) - dy * lado, cy - dy * (ini + comp) - dx * lado);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
