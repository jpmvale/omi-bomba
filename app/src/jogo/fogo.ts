/**
 * O fogo da explosão.
 *
 * O servidor manda uma chama por casa (centro, braço horizontal ou vertical, e
 * se é ponta). Aqui elas viram UMA forma só: cada casa descobre para que lados
 * continua, os braços emendam nas divisas com a mesma largura dos dois lados,
 * a ponta termina redonda e o que bate em parede corta reto nela. São três
 * camadas (borda viva, meio, núcleo claro), cada uma um único `fill` com todas
 * as casas — é o que deixa trinta casas de fogo custarem quase o mesmo que uma.
 *
 * A vida vem de `ateOPasso`: acende com um estalo, sustenta, e só afina no
 * terço final. O fogo mata até o último passo, então ele não pode parecer
 * apagado antes da hora.
 */

import { ALTURA, FOGO_PASSOS, LARGURA } from '@omi-bomba/rules';
import { COR } from './paleta';
import { carimbo, limitar, mistura, type Ctx } from './pincel';

export interface ChamaVista {
  x: number;
  y: number;
  ateOPasso: number;
  forma: 'CENTRO' | 'H' | 'V';
  ponta: boolean;
}

/** O que acontece em cada lado da casa em chamas. */
export const NADA = 0;
/** O fogo continua na casa vizinha. */
export const LIGA = 1;
/** Fim do braço: ponta arredondada. */
export const TAMPA = 2;
/** Bateu em parede ou pilar: corta reto na divisa. */
export const PAREDE = 3;
export type Lado = typeof NADA | typeof LIGA | typeof TAMPA | typeof PAREDE;

/** Vizinhos na ordem cima, direita, baixo, esquerda. */
const VIZ = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;

const temEixo = (forma: ChamaVista['forma'], lado: number): boolean =>
  forma === 'CENTRO' || (forma === 'H') === (lado % 2 === 1);

/**
 * Para que lados a chama `c` se estende (cima, direita, baixo, esquerda).
 * `em(x, y)` devolve a chama de uma casa, se houver. Pura.
 */
export function ladosDaChama(c: ChamaVista, em: (x: number, y: number) => ChamaVista | undefined): [Lado, Lado, Lado, Lado] {
  const lados: [Lado, Lado, Lado, Lado] = [NADA, NADA, NADA, NADA];
  for (let k = 0; k < 4; k++) {
    if (!temEixo(c.forma, k)) continue;
    const v = em(c.x + VIZ[k]![0], c.y + VIZ[k]![1]);
    if (v && temEixo(v.forma, k)) lados[k] = LIGA;
    // O centro sem vizinha daquele lado é só a bola: fogo barrado na origem não deixa toco.
    else if (c.forma !== 'CENTRO') lados[k] = c.ponta ? TAMPA : PAREDE;
  }
  return lados;
}

/** A largura do fogo ao longo da vida, de 0 (acabou de acender) a 1 (vai apagar). Pura. */
export function envelope(idade: number): number {
  const i = limitar(idade);
  if (i < 0.1) return mistura(0.6, 1.14, i / 0.1);
  if (i < 0.24) return mistura(1.14, 1, (i - 0.1) / 0.14);
  if (i < 0.68) return 1;
  const f = (i - 0.68) / 0.32;
  return mistura(1, 0.34, f * f);
}

/** Idade da chama de 0 a 1. Chama reacesa por outra bomba volta a 0 (o `ateOPasso` dela cresce). */
export const idadeDaChama = (c: ChamaVista, passoAgora: number): number =>
  limitar((FOGO_PASSOS - (c.ateOPasso - passoAgora)) / FOGO_PASSOS);

// Grade de trabalho reaproveitada entre quadros: nada de `Map` novo a cada pintura.
const indice = new Int16Array(LARGURA * ALTURA);
const forca = new Float32Array(LARGURA * ALTURA);

/** Meia-largura de cada camada, em casas: braço e bola do centro. */
const CAMADAS = [
  { cor: COR.fogoBorda, braco: 0.4, bola: 0.47, tremor: 1 },
  { cor: COR.fogoMeio, braco: 0.31, bola: 0.39, tremor: 1.1 },
  { cor: COR.fogoClaro, braco: 0.21, bola: 0.29, tremor: 1.3 },
  { cor: COR.fogoNucleo, braco: 0.1, bola: 0.17, tremor: 1.6 },
] as const;

