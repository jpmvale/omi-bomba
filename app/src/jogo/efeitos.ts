/**
 * Os efeitos da arena: o que acontece ENTRE os quadros do servidor.
 *
 * O quadro diz o estado; o que explica o que houve é o efeito — o clarão da
 * explosão, a caixa virando lasca, o item subindo para quem pegou. Eles nascem
 * de duas fontes: os `eventos` do quadro (que trazem tudo que aconteceu,
 * inclusive nos passos recuperados) e a diferença para o quadro anterior
 * (caixa que sumiu da grade, item que apareceu, bomba que pousou).
 *
 * São alimentados quando o quadro CHEGA (`receberQuadro`), e não quando a tela
 * pinta: dois quadros podem chegar entre duas pinturas, e o do meio não pode
 * perder a explosão.
 *
 * Tudo é função do tempo: a partícula guarda de onde saiu e com que
 * velocidade, e a posição num instante é conta, não estado. Não há passo de
 * simulação por quadro, nem objeto novo por quadro — as partículas e os
 * efeitos moram em dois anéis de tamanho fixo, e o mais velho cede o lugar.
 *
 * Posições em CASAS (o centro da casa (3, 5) é (3,5; 5,5)), tempo em ms.
 * Aqui não há regra de jogo: só se mostra o que o servidor mandou.
 */

import { DELTA, FOGO_PASSOS, LARGURA, TICK_MS, UNIDADE, type MatchView, type TipoItem } from '@omi-bomba/rules';
import { cintilar, ficha } from './itens';
import { COR, COR_DO_ITEM, CONFETE } from './paleta';
import { acaso, carimbo, limitar, movimentoReduzido, sair, type Ctx } from './pincel';

export const MAX_PARTICULAS = 260;
export const MAX_EFEITOS = 48;
/** Quanto dura o fogo de uma explosão, em ms: o que nasce "quando o fogo apaga" espera isto. */
const FOGO_MS = FOGO_PASSOS * TICK_MS;

const PONTO = 0;
const LASCA = 1;
const FUMACA = 2;
const CONFETE_F = 3;
const FAISCA = 4;

interface Particula {
  forma: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Gravidade, em casas/s² (positivo cai). */
  g: number;
  /** Arrasto, em 1/s: quanto maior, mais cedo ela para. */
  arrasto: number;
  t0: number;
  vida: number;
  tam: number;
  cor: string;
  giro: number;
  vgiro: number;
}

export type TipoDeEfeito = 'clarao' | 'onda' | 'anel' | 'feixe' | 'impacto' | 'pegou' | 'queimou' | 'surgiu' | 'marca';

interface Efeito {
  tipo: TipoDeEfeito;
  x: number;
  y: number;
  t0: number;
  dur: number;
  /** Tamanho, em casas (o sentido depende do tipo). */
  a: number;
  cor: string;
  item: TipoItem;
}

const particulas: Particula[] = Array.from({ length: MAX_PARTICULAS }, () => ({
  forma: PONTO, x: 0, y: 0, vx: 0, vy: 0, g: 0, arrasto: 0, t0: -1e9, vida: 0, tam: 0, cor: '', giro: 0, vgiro: 0,
}));
const efeitos: Efeito[] = Array.from({ length: MAX_EFEITOS }, () => ({
  tipo: 'anel' as TipoDeEfeito, x: 0, y: 0, t0: -1e9, dur: 0, a: 0, cor: '', item: 'FOGO' as TipoItem,
}));
const tremores = Array.from({ length: 6 }, () => ({ t0: -1e9, dur: 1, amp: 0 }));
let proxParticula = 0;
let proxEfeito = 0;
let proxTremor = 0;
let semente = 1;
let pulados = 0;

/** Quando cada bomba foi vista pela primeira vez e quando pousou; quando cada item apareceu. */
const bombas = new Map<number, { nasceu: number; pousou: number }>();
const itens = new Map<string, number>();

const sorte = (): number => acaso(semente++, 97);
const entre = (a: number, b: number): number => a + (b - a) * sorte();
const chaveDoItem = (x: number, y: number, tipo: TipoItem): string => `${x},${y},${tipo}`;

