/**
 * As partes puras do desenho da arena: a forma do fogo, a vida da bomba, a
 * queda do bloco e a geometria do cenário. O que é pincel não se testa aqui —
 * isso se confere olhando; o que é conta, sim.
 */

import { describe, expect, it } from 'vitest';
import { ALTURA, ESPIRAL, FECHAMENTO_INTERVALO_PASSOS, FOGO_PASSOS, LARGURA, PAVIO_PASSOS, fechadasEm } from '@omi-bomba/rules';
import { faseDoPulso, formaDaBomba, urgencia } from '../src/jogo/bomba';
import { blocoEm, casasMudadas } from '../src/jogo/cenario';
import { medir, posicaoNoAr } from '../src/jogo/desenho';
import { LIGA, NADA, PAREDE, TAMPA, envelope, idadeDaChama, ladosDaChama, type ChamaVista } from '../src/jogo/fogo';
import { acaso, pop, sair } from '../src/jogo/pincel';
import { AVISADAS, QUEDA_PASSOS, alturaDoBloco, calorDoAviso, passoDaQueda, proximoBloco } from '../src/jogo/queda';

const chama = (x: number, y: number, forma: ChamaVista['forma'], ponta = false): ChamaVista => ({ x, y, forma, ponta, ateOPasso: 110 });
const em = (lista: ChamaVista[]) => (x: number, y: number) => lista.find((c) => c.x === x && c.y === y);

describe('fogo', () => {
  it('o braço emenda no vizinho, a ponta arredonda e o que bate em parede corta reto', () => {
    // Centro em (5,5), braço para a direita até a ponta em (7,5); para a esquerda, um braço barrado em (4,5).
    const fogo = [chama(5, 5, 'CENTRO'), chama(6, 5, 'H'), chama(7, 5, 'H', true), chama(4, 5, 'H')];
    expect(ladosDaChama(fogo[1]!, em(fogo))).toEqual([NADA, LIGA, NADA, LIGA]);
    expect(ladosDaChama(fogo[2]!, em(fogo))).toEqual([NADA, TAMPA, NADA, LIGA]);
    expect(ladosDaChama(fogo[3]!, em(fogo))).toEqual([NADA, LIGA, NADA, PAREDE]);
  });

  it('o centro só estende para onde há fogo: barrado na origem, é só a bola', () => {
    const fogo = [chama(5, 5, 'CENTRO'), chama(5, 4, 'V', true)];
    expect(ladosDaChama(fogo[0]!, em(fogo))).toEqual([LIGA, NADA, NADA, NADA]);
    expect(ladosDaChama(chama(1, 1, 'CENTRO'), em([]))).toEqual([NADA, NADA, NADA, NADA]);
  });

  it('braços cruzados de eixos diferentes não se emendam', () => {
    const fogo = [chama(3, 3, 'H'), chama(3, 2, 'H')];
    expect(ladosDaChama(fogo[0]!, em(fogo))[0]).toBe(NADA);
  });

  it('acende com um estalo, sustenta e só afina no fim — sem nunca sumir antes da hora', () => {
    expect(envelope(0)).toBeLessThan(envelope(0.1));
    expect(envelope(0.1)).toBeGreaterThan(1);
    expect(envelope(0.5)).toBe(1);
    expect(envelope(1)).toBeGreaterThan(0.25);
    for (let i = 0.68; i < 1; i += 0.04) expect(envelope(i + 0.04)).toBeLessThanOrEqual(envelope(i));
  });

  it('a idade vai de 0 a 1 ao longo de FOGO_PASSOS', () => {
    const c = chama(1, 1, 'H');
    expect(idadeDaChama(c, c.ateOPasso - FOGO_PASSOS)).toBe(0);
    expect(idadeDaChama(c, c.ateOPasso - FOGO_PASSOS / 2)).toBeCloseTo(0.5);
    expect(idadeDaChama(c, c.ateOPasso + 3)).toBe(1);
  });
});

describe('bomba', () => {
  it('o pulso só acelera, e para junto com o pavio', () => {
    let antes = 0;
    for (let falta = PAVIO_PASSOS; falta > 0; falta--) {
      const d = faseDoPulso(falta - 1) - faseDoPulso(falta);
      expect(d).toBeGreaterThanOrEqual(antes);
      antes = d;
    }
    // Pavio parado (na mão, no ar): a mesma falta dá sempre a mesma forma.
    expect(formaDaBomba(20)).toEqual(formaDaBomba(20));
  });

  it('no fim do pavio a bomba incha e esquenta', () => {
    expect(urgencia(PAVIO_PASSOS)).toBe(0);
    expect(urgencia(0)).toBe(1);
    const calma = formaDaBomba(PAVIO_PASSOS - 3);
    const urgente = formaDaBomba(0.5);
    expect(calma.quente).toBe(0);
    expect(urgente.sx * urgente.sy).toBeGreaterThan(calma.sx * calma.sy * 1.2);
    expect(urgente.pavio).toBeLessThan(calma.pavio);
  });

  it('amassa e estica sem mudar muito de área, e o pop começa pequeno', () => {
    for (let falta = PAVIO_PASSOS; falta > 20; falta -= 1.7) {
      const f = formaDaBomba(falta);
      expect(f.sx * f.sy).toBeGreaterThan(0.98);
      expect(f.sx * f.sy).toBeLessThan(1.02);
    }
    expect(formaDaBomba(PAVIO_PASSOS, 0).sx).toBeLessThan(0.5);
    expect(formaDaBomba(PAVIO_PASSOS, 5000).sx).toBeCloseTo(formaDaBomba(PAVIO_PASSOS).sx);
  });
});

