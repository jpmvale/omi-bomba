/**
 * O som do jogo: efeitos sintetizados no navegador (Web Audio), sem arquivo.
 *
 * Esta é a fronteira que o resto do cliente enxerga. Quem chama não sabe como
 * o som é feito; só diz o que aconteceu. Por dentro:
 *
 *   `sons.ts`    as receitas (o desenho de cada efeito)
 *   `mesa.ts`    quem entra e com que força (teto de vozes, antirrepetição)
 *   `barra.ts`   o barramento mestre (compressor, teto, volume)
 *   `quadro.ts`  do quadro da partida para a lista de sons (pura)
 *   `estado.ts`  mudo, volume e vibração, guardados no aparelho
 *
 * Aqui mora o que depende do navegador: o `AudioContext` (que só pode nascer
 * dentro de um gesto), a aba que some, o clique dos botões.
 */

import { useSyncExternalStore } from 'react';
import type { MatchView } from '@omi-bomba/rules';
import { criarBarra, ganhoDoVolume, type Barra } from './barra';
import { assinarSom, definirSom as definir, estadoDoSom as estado } from './estado';
import { FICHAS, criarMesa, type Mesa } from './mesa';
import { sonsDoQuadro, vibracaoDoQuadro } from './quadro';
import { prepararSons } from './sons';
import type { EstadoDoSom, NomeDoSom, OpcoesDoSom } from './tipos';

export type { EstadoDoSom, NomeDoSom, OpcoesDoSom } from './tipos';
export { sonsDoQuadro, type SomPedido } from './quadro';

// ---------------------------------------------------------------------------
// O motor
// ---------------------------------------------------------------------------

interface Motor {
  ctx: AudioContext;
  barra: Barra;
  mesa: Mesa;
}

let motor: Motor | null = null;
/** Já houve um gesto de verdade nesta página: antes dele o navegador não deixa soar nem vibrar. */
let houveGesto = false;
/**
 * `resume()` é assíncrono: entre o gesto e o contexto andar passam alguns
 * milissegundos, e o som do próprio clique que destravou cairia nesse vão.
 * Até este instante (relógio de parede) o som é agendado mesmo com o contexto
 * parado — ele soa assim que o contexto anda.
 */
let destravandoAte = 0;
let ligado = false;

const oculta = (): boolean => typeof document !== 'undefined' && document.visibilityState === 'hidden';

function criarMotor(): Motor | null {
  const Contexto: typeof AudioContext | undefined =
    globalThis.AudioContext ?? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Contexto) return null;
  try {
    const ctx = new Contexto({ latencyHint: 'interactive' });
    const barra = criarBarra(ctx);
    const e = estado();
    barra.volume.gain.value = e.mudo ? 0 : ganhoDoVolume(e.volume);
    prepararSons(ctx);
    return { ctx, barra, mesa: criarMesa(ctx, barra.entrada) };
  } catch {
    // Sem áudio (aparelho sem saída, limite de contextos): o jogo segue mudo.
    return null;
  }
}

/** O navegador conta este instante como gesto? Onde não dá para perguntar, confia em quem chamou. */
const gestoAtivo = (): boolean => navigator.userActivation?.isActive ?? true;

/**
 * Dentro de um gesto: cria o contexto (na primeira vez) e o põe para andar.
 * No iOS o contexto volta a parar sozinho (`interrupted`: ligação, Siri, aba
 * em segundo plano), então isto roda a cada gesto, não só no primeiro — o
 * caminho comum é uma comparação e sai.
 */
function destravar(): void {
  if (!gestoAtivo()) return;
  houveGesto = true;
  // Mudo não paga nada: nem o contexto nasce.
  if (estado().mudo || oculta()) return;
  if (!motor) motor = criarMotor();
  if (!motor || motor.ctx.state === 'running') return;
  destravandoAte = performance.now() + 400;
  motor.ctx.resume().then(
    () => {
      destravandoAte = 0;
    },
    () => {
      // Recusado (o navegador não contou como gesto): o próximo tenta de novo.
      destravandoAte = 0;
    },
  );
}

/** Dá para agendar som agora? */
function soando(): Motor | null {
  if (!motor || estado().mudo || oculta()) return null;
  if (motor.ctx.state !== 'running' && performance.now() >= destravandoAte) return null;
  return motor;
}

/** A aba sumiu ou voltou: escondida não soa (nem gasta bateria com o contexto andando). */
function aoMudarVisibilidade(): void {
  if (!motor) return;
  const { ctx, mesa } = motor;
  if (oculta()) {
    mesa.calar(ctx.currentTime);
    void ctx.suspend().catch(() => {});
  } else if (!estado().mudo && houveGesto) {
    // No iOS isto pode ser recusado fora de um gesto; aí o próximo toque retoma.
    void ctx.resume().catch(() => {});
  }
}

