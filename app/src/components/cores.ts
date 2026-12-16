import type { Personagem } from '@omi-bomba/protocol';
import { corDoPersonagem } from '../jogo/personagens';

/**
 * A cor do personagem fora da arena.
 *
 * A cor do corpo é a identidade do jogador, mas nem toda cor de corpo serve
 * para ESCREVER sobre a noite: o Carvão é cinza-escuro de propósito, e um
 * apelido nessa cor some no balão da conversa. `corDoNome` clareia a cor do
 * corpo, só o quanto precisa, até passar de 4,5:1 contra a superfície mais
 * clara onde um nome aparece. `app/test/contraste.test.ts` cobra os oito.
 */

/** `--superficie-2`: o fundo mais claro em que um apelido colorido é escrito. */
export const FUNDO_DO_NOME = '#1f2747';

type Rgb = [number, number, number];

const rgb = (hex: string): Rgb => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const hex = (c: Rgb): string => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

function luminancia(c: Rgb): number {
  const [r, g, b] = c.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Razão de contraste da WCAG entre duas cores `#rrggbb`. */
export function contraste(a: string, b: string): number {
  const [claro, escuro] = [luminancia(rgb(a)), luminancia(rgb(b))].sort((x, y) => y - x) as [number, number];
  return (claro + 0.05) / (escuro + 0.05);
}

/** Mistura `cor` com branco, de 10 em 10%, até dar o contraste pedido contra `fundo`. */
export function clarearAte(cor: string, fundo: string, alvo = 4.5): string {
  const base = rgb(cor);
  for (let passo = 0; passo <= 10; passo++) {
    const t = passo / 10;
    const c = hex(base.map((v) => v + (255 - v) * t) as Rgb);
    if (contraste(c, fundo) >= alvo) return c;
  }
  return '#ffffff';
}

const nomes = new Map<Personagem, string>();

/** A cor do personagem para texto (o apelido na conversa, o nome no herói). */
export function corDoNome(p: Personagem): string {
  let c = nomes.get(p);
  if (!c) {
    c = clarearAte(corDoPersonagem(p), FUNDO_DO_NOME);
    nomes.set(p, c);
  }
  return c;
}

export { corDoPersonagem };
