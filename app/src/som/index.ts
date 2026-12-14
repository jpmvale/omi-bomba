/**
 * O som do jogo: efeitos sintetizados no navegador (Web Audio), sem arquivo.
 *
 * Esta é a fronteira que o resto do cliente enxerga. Quem chama não sabe como
 * o som é feito; só diz o que aconteceu.
 */

import type { MatchView } from '@omi-bomba/rules';

/** Os sons que as telas podem pedir pelo nome. A lista só cresce: nome publicado não some. */
export type NomeDoSom =
  | 'clique'
  | 'alternar'
  | 'entrou'
  | 'saiu'
  | 'pronto'
  | 'chat'
  | 'erro'
  | 'aviso'
  | 'contagem'
  | 'vai'
  | 'bomba'
  | 'explosao'
  | 'caixa'
  | 'pegou'
  | 'caveira'
  | 'chute'
  | 'levantou'
  | 'arremesso'
  | 'morte'
  | 'voltou'
  | 'fechando'
  | 'bloco'
  | 'venceuRodada'
  | 'perdeuRodada'
  | 'empate'
  | 'venceuPartida'
  | 'perdeuPartida';

export interface OpcoesDoSom {
  /** De -1 (esquerda) a 1 (direita). */
  pan?: number;
  /** De 0 a 1, multiplicado pelo volume geral. */
  volume?: number;
}

export interface EstadoDoSom {
  mudo: boolean;
  /** De 0 a 1. */
  volume: number;
  /** Vibração no celular (bomba, morte). */
  vibracao: boolean;
}

/** Chamada uma vez, em `main.tsx`: destrava o áudio no primeiro gesto e liga o som dos botões. */
export function ligarSom(): void {}

export function tocar(_nome: NomeDoSom, _opcoes?: OpcoesDoSom): void {}

/**
 * Os sons de um quadro da partida: o que os `eventos` dele pedem, mais o que
 * só se vê comparando com o quadro anterior (fase que mudou, arena fechando).
 * Chamada a cada `game:frame`, ANTES de o quadro virar o atual.
 */
export function somDoQuadro(_v: MatchView, _anterior: MatchView | null, _eu: string | null): void {}

/** Vibração curta no celular; calada se o aparelho não tem ou o jogador desligou. */
export function vibrar(_padrao: number | number[]): void {}

export function estadoDoSom(): EstadoDoSom {
  return { mudo: false, volume: 0.7, vibracao: true };
}

export function definirSom(_parcial: Partial<EstadoDoSom>): void {}

/** O estado do som para um componente React (o botão de mudo). */
export function useSom(): EstadoDoSom {
  return estadoDoSom();
}