/** O jogador mexeu no som: o botão de mudo, ou um controle de volume. */
function aoMudarEstado(novo: EstadoDoSom, antigo: EstadoDoSom): void {
  if (novo.mudo && !antigo.mudo) {
    if (!motor) return;
    const { ctx, barra, mesa } = motor;
    mesa.calar(ctx.currentTime);
    barra.volume.gain.setTargetAtTime(0, ctx.currentTime, 0.01);
    // Espera o corte terminar e para o contexto: mudo não deixa a placa de som acordada.
    setTimeout(() => {
      if (estado().mudo) void ctx.suspend().catch(() => {});
    }, 120);
    return;
  }
  if (!novo.mudo && antigo.mudo) {
    // Quem desmuta está apertando um botão: é gesto, o contexto pode nascer aqui.
    if (houveGesto) destravar();
    if (motor) {
      const g = motor.barra.volume.gain;
      g.cancelScheduledValues(motor.ctx.currentTime);
      g.setValueAtTime(ganhoDoVolume(novo.volume), motor.ctx.currentTime);
    }
    // A confirmação de que o som voltou — e de quão alto ele está.
    tocar('alternar', { variante: 1 });
    return;
  }
  if (motor && !novo.mudo && novo.volume !== antigo.volume) {
    motor.barra.volume.gain.setTargetAtTime(ganhoDoVolume(novo.volume), motor.ctx.currentTime, 0.015);
  }
}

// ---------------------------------------------------------------------------
// Os botões
// ---------------------------------------------------------------------------

const ehNome = (nome: string): nome is NomeDoSom => Object.hasOwn(FICHAS, nome);

/**
 * O som de um clique na página: todo botão toca `clique`; `data-som` (no botão
 * ou em quem o contém) troca o som ou, com `nenhum`, cala. Botão desabilitado
 * não toca. Devolve `null` quando não é para soar nada.
 *
 * `alternar` sabe para que lado vai: o botão ainda mostra o estado ANTERIOR ao
 * clique (`aria-pressed`/`aria-checked`), então ligado vira "desligou". Numa
 * escolha de um entre vários (rádio, segmentado) apertar o que já está
 * escolhido não muda nada, e o som é só o do clique.
 */
export function somDoClique(alvo: EventTarget | null): { nome: NomeDoSom; variante?: number } | null {
  if (!(alvo instanceof Element)) return null;
  const botao = alvo.closest('button, [role="button"], [role="radio"], [role="switch"], [role="tab"]');
  if (!botao) return null;
  if ((botao as HTMLButtonElement).disabled || botao.getAttribute('aria-disabled') === 'true') return null;
  const pedido = botao.closest('[data-som]')?.getAttribute('data-som') ?? 'clique';
  if (pedido === 'nenhum') return null;
  const nome = ehNome(pedido) ? pedido : 'clique';
  if (nome !== 'alternar') return { nome };
  const marcado = (botao.getAttribute('aria-pressed') ?? botao.getAttribute('aria-checked')) === 'true';
  if (!marcado) return { nome, variante: 1 };
  const papel = botao.getAttribute('role');
  const umEntreVarios =
    papel === 'radio' || papel === 'tab' || (botao.parentElement?.querySelectorAll(':scope > [aria-pressed]').length ?? 0) > 1;
  return umEntreVarios ? { nome: 'clique' } : { nome, variante: 0 };
}

/**
 * No `click`, e não no `pointerdown`: é o que vale como ativação no toque e no
 * teclado, não dispara em rolagem e vem uma vez só por aperto. Na captura,
 * para soar antes de a tela trocar o botão de lugar (ou sumir com ele).
 */
function aoClicar(e: MouseEvent): void {
  destravar();
  if (!soando()) return;
  const som = somDoClique(e.target);
  if (som) tocar(som.nome, som.variante === undefined ? undefined : { variante: som.variante });
}

/** Chamada uma vez, em `main.tsx`: destrava o áudio no primeiro gesto e liga o som dos botões. */
export function ligarSom(): void {
  if (ligado || typeof document === 'undefined') return;
  ligado = true;
  const opcoes = { capture: true, passive: true } as const;
  // Os eventos que os navegadores contam como gesto (o iOS não conta `touchstart` nem `pointerdown` de dedo).
  for (const tipo of ['pointerup', 'touchend', 'mousedown', 'keydown'] as const) document.addEventListener(tipo, destravar, opcoes);
  document.addEventListener('click', aoClicar, opcoes);
  document.addEventListener('visibilitychange', aoMudarVisibilidade);
  // Volta do cache de página (o "voltar" do celular): o contexto pode ter parado sem aviso.
  window.addEventListener('pageshow', aoMudarVisibilidade);
  assinarSom(aoMudarEstado);
}

