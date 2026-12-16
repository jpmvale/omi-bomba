/**
 * Ferramentas de desenho que mais de um arquivo da arena usa: curvas de
 * animação, um acaso que não muda entre quadros e o cache de carimbos.
 */

export type Ctx = CanvasRenderingContext2D;

export const limitar = (v: number, min = 0, max = 1): number => (v < min ? min : v > max ? max : v);
export const mistura = (a: number, b: number, f: number): number => a + (b - a) * f;

/** Sai rápido e freia: o movimento de quase tudo que "estoura". */
export const sair = (f: number): number => 1 - (1 - f) * (1 - f) * (1 - f);
/** Passa do ponto e volta: o "pop" de bomba e de item. */
export function pop(f: number): number {
  const c = 2.2;
  const g = f - 1;
  return 1 + (c + 1) * g * g * g + c * g * g;
}

/**
 * Acaso estável: o mesmo (a, b) devolve sempre o mesmo número em [0, 1).
 * Variação de cenário e partícula usam isto em vez de `Math.random` — a caixa
 * da casa (3, 5) tem sempre a mesma cara, e o desenho de um instante é
 * reproduzível (é o que deixa fotografar uma animação quadro a quadro).
 */
export function acaso(a: number, b = 0): number {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export function arredondado(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const k = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.arcTo(x + w, y, x + w, y + h, k);
  ctx.arcTo(x + w, y + h, x, y + h, k);
  ctx.arcTo(x, y + h, x, y, k);
  ctx.arcTo(x, y, x + w, y, k);
  ctx.closePath();
}

/**
 * Quantos pixels do aparelho cabem num pixel CSS, lido da transformação que a
 * tela do jogo já aplicou ao contexto. É o que deixa as camadas fora da tela
 * nascerem na resolução certa sem a tela precisar contar.
 */
export function escalaDe(ctx: Ctx): number {
  const m = ctx.getTransform();
  return Math.max(1, Math.min(4, Math.hypot(m.a, m.b)));
}

/**
 * Carimbos: desenho caro (gradiente, várias camadas) feito uma vez num canvas
 * fora da tela e depois só copiado. A chave leva o tamanho; trocar de tamanho
 * de casa enche o mapa de carimbo velho, então ele esvazia ao passar do teto.
 */
const carimbos = new Map<string, HTMLCanvasElement>();
const TETO_DE_CARIMBOS = 96;

export function carimbo(chave: string, largura: number, altura: number, desenhar: (ctx: Ctx) => void): HTMLCanvasElement {
  const ja = carimbos.get(chave);
  if (ja) return ja;
  if (carimbos.size >= TETO_DE_CARIMBOS) carimbos.clear();
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(largura));
  c.height = Math.max(1, Math.ceil(altura));
  const ctx = c.getContext('2d');
  if (ctx) desenhar(ctx);
  carimbos.set(chave, c);
  return c;
}

/**
 * Quem pediu menos movimento ao sistema: sem tremor, quase sem partícula.
 * A consulta é feita uma vez e acompanhada: quem liga ou desliga a opção no
 * meio da partida não precisa recarregar (a tela já acompanha, com `useCalmo`).
 */
let calmo: boolean | null = null;
let consulta: MediaQueryList | null = null;
export function movimentoReduzido(): boolean {
  if (calmo === null) {
    if (typeof matchMedia !== 'function') return false;
    if (!consulta) {
      consulta = matchMedia('(prefers-reduced-motion: reduce)');
      consulta.addEventListener?.('change', (e) => { calmo = e.matches; });
    }
    calmo = consulta.matches;
  }
  return calmo;
}
/** Só para teste e para a página de fotos. */
export function definirMovimentoReduzido(v: boolean | null): void {
  calmo = v;
}
