import type { ReactNode } from 'react';

/**
 * Os ícones da interface: desenho nosso, traço redondo de 2 px numa grade de
 * 24, pintados com `currentColor` — herdam a cor do texto de onde estão.
 * Nada de emoji: emoji muda de cara em cada aparelho e não obedece ao tema.
 *
 * São sempre enfeite (`aria-hidden`): quem dá nome ao botão é o `aria-label`
 * ou o texto ao lado.
 */
const DESENHOS = {
  fechar: <path d="M6 6l12 12M18 6L6 18" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  mais: <path d="M12 5v14M5 12h14" />,
  ajuda: <><circle cx="12" cy="12" r="9" /><path d="M9.6 9.3a2.5 2.5 0 1 1 3.6 2.3c-.8.5-1.2 1-1.2 1.9" /><path d="M12 17h.01" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5.5M12 7.5h.01" /></>,
  alerta: <><path d="M12 4l9 15.5H3L12 4z" /><path d="M12 10v4.5M12 17h.01" /></>,
  copiar: <><rect x="9" y="9" width="11" height="11" rx="2.5" /><path d="M15 9V6.5A2.5 2.5 0 0 0 12.5 4h-6A2.5 2.5 0 0 0 4 6.5v6A2.5 2.5 0 0 0 6.5 15H9" /></>,
  compartilhar: <><path d="M12 15V4M8 7.5L12 4l4 3.5" /><path d="M6 11.5v6A2.5 2.5 0 0 0 8.5 20h7a2.5 2.5 0 0 0 2.5-2.5v-6" /></>,
  sair: <><path d="M14 4.5h3.5A2.5 2.5 0 0 1 20 7v10a2.5 2.5 0 0 1-2.5 2.5H14" /><path d="M10 8l-4 4 4 4M6 12h9" /></>,
  enviar: <path d="M4.5 12L20 4.5l-4.5 15-3.5-6.5L4.5 12zM12 13l8-8.5" />,
  chat: <path d="M5 5.5h14A1.5 1.5 0 0 1 20.5 7v8a1.5 1.5 0 0 1-1.5 1.5h-7L7.5 20v-3.5H5A1.5 1.5 0 0 1 3.5 15V7A1.5 1.5 0 0 1 5 5.5z" />,
  silenciar: <><path d="M5 5.5h14A1.5 1.5 0 0 1 20.5 7v8a1.5 1.5 0 0 1-1.5 1.5h-7L7.5 20v-3.5H5A1.5 1.5 0 0 1 3.5 15V7A1.5 1.5 0 0 1 5 5.5z" /><path d="M9.5 8.5l5 5M14.5 8.5l-5 5" /></>,
  olho: <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="2.8" /></>,
  coroa: <path d="M4 17.5h16M4.5 14.5L3.5 7l4.7 3.6L12 5l3.8 5.6L20.5 7l-1 7.5h-15z" />,
  robo: <><rect x="4.5" y="8" width="15" height="11" rx="3" /><path d="M12 8V4.5M9.5 13h.01M14.5 13h.01M10 16h4" /><circle cx="12" cy="3.8" r="0.9" /></>,
  reticencias: <path d="M6 12h.01M12 12h.01M18 12h.01" strokeWidth="3" />,
  trocar: <><path d="M4 9h13l-3.5-3.5M20 15H7l3.5 3.5" /></>,
  trofeu: <><path d="M8 4.5h8v5a4 4 0 0 1-8 0v-5z" /><path d="M8 6.5H5a3 3 0 0 0 3 3.6M16 6.5h3a3 3 0 0 1-3 3.6M12 13.5V17M8.5 19.5h7M10 17h4" /></>,
  relogio: <><circle cx="12" cy="12.5" r="8" /><path d="M12 8.5v4l2.5 2M9.5 2.5h5" /></>,
  semSinal: <><path d="M4 4l16 16" /><path d="M8.6 15.6a5 5 0 0 1 5.6-1M5.2 12a9.5 9.5 0 0 1 3.5-2.2M12.4 8.6A9.6 9.6 0 0 1 18.8 12M12 19h.01" /></>,
  fantasma: <><path d="M5.5 20V11a6.5 6.5 0 0 1 13 0v9l-2.2-1.8-2.1 1.8-2.2-1.8-2.2 1.8-2.1-1.8L5.5 20z" /><path d="M9.5 11h.01M14.5 11h.01" strokeWidth="2.6" /></>,
  seta: <path d="M5 12h14M13 6l6 6-6 6" />,
  girar: <path d="M19.5 12a7.5 7.5 0 1 1-2.6-5.700M19.500 4v4.500H15" />,
  caixa: <><rect x="4.5" y="4.500" width="15" height="15" rx="2.500" /><path d="M4.500 9.500h15M4.500 14.500h15M9.500 4.500v15M14.500 4.500v15" /></>,
  pessoas: <><circle cx="9" cy="9" r="3" /><path d="M3.500 18.500a5.500 5.500 0 0 1 11 0" /><circle cx="16.500" cy="8" r="2.500" /><path d="M16 13.200a4.800 4.800 0 0 1 4.800 4.800" /></>,
  toque: <><path d="M9.500 11.500V5.800a1.800 1.800 0 0 1 3.600 0v5.200" /><path d="M13.100 10.500a1.700 1.700 0 0 1 3.400 0v1a1.700 1.700 0 0 1 3.300.500v3A6.500 6.500 0 0 1 13.300 21.500h-.800a6 6 0 0 1-5-2.700l-3-4.600a1.700 1.700 0 0 1 2.700-2l2.300 2.500" /></>,
  teclado: <><rect x="3" y="6.500" width="18" height="11" rx="2.500" /><path d="M7 10.500h.010M10.300 10.500h.010M13.700 10.500h.010M17 10.500h.010M8 14h8" /></>,
  bloco: <><path d="M12 3v6M9 6.500L12 9.500l3-3" /><rect x="5.500" y="12.500" width="13" height="8" rx="2" /></>,
  link: <><path d="M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.300l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.700l1-1" /></>,
  expulsar: <><circle cx="10" cy="8" r="3.5" /><path d="M3.5 19.500a6.5 6.5 0 0 1 11-4.700M16 15.500l5 5M21 15.500l-5 5" /></>,
  // --- A tela da partida.
  menu: <path d="M4.5 7h15M4.5 12h15M4.5 17h15" />,
  som: <><path d="M4 9.5h3l4.5-4v13l-4.5-4H4a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1z" /><path d="M15.500 9.200a4 4 0 0 1 0 5.600M18.300 6.600a7.600 7.600 0 0 1 0 10.800" /></>,
  somMudo: <><path d="M4 9.500h3l4.500-4v13l-4.500-4H4a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1z" /><path d="M16 9.500l5 5M21 9.500l-5 5" /></>,
  vibrar: <><rect x="8" y="4" width="8" height="16" rx="2" /><path d="M4.500 9v6M19.500 9v6M2 10.500v3M22 10.500v3" /></>,
  telaCheia: <path d="M4.500 9.500v-5h5M19.500 9.500v-5h-5M4.500 14.500v5h5M19.500 14.500v5h-5" />,
  telaNormal: <path d="M9.500 4.500v5h-5M14.500 4.500v5h5M9.500 19.500v-5h-5M14.500 19.500v-5h5" />,
  pausa: <path d="M9 6v12M15 6v12" strokeWidth="3" />,
  estouro: <path d="M12 2.500l2.200 5.300 5.300-2.300-2.300 5.300 5.300 2.200-5.300 2.200 2.300 5.300-5.300-2.300-2.200 5.300-2.200-5.300-5.300 2.300 2.300-5.300L2.500 13l5.300-2.200-2.300-5.300 5.300 2.300z" fill="currentColor" strokeWidth="1.2" />,
} satisfies Record<string, ReactNode>;

export type NomeDoIcone = keyof typeof DESENHOS;

export function Icone({ nome, tamanho = 20, className }: { nome: NomeDoIcone; tamanho?: number; className?: string }) {
  return (
    <svg
      className={className}
      width={tamanho}
      height={tamanho}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
    >
      {DESENHOS[nome]}
    </svg>
  );
}