// ---------------------------------------------------------------------------
// Tocar
// ---------------------------------------------------------------------------

export function tocar(nome: NomeDoSom, opcoes?: OpcoesDoSom): void {
  const m = soando();
  if (!m || !ehNome(nome)) return;
  m.mesa.tocar(nome, opcoes, m.ctx.currentTime + Math.max(0, opcoes?.atraso ?? 0));
}

/** Vibração curta no celular; calada se o aparelho não tem ou o jogador desligou. */
export function vibrar(padrao: number | number[]): void {
  // Antes de um gesto o navegador recusa (e reclama no console).
  if (!houveGesto || !estado().vibracao || oculta()) return;
  try {
    if (typeof navigator.vibrate === 'function') navigator.vibrate(padrao);
  } catch {
    // Aparelho ou política que não deixa: sem vibração, sem drama.
  }
}

/**
 * O que já soou. A tela passa o quadro que ELA tem como anterior, mas o
 * retrato da sala (`room:state`) atualiza a arena sem passar por aqui — e no
 * passo em que a partida acaba ele chega ANTES do quadro, com o mesmo passo.
 * Confiando só na tela, o último quadro pareceria repetido e a explosão final
 * e a fanfarra ficariam mudas. Com memória própria, repetido é o que já soou.
 */
let soou: { matchId: string; passo: number; endReason: MatchView['endReason']; view: MatchView } | null = null;
/** A última grade conhecida (o servidor só a manda no quadro em que muda). */
let gradeSabida: { matchId: string; versao: number; grade: string } | null = null;

/** Esquece a partida anterior. Só os testes precisam: partida nova tem outro `matchId`. */
export function esquecerQuadros(): void {
  soou = null;
  gradeSabida = null;
}

/**
 * Os sons de um quadro da partida: o que os `eventos` dele pedem, mais o que
 * só se vê comparando com o quadro anterior (fase que mudou, arena fechando).
 * Chamada a cada `game:frame`, ANTES de o quadro virar o atual. Pode ser
 * chamada também com a partida de um `room:state`: o que já soou não repete.
 */
export function somDoQuadro(v: MatchView, anterior: MatchView | null, eu: string | null): void {
  const meu = soou !== null && soou.matchId === v.matchId ? soou : null;
  if (meu && (v.passo < meu.passo || (v.passo === meu.passo && v.endReason === meu.endReason))) return;

  // A base da comparação: o mais recente entre o que já soou e o que a tela tinha.
  const daTela = anterior !== null && anterior.matchId === v.matchId && anterior.passo < v.passo ? anterior : null;
  const base = daTela && (!meu || daTela.passo > meu.passo) ? daTela : (meu?.view ?? null);

  // As grades dos dois lados, de onde der para saber.
  const sabida = gradeSabida !== null && gradeSabida.matchId === v.matchId ? gradeSabida : null;
  const gradeDe = (q: MatchView | null): string | undefined =>
    q === null ? undefined : (q.grade ?? (sabida !== null && sabida.versao === q.gradeVersao ? sabida.grade : undefined));
  const grade = gradeDe(v) ?? (anterior !== null && anterior.matchId === v.matchId && anterior.gradeVersao === v.gradeVersao ? anterior.grade : undefined);
  const gradeDaBase = gradeDe(base);

  soou = { matchId: v.matchId, passo: v.passo, endReason: v.endReason, view: v };
  if (grade !== undefined && (sabida === null || sabida.versao !== v.gradeVersao)) {
    gradeSabida = { matchId: v.matchId, versao: v.gradeVersao, grade };
  }

  const m = soando();
  if (m) {
    const agora = m.ctx.currentTime;
    for (const s of sonsDoQuadro(v, base, eu, gradeDaBase, grade)) m.mesa.tocar(s.nome, s, agora + (s.atraso ?? 0));
  }
  if (v.eventos.length > 0 && houveGesto && estado().vibracao && !(meu !== null && meu.passo === v.passo)) {
    const padrao = vibracaoDoQuadro(v, eu);
    if (padrao !== null) vibrar(padrao);
  }
}

// ---------------------------------------------------------------------------
// O estado
// ---------------------------------------------------------------------------

export const estadoDoSom = (): EstadoDoSom => estado();

export function definirSom(parcial: Partial<EstadoDoSom>): void {
  definir(parcial);
}

/** O estado do som para um componente React (o botão de mudo). */
export function useSom(): EstadoDoSom {
  return useSyncExternalStore(assinarSom, estado, estado);
}