/**
 * Um trecho de braço entre s0 e s1 (px, ao longo do eixo), centrado em `linha`.
 * `e0`/`e1` são a força nas duas pontas; `t0`/`t1` dizem se a ponta é redonda.
 * O contorno ondula com o lugar e o tempo — a mesma função dos dois lados da
 * divisa, para os trechos de casas vizinhas emendarem sem degrau.
 */
function braco(
  ctx: Ctx, deitado: boolean, linha: number, s0: number, s1: number, e0: number, e1: number,
  meia: number, t0: boolean, t1: boolean, casa: number, agora: number, fase: number, tremor: number, seg: number,
): void {
  const fl = linha / casa;
  const larg = (s: number): number => {
    const u = s / casa;
    const f = (s - s0) / (s1 - s0);
    const onda = 1 + tremor * (0.1 * Math.sin(u * 6.3 + agora * 0.019 + fl * 2.1 + fase) + 0.055 * Math.sin(u * 11.7 - agora * 0.031 + fase * 2));
    return Math.min(casa * 0.49, meia * mistura(e0, e1, f) * onda);
  };
  const desvio = (s: number): number => casa * 0.03 * tremor * Math.sin((s / casa) * 4.1 - agora * 0.013 + fl * 3.3 + fase);
  const ponto = (s: number, fora: number, primeiro = false): void => {
    const x = deitado ? s : linha - fora;
    const y = deitado ? linha + fora : s;
    if (primeiro) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  };
  const passo = (s1 - s0) / seg;
  ponto(s0, desvio(s0) - larg(s0), true);
  for (let k = 1; k <= seg; k++) ponto(s0 + passo * k, desvio(s0 + passo * k) - larg(s0 + passo * k));
  if (t1) {
    const r = larg(s1);
    const d = desvio(s1);
    if (deitado) ctx.arc(s1, linha + d, r, -Math.PI / 2, Math.PI / 2);
    else ctx.arc(linha - d, s1, r, 0, Math.PI);
  }
  for (let k = seg; k >= 0; k--) ponto(s0 + passo * k, desvio(s0 + passo * k) + larg(s0 + passo * k));
  if (t0) {
    const r = larg(s0);
    const d = desvio(s0);
    if (deitado) ctx.arc(s0, linha + d, r, Math.PI / 2, Math.PI * 1.5);
    else ctx.arc(linha - d, s0, r, Math.PI, Math.PI * 2);
  }
  ctx.closePath();
}

/** A chama de índice `i` é a que vale na casa dela (dentro da grade, não vencida). */
const viva = (c: ChamaVista, i: number): boolean =>
  c.x >= 0 && c.y >= 0 && c.x < LARGURA && c.y < ALTURA && indice[c.y * LARGURA + c.x] === i;

const em = (chamas: readonly ChamaVista[]) => (x: number, y: number): ChamaVista | undefined => {
  if (x < 0 || y < 0 || x >= LARGURA || y >= ALTURA) return undefined;
  const i = indice[y * LARGURA + x]!;
  return i < 0 ? undefined : chamas[i];
};

