import { useEffect, useRef } from 'react';
import type { TipoItem } from '@omi-bomba/rules';
import { desenharItem } from '../jogo/desenho';

/** O item como aparece na arena, para o placar e as regras: o mesmo desenho, nada de emoji. */
export function IconeDeItem({ tipo, tamanho = 20 }: { tipo: TipoItem; tamanho?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = Math.round(tamanho * dpr);
    c.height = Math.round(tamanho * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, tamanho, tamanho);
    desenharItem(ctx, 0, 0, tamanho, tipo, 0);
  }, [tipo, tamanho]);
  return <canvas ref={ref} aria-hidden style={{ width: tamanho, height: tamanho, flex: `0 0 ${tamanho}px` }} />;
}
