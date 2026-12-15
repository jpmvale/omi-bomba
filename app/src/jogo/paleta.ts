/**
 * As cores da arena, num lugar só.
 *
 * A arena é um diorama de brinquedo à noite: o cenário inteiro mora nos azuis
 * frios (chão índigo, pedra azulada) para que tudo que é QUENTE salte — o
 * fogo, as caixas de madeira, os itens — e para que os oito personagens, que
 * são saturados e claros, fiquem todos acima do chão em valor. O verde de
 * antes sumia com o Musgo; um chão claro sumiria com a Faísca e com o fogo.
 */

export const COR = {
  /** O contorno escuro de tudo que é objeto. */
  contorno: '#10142b',
  /** O que aparece atrás da arena quando a tela treme. */
  fundo: '#0b0f1f',

  chaoA: '#2b3562',
  chaoB: '#303b6c',
  chaoJunta: '#232b52',
  chaoLuz: '#3a4680',
  chaoPinta: '#222a50',

  bordaTopo: '#5a659f',
  bordaLuz: '#7682bd',
  bordaFrente: '#39427a',
  bordaJunta: '#4a548c',

  pilarTopo: '#8b97d0',
  pilarLuz: '#aab5e6',
  pilarFrente: '#4c5795',
  pilarSombra: '#3d477f',

  caixaTopo: '#eeb25c',
  caixaLuz: '#ffd58a',
  caixaTabua: '#c98838',
  caixaFrente: '#a9692b',
  caixaFrenteSombra: '#8a5220',
  caixaContorno: '#3a2010',

  fechadoTopo: '#e2536b',
  fechadoLuz: '#ff8b98',
  fechadoFrente: '#9a2d4b',
  fechadoMarca: '#b93a57',
  fechadoContorno: '#330c1d',

  bomba: '#1a1f38',
  bombaLuz: '#56618f',
  bombaBrilho: '#e9eeff',
  bombaQuente: '#ff3b2f',
  bombaAnel: '#9aa3c7',
  pavio: '#c9a36a',
  pavioFrio: '#8fd8ff',

  fogoBorda: '#ff4d2e',
  fogoMeio: '#ff8a1f',
  fogoClaro: '#ffd34d',
  fogoNucleo: '#fff7d6',

  fumaca: '#8089b8',
  poeira: '#c9cfee',
  cinza: '#3a3f5c',
  branco: '#ffffff',

  perigo: '#ff4d2e',
  perigoClaro: '#ffb199',

  escudo: '#8fe6ff',
  maldicao: '#b46bff',
  maldicaoEscura: '#2a1440',
  osso: '#f3ecff',
  mal: '#7dff6b',

  voce: '#ffffff',
} as const;

/** O miolo de cada ficha de item: a cor é metade do reconhecimento a 24 px. */
export const COR_DO_ITEM = {
  FOGO: { face: '#ff5a36', luz: '#ff9a6b', sombra: '#b8301a' },
  BOMBA: { face: '#ffc93c', luz: '#ffe58a', sombra: '#c48a12' },
  VELOCIDADE: { face: '#2fa8ff', luz: '#8fd6ff', sombra: '#1668c4' },
  CHUTE: { face: '#34c98a', luz: '#8df0c0', sombra: '#178a5a' },
  LUVA: { face: '#ff7ac0', luz: '#ffc0e2', sombra: '#c43f8a' },
  CAVEIRA: { face: '#3a1d5c', luz: '#7a45b8', sombra: '#1c0c30' },
} as const;

/** Confete do vencedor: as cores da marca e duas frias para não virar só fogo. */
export const CONFETE = ['#ffd34d', '#ff8a1f', '#ff4d2e', '#8fd8ff', '#ffffff', '#ff7ac0'] as const;