/** Todo o fogo do quadro. `escala` é pixels do aparelho por pixel CSS (para o carimbo da luz). */
export function desenharFogo(ctx: Ctx, chamas: readonly ChamaVista[], casa: number, passoAgora: number, agora: number, calmo = false, escala = 1): void {
  if (chamas.length === 0) return;
  indice.fill(-1);
  for (let i = 0; i < chamas.length; i++) {
    const c = chamas[i]!;
    if (c.x < 0 || c.y < 0 || c.x >= LARGURA || c.y >= ALTURA) continue;
    // Chama vencida que ainda vem no quadro (no fim da rodada o motor para e ela fica na lista) não se desenha.
    if (c.ateOPasso <= passoAgora) continue;
    indice[c.y * LARGURA + c.x] = i;
    forca[c.y * LARGURA + c.x] = envelope(idadeDaChama(c, passoAgora));
  }
  const buscar = em(chamas);
  // Quem pediu menos movimento vê o fogo parado: mesma forma, sem ondular.
  const t = calmo ? 0 : agora;

  // A luz no chão em volta: halos somados. É o que faz o fogo iluminar a cena
  // em vez de ser um adesivo. O carimbo nasce no tamanho exato em pixels do
  // aparelho e cai em pixel inteiro: sem reamostrar, somar um halo é quase
  // cópia de memória (esticar um carimbo pequeno era metade do custo do quadro).
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < chamas.length; i++) {
    const c = chamas[i]!;
    if (!viva(c, i)) continue;
    // Nos braços, uma casa sim, outra não: os halos se sobrepõem tanto que a luz fica igual.
    if (c.forma !== 'CENTRO' && !c.ponta && (c.x + c.y) % 2 === 1) continue;
    const e = forca[c.y * LARGURA + c.x]!;
    const px = Math.max(8, Math.round(casa * (c.forma === 'CENTRO' ? 3.1 : 2.5) * escala));
    const luz = carimbo(`luz-do-fogo:${px}`, px, px, (k) => {
      const g = k.createRadialGradient(px / 2, px / 2, px * 0.03, px / 2, px / 2, px / 2);
      g.addColorStop(0, 'rgba(255, 170, 60, 0.55)');
      g.addColorStop(0.45, 'rgba(255, 110, 30, 0.2)');
      g.addColorStop(1, 'rgba(255, 80, 20, 0)');
      k.fillStyle = g;
      k.fillRect(0, 0, px, px);
    });
    const lado = px / escala;
    ctx.globalAlpha = Math.min(1, 0.6 * e);
    ctx.drawImage(luz, Math.round(((c.x + 0.5) * casa - lado / 2) * escala) / escala, Math.round(((c.y + 0.5) * casa - lado / 2) * escala) / escala, lado, lado);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';

  const seg = casa > 40 ? 6 : 4;
  for (let n = 0; n < CAMADAS.length; n++) {
    const cam = CAMADAS[n]!;
    ctx.fillStyle = cam.cor;
    ctx.beginPath();
    for (let q = 0; q < chamas.length; q++) {
      const c = chamas[q]!;
      if (!viva(c, q)) continue;
      const i = c.y * LARGURA + c.x;
      const e = forca[i]!;
      // O núcleo some antes da borda: o fogo morre de dentro para fora.
      const meu = n < 2 ? e : e * e;
      const lados = ladosDaChama(c, buscar);
      const cx = (c.x + 0.5) * casa;
      const cy = (c.y + 0.5) * casa;
      const naDivisa = (k: number): number => {
        if (lados[k] !== LIGA) return meu;
        const v = forca[(c.y + VIZ[k]![1]) * LARGURA + c.x + VIZ[k]![0]]!;
        return (meu + (n < 2 ? v : v * v)) / 2;
      };
      const meia = cam.braco * casa;
      const fase = n * 1.7;
      if (c.forma === 'CENTRO') {
        const r = cam.bola * casa * meu * (1 + 0.05 * cam.tremor * Math.sin(t * 0.021 + c.x * 1.3 + c.y * 2.1 + n));
        ctx.moveTo(cx + r, cy);
        ctx.arc(cx, cy, Math.min(r, casa * 0.5), 0, Math.PI * 2);
        ctx.closePath();
        if (lados[1] === LIGA) braco(ctx, true, cy, cx, cx + casa / 2, meu, naDivisa(1), meia, false, false, casa, t, fase, cam.tremor, seg / 2);
        if (lados[3] === LIGA) braco(ctx, true, cy, cx - casa / 2, cx, naDivisa(3), meu, meia, false, false, casa, t, fase, cam.tremor, seg / 2);
        if (lados[2] === LIGA) braco(ctx, false, cx, cy, cy + casa / 2, meu, naDivisa(2), meia, false, false, casa, t, fase, cam.tremor, seg / 2);
        if (lados[0] === LIGA) braco(ctx, false, cx, cy - casa / 2, cy, naDivisa(0), meu, meia, false, false, casa, t, fase, cam.tremor, seg / 2);
        continue;
      }
      const deitado = c.forma === 'H';
      const antes = deitado ? 3 : 0;
      const depois = deitado ? 1 : 2;
      const meio = deitado ? cx : cy;
      const s0 = lados[antes] === TAMPA ? meio - casa * 0.07 : meio - casa / 2;
      const s1 = lados[depois] === TAMPA ? meio + casa * 0.07 : meio + casa / 2;
      braco(
        ctx, deitado, deitado ? cy : cx, s0, s1, naDivisa(antes), naDivisa(depois), meia,
        lados[antes] === TAMPA, lados[depois] === TAMPA, casa, t, fase, cam.tremor, seg,
      );
    }
    ctx.fill();
  }
}
