/**
 * As cores dos bonecos. Parte pura: nada de canvas aqui, só contas de cor.
 *
 * Cada personagem tem um matiz, e o matiz é a identidade do jogador na arena,
 * no placar e no chat. Os outros tons saem dele: sombra (o lado de baixo),
 * luz (a borda de cima, que destaca o boneco do chão), detalhe (o traço da
 * cabeça) e contorno (um escuro do próprio matiz, não preto: preto chapado
 * deixa o boneco com cara de adesivo).
 */

import type { Personagem } from '@omi-bomba/protocol';

export interface Visual {
  corpo: string;
  sombra: string;
  luz: string;
  detalhe: string;
  contorno: string;
}

/**
 * O corpo de todos tem pelo menos 3:1 de contraste (WCAG, o critério de
 * elemento gráfico) contra o chão da arena, `#303b6c`. Vermelho e roxo são os
 * matizes escuros por natureza: Brasa e Trovão estão um tom acima do que
 * seriam sozinhos por causa disso. O Carvão não alcança sendo cinza-escuro, e
 * resolve com um fio claro por fora (ver `Paleta.borda`).
 */
export const VISUAL: Record<Personagem, Visual> = {
  pavio: { corpo: '#f58d27', sombra: '#c25f0e', luz: '#ffc377', detalhe: '#ffe27a', contorno: '#451f04' },
  brasa: { corpo: '#f25560', sombra: '#b32a3a', luz: '#ff9a98', detalhe: '#ffae3d', contorno: '#470a13' },
  faisca: { corpo: '#f7d73a', sombra: '#cc9c10', luz: '#fff6a8', detalhe: '#fffdf0', contorno: '#4d3800' },
  nevoa: { corpo: '#93d6ff', sombra: '#5b9fd0', luz: '#e2f5ff', detalhe: '#ffffff', contorno: '#163955' },
  trovao: { corpo: '#a57af6', sombra: '#7046cb', luz: '#d6c2ff', detalhe: '#ffe14d', contorno: '#25104d' },
  musgo: { corpo: '#58c46c', sombra: '#2c8a44', luz: '#aef0a0', detalhe: '#c6f47e', contorno: '#0e381b' },
  coral: { corpo: '#ff7eb6', sombra: '#d24b8a', luz: '#ffc4df', detalhe: '#ff5a6e', contorno: '#4f0f30' },
  carvao: { corpo: '#5d6473', sombra: '#3a3f4c', luz: '#99a2b4', detalhe: '#ff8a3c', contorno: '#12141a' },
};

/** A paleta de trabalho: a do personagem mais o que se deriva dela. */
export interface Paleta extends Visual {
  pe: string;
  mao: string;
  branco: string;
  pupila: string;
  /** O rosado da bochecha: o corpo puxado para o rosa. */
  bochecha: string;
  /**
   * Um fio claro por fora do contorno. Só o Carvão tem: corpo escuro com
   * contorno escuro some no chão escuro da arena, e é o fio que recorta a
   * silhueta dele ali.
   */
  borda: string | null;
}

const dois = (n: number): string => Math.round(n).toString(16).padStart(2, '0');
const canal = (cor: string, i: number): number => parseInt(cor.slice(1 + i * 2, 3 + i * 2), 16);

/** Degraus da mistura: poucos, para o cache não crescer com animação contínua. */
const DEGRAUS = 12;
const misturas = new Map<string, string>();

/**
 * `a` caminhando até `b` (`k` de 0 a 1), em `#rrggbb`. Quantizada e guardada:
 * quem anima cor chama isto a cada quadro, e montar string de cor 60 vezes
 * por segundo é lixo para o coletor.
 */
