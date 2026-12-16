/**
 * O desenho da arena num `<canvas>`.
 *
 * O servidor manda 20 quadros por segundo; a tela pinta a 60. Entre dois
 * quadros, a posição de cada personagem é interpolada — o desenho fica um
 * quadro (50 ms) atrás do servidor, que é o preço de não ver ninguém andando
 * aos solavancos.
 *
 * Este arquivo só ORQUESTRA: decide a ordem das camadas e onde cada coisa
 * está. Como cada coisa se parece mora no arquivo dela — `cenario` (chão,
 * paredes, caixas, numa camada fora da tela), `bomba`, `fogo`, `itens`,
 * `queda` (a arena fechando), `indicadores` (você, proteção, caveira),
 * `efeitos` (partículas, clarão, tremor) e `personagens` (o boneco).
 *
 * A ordem, de baixo para cima: cenário → aviso do fechamento → marcas no chão
 * → anel de "você" → itens → bombas no chão → fogo → bonecos (de cima para
 * baixo) com o que carregam → bombas no ar → blocos caindo → efeitos do ar.
 */

import type { Personagem } from '@omi-bomba/protocol';
import {
  ALTURA,
  DELTA,
  anelEm,
  FANTASMA_APOS_PASSOS,
  FIM_DA_RODADA_PASSOS,
  LARGURA,
  PROTECAO_AO_VOLTAR,
  TICK_MS,
  UNIDADE,
  type Dir,
  type JogadorVisto,
  type MatchView,
  type TipoItem,
} from '@omi-bomba/rules';
import type { Quadro } from './arena';
import { desenharBomba, rastroDaBomba, sombraDaBomba } from './bomba';
import { camadaDoCenario } from './cenario';
import { desenharEfeitosDoAr, desenharEfeitosDoChao, idadeDaBomba, idadeDoItem, tremorEm } from './efeitos';
import { desenharFogo } from './fogo';
import { auraDaMaldicao, bolha, caveiraSobreACabeca, marcadorNoChao, setaDeVoce } from './indicadores';
import { desenharItem as desenharFicha, desenharItemNaArena } from './itens';
import { COR } from './paleta';
import { desenharPersonagem, type Pose } from './personagens';
import { escalaDe, limitar, movimentoReduzido, pop } from './pincel';
import type { Previsto } from './previsao';
import { desenharAviso, desenharQueda } from './queda';

export interface Medidas {
  casa: number;
  largura: number;
  altura: number;
}

export function medir(larguraDisponivel: number, alturaDisponivel: number): Medidas {
  const casa = Math.max(12, Math.floor(Math.min(larguraDisponivel / LARGURA, alturaDisponivel / ALTURA)));
  return { casa, largura: casa * LARGURA, altura: casa * ALTURA };
}

/** O que a tela do jogo pode pedir a mais (tudo opcional). */
export interface OpcoesDoDesenho {
  /** Sem tremor de tela, fogo parado, sem pulsar. Padrão: o `prefers-reduced-motion` do sistema. */
  calmo?: boolean;
}

/** O item aparecendo: quanto tempo dura o "pop". */
const POP_DO_ITEM_MS = 260;
/** Depois da contagem, o destaque de "você" some neste tempo. */
const DESTAQUE_SOME_MS = 1400;
/** A ponta do enfeite da cabeça fica a este tanto de casa acima do centro (o combinado com o boneco). */
const TOPO_DO_BONECO = 0.78;

/** A caveira da maldição flutua este tanto de casa acima da ponta do enfeite: no balanço ele chega a 0,83 e encostava nela. */
const FOLGA_DA_CAVEIRA = 0.17;

/** Quando se viu a contagem pela última vez: o destaque de "você" se apaga a partir daí. */
let contagemVistaEm = -1e9;

/** Posição contínua (em casas) do personagem num quadro. */
function posicao(j: JogadorVisto): [number, number] {
  if (!j.mov) return [j.x, j.y];
  const [dx, dy] = DELTA[j.mov.dir];
  const f = j.mov.progresso / UNIDADE;
  return [j.x + dx * f, j.y + dy * f];
}

/** Onde o fantasma está na borda, em casas. */
function posicaoDoFantasma(j: JogadorVisto): [number, number] | null {
  const f = j.fantasma;
  if (!f) return null;
  const [ax, ay] = anelEm(f.anel);
  if (!f.mov) return [ax, ay];
  const [bx, by] = anelEm(f.anel + f.mov.sentido);
  const t = f.mov.progresso / UNIDADE;
  return [ax + (bx - ax) * t, ay + (by - ay) * t];
}

type BombaVista = MatchView['bombas'][number];

function posicaoDaBomba(b: BombaVista): [number, number] {
  if (!b.deslize) return [b.x, b.y];
  const [dx, dy] = DELTA[b.deslize.dir];
  const f = b.deslize.progresso / UNIDADE;
  return [b.x + dx * f, b.y + dy * f];
}

