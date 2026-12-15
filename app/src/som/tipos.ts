/**
 * Os tipos que o resto do cliente enxerga do som. Ficam num arquivo à parte
 * para as receitas e a mesa não precisarem importar a fachada (`index.ts`).
 */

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
  | 'passou'
  | 'chute'
  | 'levantou'
  | 'arremesso'
  | 'quique'
  | 'pouso'
  | 'morte'
  | 'morri'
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
  /** Segundos de espera antes de soar: é como um som abre espaço para outro do mesmo quadro. */
  atraso?: number;
  /**
   * Qual versão do som, quando ele tem mais de uma: `alternar` (0 desligou,
   * 1 ligou), `pegou` (o item, ver `VARIANTE_DO_ITEM`), `explosao` (1 é a
   * réplica de uma corrente).
   */
  variante?: number;
}

export interface EstadoDoSom {
  mudo: boolean;
  /** De 0 a 1. */
  volume: number;
  /** Vibração no celular (bomba, morte). */
  vibracao: boolean;
}
