/**
 * Dedo → direção, para o direcional de toque.
 *
 * Pura: recebe onde o dedo está em relação ao centro do direcional e devolve
 * a direção que vale. Fica fora do componente para o teste cobrar os casos
 * que os dedos acham (`app/test/direcional.test.ts`).
 *
 * Duas folgas impedem o boneco de tremer:
 *
 * - ZONA MORTA: perto do centro não é direção nenhuma. Ela é maior para
 *   começar a andar do que para continuar andando — o polegar que relaxa e
 *   escorrega um pouco para o centro não para o boneco no meio do corredor.
 * - HISTERESE entre eixos: na diagonal, quem já vai para a direita continua
 *   indo para a direita até o dedo passar com folga para o outro eixo. Sem
 *   ela, um dedo parado a 45° alternava direita/cima a cada pixel de tremor,
 *   e cada troca é uma mensagem para o servidor e uma curva na arena.
 *   Meia-volta (direita → esquerda) não tem folga: é um gesto inequívoco.
 */

import { ALTURA, anelEm, type Dir } from '@omi-bomba/rules';

/** Fração do raio do desenho: dentro dela, parado, o dedo não pede direção. */
export const ZONA_MORTA = 0.2;
/** Já andando, a zona morta encolhe para isto. */
export const ZONA_MORTA_ANDANDO = 0.11;
/** O outro eixo só ganha quando passa do atual por este fator (≈ 52° em vez de 45°). */
export const HISTERESE = 1.28;

const VETOR: Record<Dir, readonly [number, number]> = {
  CIMA: [0, -1],
  BAIXO: [0, 1],
  ESQUERDA: [-1, 0],
  DIREITA: [1, 0],
};

/**
 * `dx`, `dy`: o dedo em relação ao centro, em pixels (y cresce para baixo).
 * `raio`: o raio do desenho do direcional. `atual`: a direção que valia.
 */
export function direcaoDoToque(dx: number, dy: number, raio: number, atual: Dir | null): Dir | null {
  const distancia = Math.hypot(dx, dy);
  if (distancia < raio * (atual === null ? ZONA_MORTA : ZONA_MORTA_ANDANDO)) return null;
  const candidata: Dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'DIREITA' : 'ESQUERDA') : (dy > 0 ? 'BAIXO' : 'CIMA');
  if (atual === null || candidata === atual) return candidata;
  const [ax, ay] = VETOR[atual];
  // Quanto o dedo ainda aponta para onde já se ia, e quanto aponta para o lado.
  const aFavor = dx * ax + dy * ay;
  const deLado = Math.abs(dx * ay) + Math.abs(dy * ax);
  if (aFavor > 0 && deLado <= aFavor * HISTERESE) return atual;
  return candidata;
}

/**
 * Onde desenhar o manípulo: segue o dedo, mas não sai do prato nem cobre a
 * seta acesa (o curso para antes dela). Devolve o deslocamento em pixels a
 * partir do centro.
 */
export function manipuloEm(dx: number, dy: number, raio: number, curso = 0.3): [number, number] {
  const distancia = Math.hypot(dx, dy);
  const maximo = raio * curso;
  if (distancia <= maximo || distancia === 0) return [dx, dy];
  return [(dx / distancia) * maximo, (dy / distancia) * maximo];
}

const TODAS: readonly Dir[] = ['CIMA', 'BAIXO', 'ESQUERDA', 'DIREITA'];
const DEITADAS: readonly Dir[] = ['ESQUERDA', 'DIREITA'];

/**
 * As direções que movem o fantasma na casa `anel` da borda: nas fileiras de
 * cima e de baixo, só ← e →; nas laterais, ↑ e ↓ (e ← → valem como subir e
 * descer — é regra do motor). O direcional apaga as setas que não fazem nada.
 */
export function direcoesDoFantasma(anel: number): readonly Dir[] {
  const [, y] = anelEm(anel);
  return y === 0 || y === ALTURA - 1 ? DEITADAS : TODAS;
}
