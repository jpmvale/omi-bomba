import { useEffect, useRef } from 'react';
import type { Personagem } from '@omi-bomba/protocol';
import type { Dir } from '@omi-bomba/rules';
import { desenharPersonagem, instanteDaFoto, type Pose } from '../jogo/personagens';

/**
 * O enquadramento de cada pose: quantas casas cabem no lado do quadrado e a
 * quantas casas do topo fica o centro da casa do boneco.
 *
 * Medido, não estimado: parado, o boneco vai de 0,83 casa acima do centro (a
 * ponta do traço da cabeça, no balanço) a 0,45 abaixo (a sombra). O fantasma
 * flutua mais alto e tem cauda; quem comemora pula de braço erguido; quem
 * morre leva um susto maior ainda. A escala não muda entre parado e animado:
 * ligar `animado` não pode fazer o boneco encolher.
 */
const QUADRO: Record<Pose['tipo'], readonly [casas: number, topo: number]> = {
  normal: [1.3, 0.835],
  carregando: [1.3, 0.835],
  fantasma: [1.42, 0.935],
  vitoria: [1.54, 1.06],
  morrendo: [1.62, 1.15],
};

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

    const [casas, topo] = QUADRO[pose];
    const t = tamanho / casas;
    const cy = t * topo;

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
      // `tempo` 0 é a foto parada: cada pose tem o seu melhor instante.
      const quando = tempo === 0 ? instanteDaFoto(personagem, pose) : tempo;
      desenharPersonagem(ctx, personagem, tamanho / 2, cy, t, olhando, 0, quando, como);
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
      // Apagado: 0,55 e quase cinza. Com 0,35 e cinza total o boneco de 20–28 px (a vítima no registro
      // de abates) virava uma mancha sobre a noite, e é justamente ali que importa saber quem é.
      style={{ width: tamanho, height: tamanho, flex: `0 0 ${tamanho}px`, opacity: apagado ? 0.55 : 1, filter: apagado ? 'grayscale(0.85)' : undefined }}
    />
  );
}