export function misturar(a: string, b: string, k: number): string {
  const q = Math.round(Math.min(1, Math.max(0, k)) * DEGRAUS);
  if (q === 0) return a;
  if (q === DEGRAUS) return b;
  const chave = a + b + q;
  let cor = misturas.get(chave);
  if (cor === undefined) {
    const f = q / DEGRAUS;
    cor = '#' + [0, 1, 2].map((i) => dois(canal(a, i) + (canal(b, i) - canal(a, i)) * f)).join('');
    misturas.set(chave, cor);
  }
  return cor;
}

function derivar(v: Visual): Paleta {
  return {
    ...v,
    pe: misturar(v.sombra, v.contorno, 0.34),
    mao: misturar(v.luz, '#ffffff', 0.18),
    branco: '#ffffff',
    pupila: misturar(v.contorno, '#0c0a14', 0.5),
    bochecha: misturar(v.corpo, '#ff4f6d', 0.5),
    borda: null,
  };
}

const NORMAIS = Object.fromEntries(
  (Object.keys(VISUAL) as Personagem[]).map((p) => [p, derivar(VISUAL[p])]),
) as Record<Personagem, Paleta>;

// O Carvão é o caso difícil: 1,9:1 contra o chão da arena se ficar só no cinza.
NORMAIS.carvao.borda = '#9aa3b7';
NORMAIS.carvao.pe = '#7f8798';

const tingidas = new Map<string, Paleta>();

/** A paleta inteira puxada para uma cor; o contorno vai menos, para continuar contorno. */
function tingir(p: Personagem, cor: string, k: number, kContorno: number): Paleta {
  const q = Math.round(k * DEGRAUS);
  if (q === 0) return NORMAIS[p];
  const chave = p + cor + q;
  let t = tingidas.get(chave);
  if (t === undefined) {
    const n = NORMAIS[p];
    const m = (c: string): string => misturar(c, cor, k);
    t = {
      corpo: m(n.corpo), sombra: m(n.sombra), luz: m(n.luz), detalhe: m(n.detalhe),
      contorno: misturar(n.contorno, cor, k * kContorno),
      pe: m(n.pe), mao: m(n.mao), branco: misturar(n.branco, cor, k * 0.35), pupila: n.pupila,
      bochecha: m(n.bochecha), borda: n.borda === null ? null : m(n.borda),
    };
    tingidas.set(chave, t);
  }
  return t;
}

export const paletaNormal = (p: Personagem): Paleta => NORMAIS[p];

/** Sob a caveira: um arroxeado doentio. O matiz ainda aparece por baixo. */
export const paletaMaldita = (p: Personagem): Paleta => tingir(p, '#8a4fd0', 0.22, 0.3);

const fantasmas = new Map<Personagem, Paleta>();

/**
 * Fantasma: o matiz lavado de branco-azulado, contorno mais mole, e um fio de
 * luz por fora. Ele anda sobre a muralha, que é clara e azulada: sem o fio, o
 * Trovão e o Carvão lavados se confundem com a pedra.
 */
export function paletaFantasma(p: Personagem): Paleta {
  let f = fantasmas.get(p);
  if (f === undefined) {
    f = { ...tingir(p, '#eaf2ff', 0.3, 0.45), borda: '#f6f9ff' };
    fantasmas.set(p, f);
  }
  return f;
}

const CINZA = '#8a8492';
const queimadas = new Map<string, Paleta>();

/**
 * Chamuscado, de 0 (inteiro) a 1 (fuligem). A fuligem é escura como o chão da
 * arena, então o boneco queimado ganha um fio de cinza por fora (e os olhos em
 * X vão em claro): sem isso ele some no meio da própria morte.
 */
export function paletaQueimada(p: Personagem, k: number): Paleta {
  const base = tingir(p, '#3b3642', k * 0.8, 0.6);
  if (k < 0.5) return base;
  const chave = p + Math.round(k * DEGRAUS);
  let q = queimadas.get(chave);
  if (q === undefined) {
    q = { ...base, borda: CINZA, mao: misturar(base.mao, CINZA, 0.3) };
    queimadas.set(chave, q);
  }
  return q;
}
