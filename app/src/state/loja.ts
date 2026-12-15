/**
 * O estado do cliente: uma loja mínima, sem biblioteca.
 *
 * O servidor manda o retrato da sala inteiro a cada mudança, então quase tudo
 * aqui é "o último retrato que chegou". O cliente nunca decide regra. Os
 * quadros da arena, que chegam 20 por segundo, ficam fora daqui: `jogo/arena.ts`.
 */

import { useSyncExternalStore } from 'react';
import type { ChatMessage, RoomView } from '@omi-bomba/protocol';
import type { EstadoConexao } from '../net/socket';

export interface Aviso {
  id: number;
  texto: string;
  tipo: 'info' | 'erro' | 'ponto';
  /** Já venceu e está tocando a animação de saída: some logo em seguida. */
  saindo?: boolean;
}

export interface Estado {
  tela: 'home' | 'sala';
  eu: string | null;
  codigo: string | null;
  conexao: EstadoConexao;
  sala: RoomView | null;
  chat: ChatMessage[];
  /** Mensagens chegadas com o chat fechado. */
  naoLidas: number;
  avisos: Aviso[];
}

let estado: Estado = {
  tela: 'home',
  eu: null,
  codigo: null,
  conexao: 'CONECTADO',
  sala: null,
  chat: [],
  naoLidas: 0,
  avisos: [],
};

const ouvintes = new Set<() => void>();

export function definir(parcial: Partial<Estado>): void {
  estado = { ...estado, ...parcial };
  for (const o of ouvintes) o();
}

export const ler = (): Estado => estado;

export function useEstado(): Estado {
  return useSyncExternalStore(
    (o) => { ouvintes.add(o); return () => ouvintes.delete(o); },
    () => estado,
  );
}

/** Quantos avisos cabem na pilha: o quarto empurra o mais velho para fora. */
export const PILHA_DE_AVISOS = 3;
/** Igual à duração de `aviso-sai` em `componentes.css` (`--d-2`). */
const SAIDA_MS = 200;

let proximoAviso = 1;

const tirar = (id: number): void => definir({ avisos: estado.avisos.filter((a) => a.id !== id) });

/** Marca o aviso como saindo (a animação toca) e o remove quando ela acaba. */
function dispensar(id: number): void {
  if (!estado.avisos.some((a) => a.id === id && !a.saindo)) return;
  definir({ avisos: estado.avisos.map((a) => (a.id === id ? { ...a, saindo: true } : a)) });
  setTimeout(() => tirar(id), SAIDA_MS);
}

function empurrar(texto: string, tipo: Aviso['tipo'], ms: number): void {
  // O mesmo aviso duas vezes seguidas (dois cliques em "copiar") não empilha.
  const ultimo = estado.avisos[estado.avisos.length - 1];
  if (ultimo && !ultimo.saindo && ultimo.texto === texto && ultimo.tipo === tipo) return;
  const id = proximoAviso++;
  definir({ avisos: [...estado.avisos, { id, texto, tipo }] });
  // Pilha cheia: os mais velhos saem já, com a mesma animação.
  const vivos = estado.avisos.filter((a) => !a.saindo);
  for (const velho of vivos.slice(0, Math.max(0, vivos.length - PILHA_DE_AVISOS))) dispensar(velho.id);
  setTimeout(() => dispensar(id), ms);
}

export const avisar = (texto: string): void => empurrar(texto, 'info', 3_000);
export const errar = (texto: string): void => empurrar(texto, 'erro', 4_000);
export const pontuou = (texto: string): void => empurrar(texto, 'ponto', 3_200);
