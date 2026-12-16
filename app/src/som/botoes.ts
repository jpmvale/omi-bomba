/**
 * O som dos botões: que som um clique na página pede.
 *
 * Fica à parte do motor e só olha o que precisa do alvo do clique (`closest`,
 * atributos), para ser testável sem navegador.
 */

import { FICHAS } from './mesa';
import type { NomeDoSom } from './tipos';

/** O pedaço de `Element` que a decisão usa. */
export interface AlvoDoClique {
  closest(seletor: string): AlvoDoClique | null;
  getAttribute(nome: string): string | null;
  querySelectorAll(seletor: string): { length: number };
  parentElement: AlvoDoClique | null;
  disabled?: boolean;
}

/** O que conta como botão: o elemento, e os papéis que as telas usam em escolhas. */
export const SELETOR_DE_BOTAO = 'button, [role="button"], [role="radio"], [role="switch"], [role="tab"]';

/** `hasOwnProperty` e não `in`: `data-som="toString"` não é som. (E não `Object.hasOwn`, que Safari antigo não tem.) */
export const ehNomeDoSom = (nome: string): nome is NomeDoSom => Object.prototype.hasOwnProperty.call(FICHAS, nome);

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
export function somDoClique(alvo: unknown): { nome: NomeDoSom; variante?: number } | null {
  // O alvo pode ser um nó de texto ou o próprio documento: sem `closest`, não é botão.
  if (typeof (alvo as AlvoDoClique | null)?.closest !== 'function') return null;
  const botao = (alvo as AlvoDoClique).closest(SELETOR_DE_BOTAO);
  if (!botao) return null;
  if (botao.disabled === true || botao.getAttribute('aria-disabled') === 'true') return null;
  const pedido = botao.closest('[data-som]')?.getAttribute('data-som') ?? 'clique';
  if (pedido === 'nenhum') return null;
  const nome = ehNomeDoSom(pedido) ? pedido : 'clique';
  if (nome !== 'alternar') return { nome };
  const marcado = (botao.getAttribute('aria-pressed') ?? botao.getAttribute('aria-checked')) === 'true';
  if (!marcado) return { nome, variante: 1 };
  const papel = botao.getAttribute('role');
  const umEntreVarios =
    papel === 'radio' || papel === 'tab' || (botao.parentElement?.querySelectorAll(':scope > [aria-pressed]').length ?? 0) > 1;
  return umEntreVarios ? { nome: 'clique' } : { nome, variante: 0 };
}