/**
 * Bomba no ar: a posição no chão (dando a volta na arena) e a altura do arco,
 * em casas. O arremesso é um arco alto de duas casas; cada quique depois dele
 * é um arco baixo de uma casa. Pura.
 */
export function posicaoNoAr(voo: NonNullable<BombaVista['voo']>, progresso: number): [number, number, number] {
  const [dx, dy] = DELTA[voo.dir];
  const k = progresso / UNIDADE;
  const x = (((voo.deX + dx * k) % LARGURA) + LARGURA) % LARGURA;
  const y = (((voo.deY + dy * k) % ALTURA) + ALTURA) % ALTURA;
  const altura = k <= 2 ? Math.sin((Math.PI * k) / 2) * 0.9 : Math.abs(Math.sin(Math.PI * (k - 2))) * 0.45;
  return [x, y, altura];
}

/** O que se sabe de um boneco depois de decidir onde e como ele aparece. */
interface Boneco {
  j: JogadorVisto;
  p: Personagem;
  cx: number;
  cy: number;
  olhando: Dir;
  anda: number;
  pose: Pose;
  /** Está em pé na arena (nem morrendo, nem fantasma). */
  emPe: boolean;
}

// Reaproveitados entre quadros: a pintura não cria lista nova 60 vezes por segundo.
const bonecos: Boneco[] = [];
const porId = new Map<string, Boneco>();
const bombasAntes = new Map<number, BombaVista>();
const jogadoresAntes = new Map<string, JogadorVisto>();
const carregando = new Set<string>();

