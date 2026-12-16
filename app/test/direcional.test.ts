/**
 * O direcional de toque: zona morta e histerese. O que se cobra aqui é o que
 * o polegar sente — não tremer na diagonal, não parar ao relaxar, virar na
 * hora quando o gesto é claro.
 */

import { describe, expect, it } from 'vitest';
import { ALTURA, ANEL, LARGURA, sentidoNoAnel, type Dir } from '@omi-bomba/rules';
import { HISTERESE, ZONA_MORTA, ZONA_MORTA_ANDANDO, direcaoDoToque, direcoesDoFantasma, manipuloEm } from '../src/jogo/direcional';

const R = 80;

describe('direcaoDoToque', () => {
  it('no centro não é direção nenhuma', () => {
    expect(direcaoDoToque(0, 0, R, null)).toBeNull();
    expect(direcaoDoToque(R * ZONA_MORTA * 0.9, 0, R, null)).toBeNull();
  });

  it('fora da zona morta vale o eixo dominante', () => {
    expect(direcaoDoToque(40, 5, R, null)).toBe('DIREITA');
    expect(direcaoDoToque(-40, 5, R, null)).toBe('ESQUERDA');
    expect(direcaoDoToque(5, -40, R, null)).toBe('CIMA');
    expect(direcaoDoToque(5, 40, R, null)).toBe('BAIXO');
  });

  it('toque fora do desenho também vale (a área é maior que o prato)', () => {
    expect(direcaoDoToque(R * 2.5, R * 0.3, R, null)).toBe('DIREITA');
  });

  it('quem já anda só para bem mais perto do centro', () => {
    const quase = R * (ZONA_MORTA + ZONA_MORTA_ANDANDO) / 2;
    expect(direcaoDoToque(quase, 0, R, null)).toBeNull();
    expect(direcaoDoToque(quase, 0, R, 'DIREITA')).toBe('DIREITA');
    expect(direcaoDoToque(R * ZONA_MORTA_ANDANDO * 0.9, 0, R, 'DIREITA')).toBeNull();
  });

  it('na diagonal a direção atual segura até o outro eixo passar com folga', () => {
    // Um pouco além de 45°: sem histerese já teria virado para cima.
    expect(direcaoDoToque(40, -44, R, 'DIREITA')).toBe('DIREITA');
    expect(direcaoDoToque(40, -44, R, null)).toBe('CIMA');
    // Passou da folga: vira.
    expect(direcaoDoToque(40, -40 * HISTERESE - 1, R, 'DIREITA')).toBe('CIMA');
  });

  it('um dedo tremendo em volta de 45° não alterna', () => {
    let d: Dir | null = direcaoDoToque(50, -30, R, null);
    let trocas = 0;
    for (let i = 0; i < 200; i++) {
      // ±4 px de tremor em torno de (42, -42).
      const dx = 42 + 4 * Math.sin(i * 1.7);
      const dy = -42 + 4 * Math.cos(i * 2.3);
      const n = direcaoDoToque(dx, dy, R, d);
      if (n !== d) trocas++;
      d = n;
    }
    expect(trocas).toBe(0);
    expect(d).toBe('DIREITA');
  });

  it('meia-volta é na hora, sem folga', () => {
    expect(direcaoDoToque(-30, 2, R, 'DIREITA')).toBe('ESQUERDA');
    expect(direcaoDoToque(2, 30, R, 'CIMA')).toBe('BAIXO');
  });

  it('dedo que passa para o lado oposto na diagonal não fica preso na direção antiga', () => {
    expect(direcaoDoToque(-30, -34, R, 'DIREITA')).toBe('CIMA');
  });
});

describe('manipuloEm', () => {
  it('segue o dedo dentro do prato e para na beirada', () => {
    expect(manipuloEm(10, -5, R)).toEqual([10, -5]);
    const [x, y] = manipuloEm(300, 0, R, 0.5);
    expect(x).toBeCloseTo(40);
    expect(y).toBeCloseTo(0);
    expect(manipuloEm(0, 0, R)).toEqual([0, 0]);
  });
});

describe('direcoesDoFantasma', () => {
  it('toda seta que fica acesa move mesmo o fantasma (confere com o motor)', () => {
    ANEL.forEach((_, i) => {
      for (const d of direcoesDoFantasma(i)) {
        const [x, y] = ANEL[i]!;
        const canto = (x === 0 || x === LARGURA - 1) && (y === 0 || y === ALTURA - 1);
        // No canto só uma das duas setas do lado anda; fora dele, todas as acesas andam.
        if (!canto) expect(sentidoNoAnel(i, d), `casa ${i} (${x},${y}) ${d}`).not.toBeNull();
      }
    });
  });

  it('em cima e embaixo só os lados; nas laterais, as quatro', () => {
    const emCima = ANEL.findIndex(([x, y]) => y === 0 && x === 5);
    const naLateral = ANEL.findIndex(([x, y]) => x === 0 && y === 5);
    expect(direcoesDoFantasma(emCima)).toEqual(['ESQUERDA', 'DIREITA']);
    expect(direcoesDoFantasma(naLateral)).toHaveLength(4);
  });
});