export function reiniciarEfeitos(): void {
  for (const p of particulas) p.t0 = -1e9;
  for (const e of efeitos) e.t0 = -1e9;
  for (const t of tremores) t.t0 = -1e9;
  bombas.clear();
  itens.clear();
  semente = 1;
  pulados = 0;
}

function soltar(
  forma: number, x: number, y: number, vx: number, vy: number, g: number, arrasto: number,
  vida: number, tam: number, cor: string, agora: number, vgiro = 0,
): void {
  // Com movimento reduzido passa uma partícula em cada três: fica o sinal, sai a festa.
  if (movimentoReduzido() && pulados++ % 3 !== 0) return;
  const p = particulas[proxParticula]!;
  proxParticula = (proxParticula + 1) % MAX_PARTICULAS;
  p.forma = forma;
  p.x = x;
  p.y = y;
  p.vx = vx;
  p.vy = vy;
  p.g = g;
  p.arrasto = arrasto;
  p.t0 = agora;
  p.vida = vida;
  p.tam = tam;
  p.cor = cor;
  p.giro = sorte() * 6.28;
  p.vgiro = vgiro;
}

function efeito(tipo: TipoDeEfeito, x: number, y: number, agora: number, dur: number, a = 1, cor: string = COR.branco, item: TipoItem = 'FOGO'): void {
  const e = efeitos[proxEfeito]!;
  proxEfeito = (proxEfeito + 1) % MAX_EFEITOS;
  e.tipo = tipo;
  e.x = x;
  e.y = y;
  e.t0 = agora;
  e.dur = dur;
  e.a = a;
  e.cor = cor;
  e.item = item;
}

function tremer(agora: number, dur: number, amp: number): void {
  const t = tremores[proxTremor]!;
  proxTremor = (proxTremor + 1) % tremores.length;
  t.t0 = agora;
  t.dur = dur;
  t.amp = amp;
}

/** Um punhado de partículas saindo de (x, y) em todas as direções. */
function espalhar(
  n: number, forma: number, x: number, y: number, vMin: number, vMax: number, g: number, arrasto: number,
  vidaMin: number, vidaMax: number, tamMin: number, tamMax: number, cor: string | readonly string[], agora: number, paraCima = 0, vgiro = 0,
): void {
  const inicio = sorte() * 6.28;
  for (let k = 0; k < n; k++) {
    const ang = inicio + (k / n) * 6.28 + entre(-0.3, 0.3);
    const v = entre(vMin, vMax);
    const c = typeof cor === 'string' ? cor : cor[Math.floor(sorte() * cor.length)]!;
    soltar(forma, x, y, Math.cos(ang) * v, Math.sin(ang) * v * 0.8 - paraCima, g, arrasto, entre(vidaMin, vidaMax), entre(tamMin, tamMax), c, agora, vgiro ? entre(-vgiro, vgiro) : 0);
  }
}

type Jogador = MatchView['jogadores'][number];

/** O centro do personagem, em casas. */
function centroDe(j: Jogador): [number, number] {
  if (!j.mov) return [j.x + 0.5, j.y + 0.5];
  const [dx, dy] = DELTA[j.mov.dir];
  const f = j.mov.progresso / UNIDADE;
  return [j.x + 0.5 + dx * f, j.y + 0.5 + dy * f];
}

const LASCAS = [COR.caixaTopo, COR.caixaTabua, COR.caixaFrente, COR.caixaLuz] as const;

/**
 * Alimenta os efeitos com um quadro que acabou de chegar. `anterior` é o
 * quadro que estava na tela (ou `null`). Trocar de partida ou de rodada zera
 * tudo: efeito da rodada passada não invade a arena nova.
 */