describe('arena fechando', () => {
  it('o próximo bloco do desenho é o mesmo que o motor conta como fechado', () => {
    const fecha = 1200;
    for (let p = fecha - 20; p < fecha + 400; p += 3) expect(proximoBloco(fecha, p)).toBe(fechadasEm(fecha, p));
    expect(passoDaQueda(fecha, 3)).toBe(fecha + 3 * FECHAMENTO_INTERVALO_PASSOS);
    expect(proximoBloco(fecha, fecha + 1e6)).toBe(ESPIRAL.length);
  });

  it('o bloco cai acelerando e chega ao chão na hora marcada', () => {
    expect(alturaDoBloco(QUEDA_PASSOS + 1)).toBeNull();
    expect(alturaDoBloco(0)).toBeNull();
    const alto = alturaDoBloco(QUEDA_PASSOS)!;
    const meio = alturaDoBloco(QUEDA_PASSOS / 2)!;
    const fim = alturaDoBloco(0.01)!;
    expect(alto).toBeGreaterThan(meio);
    expect(fim).toBeLessThan(0.05);
    // Acelera: a segunda metade do tempo cobre mais altura que a primeira.
    expect(meio - fim).toBeGreaterThan(alto - meio);
  });

  it('o aviso esquenta conforme a vez chega', () => {
    const fecha = 500;
    expect(calorDoAviso(fecha, 2, passoDaQueda(fecha, 2))).toBe(1);
    expect(calorDoAviso(fecha, 2, passoDaQueda(fecha, 2) - AVISADAS * FECHAMENTO_INTERVALO_PASSOS)).toBe(0);
    expect(calorDoAviso(fecha, 0, fecha - 10)).toBeGreaterThan(calorDoAviso(fecha, 1, fecha - 10));
  });
});

describe('cenário', () => {
  const vazia = (): string[] => Array.from({ length: LARGURA * ALTURA }, () => '0');

  it('distingue borda, pilar, bloco do fechamento e caixa', () => {
    const g = vazia();
    g[0] = '1';
    g[2 * LARGURA + 2] = '1';
    g[1 * LARGURA + 1] = '1';
    g[3 * LARGURA + 1] = '2';
    const grade = g.join('');
    expect(blocoEm(grade, 0, 0)).toBe('borda');
    expect(blocoEm(grade, 2, 2)).toBe('pilar');
    expect(blocoEm(grade, 1, 1)).toBe('fechado');
    expect(blocoEm(grade, 1, 3)).toBe('caixa');
    expect(blocoEm(grade, 3, 3)).toBeNull();
    expect(blocoEm(grade, -1, 5)).toBe('borda');
  });

  it('só repinta o que mudou; grade de outro tamanho repinta tudo', () => {
    const a = vazia();
    const b = vazia();
    b[17] = '2';
    b[40] = '1';
    expect(casasMudadas(a.join(''), b.join(''))).toEqual([17, 40]);
    expect(casasMudadas('', b.join(''))).toHaveLength(LARGURA * ALTURA);
    expect(casasMudadas(b.join(''), b.join(''))).toEqual([]);
  });
});

describe('medidas e voo', () => {
  it('a casa é inteira e a arena cabe no espaço', () => {
    const m = medir(390, 338);
    expect(m.casa).toBe(26);
    expect(m.largura).toBe(26 * LARGURA);
    expect(m.altura).toBeLessThanOrEqual(338);
    expect(medir(10, 10).casa).toBe(12);
  });

  it('a bomba no ar sai do chão, sobe e pousa; passando da borda, dá a volta', () => {
    const voo = { dir: 'DIREITA' as const, deX: 13, deY: 5, casas: 3, progresso: 0 };
    expect(posicaoNoAr(voo, 0)).toEqual([13, 5, 0]);
    expect(posicaoNoAr(voo, 1000)[2]).toBeGreaterThan(0.5);
    expect(posicaoNoAr(voo, 2000)[2]).toBeCloseTo(0);
    const [x, y, h] = posicaoNoAr(voo, 2500);
    expect(x).toBeCloseTo(0.5);
    expect(y).toBe(5);
    // O quique é mais baixo que o arremesso.
    expect(h).toBeGreaterThan(0.3);
    expect(h).toBeLessThan(0.5);
  });
});

describe('pincel', () => {
  it('o acaso é estável e fica em [0, 1)', () => {
    for (let k = 0; k < 200; k++) {
      const v = acaso(k, k * 7);
      expect(v).toBe(acaso(k, k * 7));
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('as curvas começam em 0 e terminam em 1; o pop passa do ponto', () => {
    expect(sair(0)).toBe(0);
    expect(sair(1)).toBe(1);
    expect(pop(1)).toBeCloseTo(1);
    expect(Math.max(...[0.5, 0.6, 0.7, 0.8, 0.9].map(pop))).toBeGreaterThan(1);
  });
});
