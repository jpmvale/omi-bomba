/**
 * O que o jogador escolheu sobre o som: mudo, volume e vibração.
 *
 * Fica no `localStorage` (a escolha de calar o jogo no ônibus tem de valer na
 * volta) e avisa quem assinou — o botão de mudo e o motor de áudio.
 */

import type { EstadoDoSom } from './tipos';

const CHAVE = 'omi-bomba:som';

/** 0,8 de volume (−4 dB): a explosão com o pico em −6 dBFS — presente sem assustar —, e folga para quem quer mais. */
export const ESTADO_PADRAO: EstadoDoSom = { mudo: false, volume: 0.8, vibracao: true };

/** O que veio do armazenamento pode ser qualquer coisa: só passa o que tem a forma certa. */
export function lerEstado(texto: string | null): EstadoDoSom {
  if (!texto) return ESTADO_PADRAO;
  try {
    const cru: unknown = JSON.parse(texto);
    if (typeof cru !== 'object' || cru === null) return ESTADO_PADRAO;
    const { mudo, volume, vibracao } = cru as Record<string, unknown>;
    return {
      mudo: typeof mudo === 'boolean' ? mudo : ESTADO_PADRAO.mudo,
      volume: typeof volume === 'number' && Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : ESTADO_PADRAO.volume,
      vibracao: typeof vibracao === 'boolean' ? vibracao : ESTADO_PADRAO.vibracao,
    };
  } catch {
    return ESTADO_PADRAO;
  }
}

function carregar(): EstadoDoSom {
  try {
    return lerEstado(globalThis.localStorage?.getItem(CHAVE) ?? null);
  } catch {
    // Modo privado, armazenamento bloqueado: o som funciona, só não lembra.
    return ESTADO_PADRAO;
  }
}

let estado: EstadoDoSom = carregar();
const ouvintes = new Set<(novo: EstadoDoSom, antigo: EstadoDoSom) => void>();

export const estadoDoSom = (): EstadoDoSom => estado;

/** Muda o que foi pedido, guarda e avisa. Pedido que não muda nada não avisa ninguém. */
export function definirSom(parcial: Partial<EstadoDoSom>): void {
  const novo = lerEstado(JSON.stringify({ ...estado, ...parcial }));
  if (novo.mudo === estado.mudo && novo.volume === estado.volume && novo.vibracao === estado.vibracao) return;
  const antigo = estado;
  estado = novo;
  try {
    globalThis.localStorage?.setItem(CHAVE, JSON.stringify(novo));
  } catch {
    // Sem armazenamento a escolha vale até fechar a aba.
  }
  for (const o of [...ouvintes]) o(novo, antigo);
}

export function assinarSom(ouvinte: (novo: EstadoDoSom, antigo: EstadoDoSom) => void): () => void {
  ouvintes.add(ouvinte);
  return () => {
    ouvintes.delete(ouvinte);
  };
}