export function alimentarEfeitos(anterior: MatchView | null, gradeAntes: string, v: MatchView, grade: string, agora: number): void {
  const mesma = anterior !== null && anterior.matchId === v.matchId && anterior.rodada === v.rodada;
  if (!mesma) {
    reiniciarEfeitos();
    // O que já está na arena quando se chega não "acabou de aparecer".
    for (const b of v.bombas) bombas.set(b.id, { nasceu: -1e9, pousou: -1e9 });
    for (const it of v.itens) itens.set(chaveDoItem(it.x, it.y, it.tipo), -1e9);
    return;
  }
  // O mesmo passo duas vezes (o retrato da sala repete o do jogo) não repete o efeito.
  if (v.passo <= anterior.passo) return;

  const fogoEm = new Set<number>();
  for (const c of v.chamas) fogoEm.add(c.y * LARGURA + c.x);
  const fechouEm = new Set<number>();
  let explosoes = 0;

  for (const e of v.eventos) {
    switch (e.tipo) {
      case 'EXPLOSAO': {
        const x = e.x + 0.5;
        const y = e.y + 0.5;
        const alcance = anterior.bombas.find((b) => b.x === e.x && b.y === e.y)?.alcance ?? 2;
        explosoes += 1;
        // Numa corrente, só as primeiras ganham clarão e onda: as outras já nascem dentro do fogo,
        // e vinte clarões somados custam caro para ninguém ver.
        if (explosoes <= 4) efeito('clarao', x, y, agora, 180, 1 + alcance * 0.06);
        if (explosoes <= 6) efeito('onda', x, y, agora, 360, 1 + alcance * 0.22);
        efeito('marca', x, y, agora, 2600);
        tremer(agora, 300, 0.05 + 0.012 * Math.min(6, alcance - 2));
        const n = explosoes <= 3 ? 7 : 3;
        espalhar(n, FAISCA, x, y, 3.2, 6.5, 5, 3.2, 260, 480, 0.06, 0.11, [COR.fogoClaro, COR.fogoNucleo, COR.fogoMeio], agora, 1.2);
        // A fumaça só sobe quando o fogo está apagando: por cima do núcleo aceso ela é sujeira.
        if (explosoes <= 3) espalhar(3, FUMACA, x, y, 0.5, 1.2, -0.6, 2, 600, 900, 0.2, 0.3, COR.fumaca, agora + FOGO_MS * 0.95, 0.5);
        break;
      }
      case 'FECHOU': {
        fechouEm.add(e.y * LARGURA + e.x);
        efeito('impacto', e.x + 0.5, e.y + 0.5, agora, 340);
        tremer(agora, 160, 0.02);
        espalhar(6, FUMACA, e.x + 0.5, e.y + 0.82, 1.2, 2.2, 0, 4, 320, 520, 0.13, 0.2, COR.poeira, agora, 0.2);
        break;
      }
      case 'MORTE': {
        const j = v.jogadores.find((k) => k.id === e.playerId);
        if (!j) break;
        const [x, y] = centroDe(j);
        // Esmagado pelo bloco: a poeira do impacto já conta a história.
        if (grade[j.y * LARGURA + j.x] === '1') break;
        efeito('anel', x, y, agora, 420, 0.95, COR.branco);
        espalhar(6, FUMACA, x, y, 0.9, 1.8, -1.2, 2.6, 520, 820, 0.18, 0.28, COR.poeira, agora, 0.6);
        espalhar(5, PONTO, x, y - 0.1, 2.2, 3.6, 3, 3, 380, 560, 0.06, 0.1, COR.branco, agora, 1.4);
        break;
      }
      case 'CHUTE': {
        const j = v.jogadores.find((k) => k.id === e.playerId);
        if (!j) break;
        const [x, y] = centroDe(j);
        const [dx, dy] = DELTA[j.olhando];
        for (let k = 0; k < 4; k++) {
          soltar(FUMACA, x + dx * 0.45 + entre(-0.12, 0.12), y + dy * 0.45 + 0.3, -dx * entre(0.6, 1.6) + entre(-0.4, 0.4), -dy * entre(0.6, 1.6) - entre(0.1, 0.6), 0, 3.5, entre(260, 420), entre(0.1, 0.16), COR.poeira, agora);
        }
        efeito('anel', x + dx * 0.5, y + dy * 0.5, agora, 220, 0.45, COR.branco);
        break;
      }
      case 'MALDICAO': {
        const j = v.jogadores.find((k) => k.id === e.playerId);
        if (!j) break;
        const [x, y] = centroDe(j);
        efeito('anel', x, y - 0.1, agora, 460, 0.9, COR.maldicao);
        espalhar(7, PONTO, x, y - 0.1, 1.2, 2.4, -2.5, 2.5, 480, 760, 0.07, 0.12, [COR.maldicao, '#7a45b8', COR.mal], agora, 0.4);
        break;
      }
      case 'LEVANTOU':
      case 'ARREMESSO': {
        const j = v.jogadores.find((k) => k.id === e.playerId);
        if (!j) break;
        const [x, y] = j.fantasma ? [0, 0] : centroDe(j);
        if (j.fantasma) break;
        efeito('anel', x, y - (e.tipo === 'ARREMESSO' ? 0.68 : 0.2), agora, e.tipo === 'ARREMESSO' ? 180 : 240, e.tipo === 'ARREMESSO' ? 0.36 : 0.5, COR.branco);
        break;
      }
      case 'VOLTOU': {
        const j = v.jogadores.find((k) => k.id === e.playerId);
        if (!j) break;
        efeito('feixe', j.x + 0.5, j.y + 0.5, agora, 700, 1, COR.escudo);
        espalhar(8, PONTO, j.x + 0.5, j.y + 0.6, 0.8, 1.8, -3.5, 1.5, 520, 820, 0.06, 0.1, [COR.escudo, COR.branco], agora, 1.2);
        break;
      }
      default:
        break;
    }
  }

  // Caixa que sumiu da grade vira lasca. (A que virou parede foi esmagada: é o impacto acima.)
  if (gradeAntes !== grade && gradeAntes.length === grade.length) {
    let quebradas = 0;
    for (let i = 0; i < grade.length; i++) {
      if (gradeAntes[i] !== '2' || grade[i] !== '0') continue;
      const x = (i % LARGURA) + 0.5;
      const y = Math.floor(i / LARGURA) + 0.5;
      quebradas += 1;
      espalhar(quebradas <= 6 ? 7 : 4, LASCA, x, y - 0.1, 1.8, 4.2, 9, 1.6, 420, 640, 0.13, 0.24, LASCAS, agora, 2.4, 14);
      if (quebradas <= 6) espalhar(2, FUMACA, x, y, 0.3, 0.8, -0.5, 2, 420, 600, 0.2, 0.28, COR.poeira, agora + FOGO_MS * 0.95, 0.3);
    }
  }

  // Bombas: a que nasceu ganha o pop; a que pousou, o amassado e a poeira; a chutada levanta pó.
  const antes = new Map(anterior.bombas.map((b) => [b.id, b]));
  for (const b of v.bombas) {
    const ja = antes.get(b.id);
    let reg = bombas.get(b.id);
    if (!reg) {
      reg = { nasceu: ja || b.carregadaPor !== null || b.voo !== null ? -1e9 : agora, pousou: -1e9 };
      bombas.set(b.id, reg);
    }
    if (ja?.voo && !b.voo && b.carregadaPor === null) {
      reg.pousou = agora;
      espalhar(4, FUMACA, b.x + 0.5, b.y + 0.8, 0.8, 1.6, 0, 4, 240, 380, 0.1, 0.15, COR.poeira, agora, 0.15);
    }
    if (b.deslize) {
      const [dx, dy] = DELTA[b.deslize.dir];
      const f = b.deslize.progresso / UNIDADE;
      soltar(FUMACA, b.x + 0.5 + dx * (f - 0.3), b.y + 0.82 + dy * (f - 0.3), -dx * 0.5, -dy * 0.5 - 0.3, 0, 3, 260, entre(0.06, 0.09), COR.poeira, agora);
    }
  }
  if (bombas.size > v.bombas.length) {
    const vivas = new Set(v.bombas.map((b) => b.id));
    for (const id of bombas.keys()) if (!vivas.has(id)) bombas.delete(id);
  }

  // Itens: o que apareceu estoura no lugar; o que sumiu foi pego, ou queimou.
  const agoraTem = new Set<string>();
  for (const it of v.itens) {
    const k = chaveDoItem(it.x, it.y, it.tipo);
    agoraTem.add(k);
    if (itens.has(k)) continue;
    itens.set(k, agora);
    efeito('surgiu', it.x + 0.5, it.y + 0.5, agora, 420, 1, it.tipo === 'CAVEIRA' ? COR.maldicao : COR.branco);
  }
  for (const it of anterior.itens) {
    const k = chaveDoItem(it.x, it.y, it.tipo);
    if (agoraTem.has(k)) continue;
    itens.delete(k);
    const i = it.y * LARGURA + it.x;
    if (fechouEm.has(i)) continue;
    if (fogoEm.has(i)) {
      efeito('queimou', it.x + 0.5, it.y + 0.5, agora, 380, 1, COR.cinza, it.tipo);
      espalhar(4, PONTO, it.x + 0.5, it.y + 0.4, 0.6, 1.4, -2.5, 2, 420, 620, 0.05, 0.08, COR.cinza, agora, 0.8);
      continue;
    }
    const cor = it.tipo === 'CAVEIRA' ? COR.maldicao : COR_DO_ITEM[it.tipo].luz;
    efeito('pegou', it.x + 0.5, it.y + 0.5, agora, 560, 1, cor, it.tipo);
    espalhar(6, PONTO, it.x + 0.5, it.y + 0.4, 1.6, 2.8, 2, 3.5, 320, 480, 0.05, 0.09, [cor, COR.branco], agora, 1);
  }

  // Fim da rodada com vencedor: confete. Um estouro na virada e uma chuva fina depois.
  if (v.fase === 'FIM_DA_RODADA' && v.vencedorDaRodada) {
    const j = v.jogadores.find((k) => k.id === v.vencedorDaRodada);
    if (j && j.vivo) {
      const [x, y] = centroDe(j);
      if (anterior.fase !== 'FIM_DA_RODADA') {
        espalhar(26, CONFETE_F, x, y - 0.5, 2.5, 6, 7, 2.2, 1100, 1700, 0.17, 0.26, CONFETE, agora, 5, 9);
      } else if (!movimentoReduzido()) {
        for (let k = 0; k < 2; k++) {
          soltar(CONFETE_F, x + entre(-1.6, 1.6), y - entre(2.2, 3), entre(-0.4, 0.4), entre(0.6, 1.2), 2.4, 0.9, entre(1100, 1600), entre(0.16, 0.24), CONFETE[Math.floor(sorte() * CONFETE.length)]!, agora, entre(-9, 9));
        }
      }
    }
  }
}

