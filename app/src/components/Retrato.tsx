import { useEffect, useRef } from 'react';
import type { Personagem } from '@omi-bomba/protocol';
import type { Dir } from '@omi-bomba/rules';
import { desenharPersonagem, type Pose } from '../jogo/personagens';

/**
 * O personagem num quadradinho. Usado no lobby, no placar e no chat.
 * `animado` dá vida a ele (respira, pisca) — para os retratos grandes, não
 * para os trinta pequenos de uma lista. `pose` e `olhando` escolhem como aparece.
 */
export function Retrato({
  personagem, tamanho = 36, apagado = false,
}: {
  personagem: Personagem;
  tamanho?: number;
  apagado?: boolean;
  animado?: boolean;
  pose?: Pose['tipo'];
  olhando?: Dir;
}) {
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
    desenharPersonagem(ctx, personagem, tamanho / 2, tamanho / 2 + tamanho * 0.04, tamanho * 1.05, 'BAIXO', 0, 0);
  }, [personagem, tamanho]);
  return (
    <canvas
      ref={ref}
      aria-hidden
      style={{ width: tamanho, height: tamanho, flex: `0 0 ${tamanho}px`, opacity: apagado ? 0.35 : 1, filter: apagado ? 'grayscale(1)' : undefined }}
    />
  );
}