export function desenharArena(
  ctx: CanvasRenderingContext2D,
  m: Medidas,
  atual: Quadro,
  anterior: Quadro | null,
  personagens: Map<string, Personagem>,
  agora: number,
  eu: string | null = null,
  previsto: Previsto | null = null,
  opcoes: OpcoesDoDesenho = {},
): void {
  const { casa } = m;
  const v = atual.view;
  const alpha = limitar((agora - atual.chegouEm) / TICK_MS);
  // Passo "contínuo": o do quadro mais a fração do caminho até o próximo.
  const passoAgora = v.passo + alpha;
  // No fim da rodada o motor para, mas o passo segue: as bombas que sobraram
  // ficam com o pavio parado no instante em que a rodada acabou.
  const parado = v.fase === 'FIM_DA_RODADA';
  const passoDasBombas = parado ? Math.min(passoAgora, v.faseAtePasso - FIM_DA_RODADA_PASSOS) : passoAgora;
  const escala = escalaDe(ctx);
  const calmo = opcoes.calmo ?? movimentoReduzido();
  const mesma = anterior !== null && anterior.view.matchId === v.matchId && anterior.view.rodada === v.rodada;

  ctx.fillStyle = COR.fundo;
  ctx.fillRect(0, 0, m.largura, m.altura);
  ctx.save();
  if (!calmo) {
    // O tremor anda em pixels inteiros do aparelho: a camada do cenário não borra enquanto treme.
    const [tx, ty] = tremorEm(agora);
    if (tx !== 0 || ty !== 0) ctx.translate(Math.round(tx * casa * escala) / escala, Math.round(ty * casa * escala) / escala);
  }

  ctx.drawImage(camadaDoCenario(atual.grade, casa, escala), 0, 0, m.largura, m.altura);

  if (v.fase === 'JOGANDO') desenharAviso(ctx, casa, v.fechaNoPasso, passoAgora, agora, calmo);
  desenharEfeitosDoChao(ctx, casa, agora);

  // --- Quem está onde -------------------------------------------------------
  bombasAntes.clear();
  jogadoresAntes.clear();
  if (mesma) {
    for (const b of anterior.view.bombas) bombasAntes.set(b.id, b);
    for (const j of anterior.view.jogadores) jogadoresAntes.set(j.id, j);
  }
  carregando.clear();
  for (const b of v.bombas) if (b.carregadaPor !== null) carregando.add(b.carregadaPor);

  bonecos.length = 0;
  porId.clear();
  for (const j of v.jogadores) {
    const p = personagens.get(j.id) ?? 'pavio';
    const ja = jogadoresAntes.get(j.id);
    const amaldicoado = j.maldicao !== null;

    // Fantasma: anda pela borda. A cara de fantasma é da pose.
    const fx = posicaoDoFantasma(j);
    if (!j.vivo && fx) {
      let [x, y] = fx;
      const fa = ja ? posicaoDoFantasma(ja) : null;
      if (fa && Math.abs(fa[0] - x) + Math.abs(fa[1] - y) < 1.5) {
        x = fa[0] + (x - fa[0]) * alpha;
        y = fa[1] + (y - fa[1]) * alpha;
      }
      // Na fileira de cima a cabeça sairia da tela: ele desce o bastante para caber. Na de baixo
      // quem saía era o anel de "você" (ele fica em cy + 0,38 e tem 0,25 de raio e traço): sobe um nada.
      const cy = Math.min(Math.max(y * casa + casa / 2, casa * (TOPO_DO_BONECO + 0.03)), casa * (ALTURA - 0.65));
      const andando = j.fantasma?.mov != null;
      const b: Boneco = {
        j, p, cx: x * casa + casa / 2, cy, olhando: j.olhando, anda: andando ? j.fantasma!.mov!.progresso / UNIDADE : 0,
        pose: { tipo: 'fantasma', andando }, emPe: false,
      };
      bonecos.push(b);
      porId.set(j.id, b);
      continue;
    }

    let [x, y] = posicao(j);
    if (!j.vivo) {
      // Morrendo: o corpo é da pose, de 0 a 1 até virar fantasma. Esmagado pelo bloco, some debaixo dele.
      const desde = j.morreuNoPasso === null ? Infinity : passoAgora - j.morreuNoPasso;
      if (desde >= FANTASMA_APOS_PASSOS || atual.grade[j.y * LARGURA + j.x] === '1') continue;
      const b: Boneco = {
        j, p, cx: x * casa + casa / 2, cy: y * casa + casa / 2, olhando: j.olhando, anda: 0,
        pose: { tipo: 'morrendo', progresso: limitar(desde / FANTASMA_APOS_PASSOS) }, emPe: false,
      };
      bonecos.push(b);
      porId.set(j.id, b);
      continue;
    }

    let olhando = j.olhando;
    let anda = j.mov ? j.mov.progresso / UNIDADE : 0;
    // Anda quem sai do lugar entre um quadro e outro: gente pode estar parada
    // entre duas casas (RN-20), com movimento em curso e sem andar.
    let andando = j.mov !== null;
    if (j.id === eu && previsto !== null) {
      ({ x, y, olhando, anda, andando } = previsto);
    } else if (ja) {
      const [ax, ay] = posicao(ja);
      andando = ax !== x || ay !== y;
      // Salto grande é rodada nova (ou a volta da borda): teletransporta em vez de deslizar pela arena.
      if (Math.abs(ax - x) + Math.abs(ay - y) < 1.5) {
        x = ax + (x - ax) * alpha;
        y = ay + (y - ay) * alpha;
      }
    }
    const venceu = v.fase === 'FIM_DA_RODADA' && v.vencedorDaRodada === j.id;
    const tipo: Pose['tipo'] = venceu ? 'vitoria' : carregando.has(j.id) ? 'carregando' : 'normal';
    const b: Boneco = {
      j, p, cx: x * casa + casa / 2, cy: y * casa + casa / 2, olhando, anda,
      pose: { tipo, andando: andando && !venceu, amaldicoado }, emPe: true,
    };
    bonecos.push(b);
    porId.set(j.id, b);
  }
  // De cima para baixo: quem está mais embaixo fica na frente.
  bonecos.sort((a, b) => a.cy - b.cy);

  // --- No chão, por baixo de tudo que anda ----------------------------------
  if (v.fase === 'CONTAGEM') contagemVistaEm = agora;
  const destaque = v.fase === 'CONTAGEM' ? 1 : limitar(1 - (agora - contagemVistaEm) / DESTAQUE_SOME_MS);
  const meu = eu === null ? undefined : porId.get(eu);
  for (const b of bonecos) if (b.emPe && b.j.maldicao) auraDaMaldicao(ctx, b.cx, b.cy, casa, agora, calmo);
  if (meu && meu.pose.tipo !== 'morrendo') marcadorNoChao(ctx, meu.cx, meu.cy, casa, calmo ? 0 : agora, destaque);

  for (const it of v.itens) {
    const idade = idadeDoItem(it.x, it.y, it.tipo, agora);
    const tamanho = idade < POP_DO_ITEM_MS ? Math.max(0.2, pop(idade / POP_DO_ITEM_MS)) : 1;
    desenharItemNaArena(ctx, it.x * casa, it.y * casa, casa, it.tipo, calmo ? 1 : agora, escala, tamanho);
  }

  // Bombas no chão. A chutada desliza entre os quadros e deixa rastro.
  for (const b of v.bombas) {
    if (b.carregadaPor !== null || b.voo !== null) continue;
    const falta = Math.max(0, b.explodeNoPasso - passoDasBombas);
    let [bx, by] = posicaoDaBomba(b);
    const ja = bombasAntes.get(b.id);
    if (ja && !ja.voo && ja.carregadaPor === null && (ja.deslize || b.deslize)) {
      const [ax, ay] = posicaoDaBomba(ja);
      if (Math.abs(ax - bx) + Math.abs(ay - by) < 1.5) {
        bx = ax + (bx - ax) * alpha;
        by = ay + (by - ay) * alpha;
      }
    }
    const cx = bx * casa + casa / 2;
    const cy = by * casa + casa / 2;
    sombraDaBomba(ctx, cx, cy + casa * 0.34, casa);
    if (b.deslize && !calmo) {
      const [dx, dy] = DELTA[b.deslize.dir];
      rastroDaBomba(ctx, cx, cy + casa * 0.05, casa, dx, dy, agora);
    }
    const idade = idadeDaBomba(b.id, agora);
    desenharBomba(ctx, cx, cy + casa * 0.04, casa, falta, agora, { nasceuHa: idade.nasceuHa, pousouHa: idade.pousouHa, semente: b.id, congelada: parado }, escala);
  }

  desenharFogo(ctx, v.chamas, casa, passoAgora, agora, calmo, escala);

  // --- Bonecos --------------------------------------------------------------
  for (const b of bonecos) {
    desenharPersonagem(ctx, b.p, b.cx, b.cy, casa, b.olhando, b.anda, agora, b.pose);
    if (!b.emPe) continue;
    const topo = b.cy - casa * TOPO_DO_BONECO;
    if (b.pose.tipo === 'carregando') {
      // O ponto combinado com o boneco: é para onde as mãos dele sobem.
      const bomba = v.bombas.find((k) => k.carregadaPor === b.j.id);
      if (bomba) {
        desenharBomba(ctx, b.cx, b.cy - casa * 0.68, casa, Math.max(0, bomba.explodeNoPasso - v.passo), agora, { congelada: true, raio: 0.26, semente: bomba.id }, escala);
      }
    }
    if (b.j.protegidoAte > passoAgora) {
      bolha(ctx, b.cx, b.cy, casa, agora, limitar((b.j.protegidoAte - passoAgora) / PROTECAO_AO_VOLTAR), calmo);
    }
    if (b.j.maldicao) {
      const y = (b.pose.tipo === 'carregando' ? topo - casa * 0.3 : topo) - casa * FOLGA_DA_CAVEIRA;
      caveiraSobreACabeca(ctx, b.cx, y, casa, agora, b.j.maldicao.atePasso - passoAgora < 40, calmo);
    }
  }
  if (meu?.emPe && destaque > 0) setaDeVoce(ctx, meu.cx, meu.cy - casa * TOPO_DO_BONECO, casa, calmo ? 0 : agora, destaque);

  // --- No ar ----------------------------------------------------------------
  for (const b of v.bombas) {
    if (!b.voo) continue;
    const ja = bombasAntes.get(b.id);
    // O voo que emendou num quique continua do progresso anterior; o que acabou de começar parte do zero.
    const de = ja?.voo ? ja.voo.progresso : ja ? 0 : b.voo.progresso;
    const progresso = de + (b.voo.progresso - de) * alpha;
    const [bx, by, h] = posicaoNoAr(b.voo, progresso);
    const falta = Math.max(0, b.explodeNoPasso - v.passo);
    const giro = (progresso / UNIDADE) * 2.4 * (b.voo.dir === 'ESQUERDA' ? -1 : 1);
    // Saindo por um lado e entrando pelo outro, ela aparece dos dois lados por um instante.
    for (const [ox, oy] of [[0, 0], [-LARGURA, 0], [0, -ALTURA]] as const) {
      if ((ox !== 0 && bx <= LARGURA - 1) || (oy !== 0 && by <= ALTURA - 1)) continue;
      const px = (bx + ox) * casa + casa / 2;
      const py = (by + oy) * casa + casa / 2;
      sombraDaBomba(ctx, px, py + casa * 0.34, casa, h);
      desenharBomba(ctx, px, py + casa * 0.04 - h * casa, casa, falta, agora, { congelada: true, giro: calmo ? 0 : giro, semente: b.id }, escala);
    }
  }

  if (v.fase === 'JOGANDO') desenharQueda(ctx, casa, v.fechaNoPasso, passoAgora, escala);
  desenharEfeitosDoAr(ctx, casa, agora, escala);
  ctx.restore();
}

/** O item numa casa de lado `t` com o canto em (px, py). Exportado: o placar e as regras usam o mesmo desenho (`IconeDeItem`). */
export function desenharItem(ctx: CanvasRenderingContext2D, px: number, py: number, t: number, tipo: TipoItem, agora: number): void {
  desenharFicha(ctx, px, py, t, tipo, agora);
}

/** Segundos que faltam na fase, para o relógio do placar. */
export function segundosRestantes(v: MatchView): number {
  return Math.max(0, Math.ceil(((v.faseAtePasso - v.passo) * TICK_MS) / 1000));
}