/** Há quantos ms a bomba foi colocada e pousou (infinito se não se sabe). */
export function idadeDaBomba(id: number, agora: number): { nasceuHa: number; pousouHa: number } {
  const r = bombas.get(id);
  return r ? { nasceuHa: agora - r.nasceu, pousouHa: agora - r.pousou } : { nasceuHa: Infinity, pousouHa: Infinity };
}

/** Há quantos ms o item apareceu. */
export function idadeDoItem(x: number, y: number, tipo: TipoItem, agora: number): number {
  const t = itens.get(chaveDoItem(x, y, tipo));
  return t === undefined ? Infinity : agora - t;
}

/** O deslocamento do tremor de tela, em frações de casa. Zero para quem pediu menos movimento. */
export function tremorEm(agora: number): [number, number] {
  if (movimentoReduzido()) return [0, 0];
  let amp = 0;
  for (const t of tremores) {
    const f = (agora - t.t0) / t.dur;
    if (f < 0 || f >= 1) continue;
    amp += t.amp * (1 - f) * (1 - f);
  }
  if (amp <= 0) return [0, 0];
  // Contido: nem uma corrente de dez bombas passa de um décimo de casa.
  amp = Math.min(amp, 0.1);
  return [amp * Math.sin(agora * 0.083 + 1.3), amp * Math.cos(agora * 0.067)];
}

