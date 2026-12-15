import { useSyncExternalStore } from 'react';

/**
 * Uma consulta de mídia como estado do React. Só para o que o CSS não resolve
 * sozinho: o tamanho de um `<Retrato>`, que é desenhado em canvas e precisa
 * do número em pixels.
 */
export function useMidia(consulta: string): boolean {
  return useSyncExternalStore(
    (avisar) => {
      const m = matchMedia(consulta);
      m.addEventListener('change', avisar);
      return () => m.removeEventListener('change', avisar);
    },
    () => matchMedia(consulta).matches,
    () => false,
  );
}
