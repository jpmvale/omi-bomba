import { useEffect, useRef } from 'react';
import type { Personagem } from '@omi-bomba/protocol';
import type { Dir } from '@omi-bomba/rules';
import { desenharPersonagem, type Pose } from '../jogo/personagens';

/**
 * Quanto do quadrado o boneco ocupa. Ele vai de 0,78 casa acima do centro
 * (a ponta do traço da cabeça) a 0,46 abaixo (a sombra): 1,24 casa de altura.
 * Comemorando ele pula e levanta os braços, e precisa de mais teto.
 */
const CASAS_POR_QUADRO = 1.27;
const CASAS_PULANDO = 1.46;
const TOPO = 0.79;
const TOPO_PULANDO = 0.97;

/** Parado, a morte aparece no meio: chamuscado, de olho em X. */
const MORTE_PARADA = 0.4;
const MORTE_MS = 1000;
const PAUSA_DA_MORTE_MS = 900;

/**
 * O personagem num quadradinho. Usado no lobby, no placar e no chat.
 * `animado` dá vida a ele (respira, pisca, o traço da cabeça se mexe) — para
 * os retratos grandes, não para os trinta pequenos de uma lista. `pose` e
 * `olhando` escolhem como aparece.
 */
export function Retrato({
  personagem, tamanho = 36, apagado = false, animado = false, pose = 'normal', olhando = 'BAIXO',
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

    const alto = pose === 'vitoria' || pose === 'carregando';
    const t = tamanho / (alto ? CASAS_PULANDO : CASAS_POR_QUADRO);
    const cy = tamanho * 0.012 + t * (alto ? TOPO_PULANDO : TOPO);

    const pintar = (tempo: number): void => {
      // A densidade é lida a cada pintura: a janela pode ter mudado de monitor.
      const dpr = window.devicePixelRatio || 1;
      const lado = Math.round(tamanho * dpr);
      if (c.width !== lado || c.height !== lado) {
        c.width = lado;
        c.height = lado;
      }
      ctx.setTransform(lado / tamanho, 0, 0, lado / tamanho, 0, 0);
      ctx.clearRect(0, 0, tamanho, tamanho);
      const como: Pose = { tipo: pose };
      if (pose === 'morrendo') {
        como.progresso = tempo === 0 ? MORTE_PARADA : Math.min(1, (tempo % (MORTE_MS + PAUSA_DA_MORTE_MS)) / MORTE_MS) * 0.97;
      }
      desenharPersonagem(ctx, personagem, tamanho / 2, cy, t, olhando, 0, tempo, como);
    };

    const calmo = window.matchMedia('(prefers-reduced-motion: reduce)');
    let quadro = 0;
    let naTela = true;
    const girar = (agora: number): void => {
      pintar(agora);
      quadro = requestAnimationFrame(girar);
    };
    // Um só lugar decide se o laço roda: animado, à vista, aba aberta e sem pedido de calma.
    const acertar = (): void => {
      cancelAnimationFrame(quadro);
      quadro = 0;
      if (animado && naTela && !document.hidden && !calmo.matches) quadro = requestAnimationFrame(girar);
      else pintar(0);
    };
    acertar();

    // Trocar de monitor (ou dar zoom) muda a densidade: redesenha para não borrar.
    // A consulta vale para UMA densidade, então é refeita a cada mudança.
    let densidade: MediaQueryList | null = null;
    const aoMudarDensidade = (): void => {
      acertar();
      vigiarDensidade();
    };
    const vigiarDensidade = (): void => {
      densidade?.removeEventListener('change', aoMudarDensidade);
      densidade = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
      densidade.addEventListener('change', aoMudarDensidade);
    };
    vigiarDensidade();

    let vigia: IntersectionObserver | null = null;
    if (animado) {
      vigia = new IntersectionObserver((es) => {
        naTela = es[es.length - 1]?.isIntersecting ?? true;
        acertar();
      });
      vigia.observe(c);
      document.addEventListener('visibilitychange', acertar);
      calmo.addEventListener('change', acertar);
    }
    return () => {
      cancelAnimationFrame(quadro);
      vigia?.disconnect();
      document.removeEventListener('visibilitychange', acertar);
      calmo.removeEventListener('change', acertar);
      densidade?.removeEventListener('change', aoMudarDensidade);
    };
  }, [personagem, tamanho, animado, pose, olhando]);
  return (
    <canvas
      ref={ref}
      aria-hidden
      style={{ width: tamanho, height: tamanho, flex: `0 0 ${tamanho}px`, opacity: apagado ? 0.35 : 1, filter: apagado ? 'grayscale(1)' : undefined }}
    />
  );
}