/** Quantas partículas estão vivas (para teste e medição). */
export function particulasVivas(agora: number): number {
  let n = 0;
  for (const p of particulas) if (agora >= p.t0 && agora - p.t0 < p.vida) n += 1;
  return n;
}

/** Os efeitos vivos, por tipo (para teste). */
export function efeitosVivos(agora: number): TipoDeEfeito[] {
  return efeitos.filter((e) => agora >= e.t0 && agora - e.t0 < e.dur).map((e) => e.tipo);
}

/** O que fica no chão, por baixo de itens, bombas e personagens: fuligem e poeira de impacto. */
export function desenharEfeitosDoChao(ctx: Ctx, casa: number, agora: number): void {
  for (const e of efeitos) {
    const f = (agora - e.t0) / e.dur;
    if (f < 0 || f >= 1) continue;
    const x = e.x * casa;
    const y = e.y * casa;
    if (e.tipo === 'marca') {
      // Fuligem onde a bomba estava: some devagar, e diz de onde veio a explosão.
      ctx.fillStyle = '#070a1a';
      ctx.globalAlpha = 0.34 * (1 - f) * (1 - f);
      ctx.beginPath();
      ctx.ellipse(x, y + casa * 0.08, casa * 0.4, casa * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.tipo === 'impacto') {
      ctx.strokeStyle = COR.poeira;
      ctx.globalAlpha = 0.7 * (1 - f);
      ctx.lineWidth = Math.max(1, casa * 0.09 * (1 - f));
      ctx.beginPath();
      ctx.ellipse(x, y + casa * 0.3, casa * (0.5 + 0.45 * sair(f)), casa * (0.2 + 0.16 * sair(f)), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

/** O que passa por cima de tudo: clarão, onda, feixe, ícone subindo e as partículas. */
export function desenharEfeitosDoAr(ctx: Ctx, casa: number, agora: number, escala: number): void {
  for (const e of efeitos) {
    const f = (agora - e.t0) / e.dur;
    if (f < 0 || f >= 1) continue;
    const x = e.x * casa;
    const y = e.y * casa;
    switch (e.tipo) {
      case 'clarao': {
        const luz = carimbo('clarao', 64, 64, (c) => {
          const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
          g.addColorStop(0, 'rgba(255, 252, 235, 1)');
          g.addColorStop(0.35, 'rgba(255, 226, 140, 0.75)');
          g.addColorStop(1, 'rgba(255, 150, 40, 0)');
          c.fillStyle = g;
          c.fillRect(0, 0, 64, 64);
        });
        const lado = casa * e.a * (1.3 + 1.9 * sair(f));
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = (1 - f) * (1 - f);
        ctx.drawImage(luz, x - lado / 2, y - lado / 2, lado, lado);
        ctx.globalCompositeOperation = 'source-over';
        break;
      }
      case 'onda':
      case 'anel': {
        const onda = e.tipo === 'onda';
        ctx.strokeStyle = onda ? '#fff1c2' : e.cor;
        ctx.globalAlpha = (onda ? 0.75 : 0.85) * (1 - f);
        ctx.lineWidth = Math.max(1, casa * (onda ? 0.16 : 0.1) * (1 - f));
        ctx.beginPath();
        ctx.arc(x, y, casa * e.a * (0.25 + 0.75 * sair(f)), 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
      case 'feixe': {
        // Um facho de luz descendo em quem voltou da borda.
        const l = casa * (0.9 - 0.5 * f);
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = e.cor;
        ctx.globalAlpha = 0.3 * (1 - f);
        ctx.fillRect(x - l / 2, -casa, l, y + casa * 1.35);
        ctx.globalAlpha = 0.45 * (1 - f);
        ctx.fillRect(x - l / 4, -casa, l / 2, y + casa * 1.35);
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = COR.branco;
        ctx.globalAlpha = 0.9 * (1 - f);
        ctx.lineWidth = Math.max(1, casa * 0.09 * (1 - f));
        ctx.beginPath();
        ctx.ellipse(x, y + casa * 0.36, casa * (0.3 + 0.7 * sair(f)), casa * (0.12 + 0.26 * sair(f)), 0, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
      case 'surgiu': {
        ctx.strokeStyle = e.cor;
        ctx.globalAlpha = 0.9 * (1 - f);
        ctx.lineWidth = Math.max(1, casa * 0.08 * (1 - f));
        ctx.beginPath();
        ctx.arc(x, y, casa * (0.3 + 0.4 * sair(f)), 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = e.cor;
        for (let k = 0; k < 4; k++) {
          const a = k * 1.571 + 0.785;
          const d = casa * (0.3 + 0.35 * sair(f));
          cintilar(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d, casa * 0.14 * (1 - f));
        }
        break;
      }
      case 'pegou':
      case 'queimou': {
        const lado = Math.round(casa * escala);
        const c = carimbo(`item:${e.item}:${lado}`, lado, lado, (k) => {
          k.scale(lado / casa, lado / casa);
          ficha(k, e.item, casa / 2, casa / 2, casa);
        });
        if (e.tipo === 'pegou') {
          // A ficha sobe para quem pegou e some; o anel fica no lugar dela.
          ctx.strokeStyle = e.cor;
          ctx.globalAlpha = 0.9 * (1 - f);
          ctx.lineWidth = Math.max(1, casa * 0.1 * (1 - f));
          ctx.beginPath();
          ctx.arc(x, y, casa * (0.3 + 0.5 * sair(f)), 0, Math.PI * 2);
          ctx.stroke();
          const s = casa * (1 + 0.25 * Math.sin(Math.min(1, f * 3) * Math.PI) - 0.3 * f);
          ctx.globalAlpha = f < 0.55 ? 1 : 1 - (f - 0.55) / 0.45;
          ctx.drawImage(c, x - s / 2, y - s / 2 - casa * 0.95 * sair(f), s, s);
        } else {
          const s = casa * (1 - 0.5 * f);
          ctx.globalAlpha = (1 - f) * 0.9;
          ctx.drawImage(c, x - s / 2, y - s / 2, s, s);
        }
        break;
      }
      default:
        break;
    }
  }
  ctx.globalAlpha = 1;

  for (const p of particulas) {
    const idade = agora - p.t0;
    if (idade < 0 || idade >= p.vida) continue;
    const f = idade / p.vida;
    const s = idade / 1000;
    // Com arrasto, o caminho andado é (1 − e^(−k·s)) / k: freia sem simular passo a passo.
    const andou = p.arrasto > 0 ? (1 - Math.exp(-p.arrasto * s)) / p.arrasto : s;
    const x = (p.x + p.vx * andou) * casa;
    let y = (p.y + p.vy * andou + 0.5 * p.g * s * s) * casa;
    ctx.fillStyle = p.cor;
    switch (p.forma) {
      case FUMACA: {
        ctx.globalAlpha = 0.5 * (1 - f);
        ctx.beginPath();
        ctx.arc(x, y, p.tam * casa * (0.6 + 0.9 * sair(f)), 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case LASCA: {
        // A lasca quica uma vez no "chão" da casa de onde saiu.
        const chao = (p.y + 0.55) * casa;
        if (y > chao) y = chao - (y - chao) * 0.35;
        ctx.globalAlpha = f < 0.7 ? 1 : 1 - (f - 0.7) / 0.3;
        const ang = p.giro + p.vgiro * s;
        const w = p.tam * casa;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(ang);
        ctx.fillStyle = COR.caixaContorno;
        ctx.fillRect(-w / 2 - 1, -w * 0.3 - 1, w + 2, w * 0.6 + 2);
        ctx.fillStyle = p.cor;
        ctx.fillRect(-w / 2, -w * 0.3, w, w * 0.6);
        ctx.restore();
        break;
      }
      case CONFETE_F: {
        ctx.globalAlpha = f < 0.8 ? 1 : 1 - (f - 0.8) / 0.2;
        const w = p.tam * casa;
        const vira = Math.cos(p.giro + p.vgiro * s);
        const bx = x + Math.sin(p.giro + s * 5) * casa * 0.12;
        // O papel vira no ar: a altura vai e volta, e nunca some de todo.
        const h = Math.max(1, w * 0.7 * Math.abs(vira));
        ctx.fillRect(bx - w / 2, y - h / 2, w, h);
        break;
      }
      case FAISCA: {
        ctx.globalAlpha = 1 - f * f;
        const w = Math.max(1, p.tam * casa * (1 - f * 0.6));
        ctx.fillRect(x - w / 2, y - w / 2, w, w);
        break;
      }
      default: {
        ctx.globalAlpha = 1 - f * f;
        ctx.beginPath();
        ctx.arc(x, y, Math.max(0.6, p.tam * casa * (1 - f * 0.5)), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;
}
