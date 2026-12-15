/**
 * Os bonecos, sem tela: as contas de movimento e de cor (puras) e o contrato
 * do desenho com a arena, conferido num canvas de mentira que só anota o que
 * lhe pedem.
 *
 * O que NÃO se testa aqui é se o boneco ficou bonito: isso é olho, e a galeria
 * (fora do repositório) existe para isso. Aqui fica o que quebra calado: uma
 * animação que dá tranco no laço, um boneco que sobra na morte, a mão que não
 * alcança a bomba que a arena desenha.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Personagem } from '@omi-bomba/protocol';
import type { Dir } from '@omi-bomba/rules';
import { augeDoPulo, detalheDe, faseDoPasso, morte, olhadela, piscando, pulo, ruido } from '../src/jogo/boneco-anima';
import { VISUAL, misturar, paletaFantasma, paletaMaldita, paletaNormal, paletaQueimada } from '../src/jogo/boneco-cores';
import { corDoPersonagem, desenharPersonagem, instanteDaFoto, type Pose } from '../src/jogo/personagens';

const TODOS: Personagem[] = ['pavio', 'brasa', 'faisca', 'nevoa', 'trovao', 'musgo', 'coral', 'carvao'];
const DIRS: Dir[] = ['BAIXO', 'CIMA', 'ESQUERDA', 'DIREITA'];

describe('movimento (puro)', () => {
  it('em tempo 0 ninguém está piscando nem olhando para o lado: é a foto do retrato', () => {
    for (let i = 0; i < 8; i++) {
      expect(piscando(i, 0)).toBe(false);
      expect(olhadela(i, 0)).toBe(0);
    }
  });

  it('cada um pisca pouco, e não em coro', () => {
    const fechados = (i: number): number[] => {
      const quando: number[] = [];
      for (let t = 0; t < 30_000; t += 10) if (piscando(i, t)) quando.push(t);
      return quando;
    };
    const instantes = Array.from({ length: 8 }, (_, i) => fechados(i));
    for (const q of instantes) {
      // Pisca de verdade, mas passa menos de 6% do tempo de olho fechado.
      expect(q.length).toBeGreaterThan(0);
      expect(q.length * 10).toBeLessThan(30_000 * 0.06);
    }
    // A primeira piscada de cada um cai num instante diferente.
    const primeiras = new Set(instantes.map((q) => q[0]));
    expect(primeiras.size).toBe(8);
  });

  it('a olhadela vai e volta sem tranco e alterna o lado', () => {
    const lados = new Set<number>();
    for (let i = 0; i < 8; i++) {
      let antes = olhadela(i, 0);
      for (let t = 4; t < 40_000; t += 4) {
        const agora = olhadela(i, t);
        expect(Math.abs(agora)).toBeLessThanOrEqual(1);
        expect(Math.abs(agora - antes)).toBeLessThan(0.05);
        if (Math.abs(agora) === 1) lados.add(agora);
        antes = agora;
      }
    }
    expect(lados).toEqual(new Set([-1, 1]));
  });

  it('no centro de cada casa os pés estão juntos no chão', () => {
    const t = 26;
    for (let col = 0; col < 13; col++) {
      for (let lin = 0; lin < 11; lin++) {
        // O centro da casa (col, lin) na tela, com a arena começando em qualquer múltiplo de casa.
        const fase = faseDoPasso(col * t + t / 2, lin * t + t / 2, t);
        // Meia volta = um passo; seno 0 = nenhum pé no ar.
        expect(Math.abs(Math.sin(2 * Math.PI * fase))).toBeLessThan(1e-9);
      }
    }
  });

  it('andar uma casa é dar um passo (meia volta), em qualquer tamanho de casa', () => {
    for (const t of [24, 26, 58, 200]) {
      expect(faseDoPasso(5 * t, 3 * t, t) - faseDoPasso(4 * t, 3 * t, t)).toBeCloseTo(0.5, 12);
      expect(faseDoPasso(4 * t, 4 * t, t) - faseDoPasso(4 * t, 3 * t, t)).toBeCloseTo(0.5, 12);
    }
  });

  it('a comemoração fecha o laço sem tranco e pousa no chão', () => {
    let antes = pulo(0, 0);
    let pico = 0;
    for (let t = 2; t <= 780 * 3; t += 2) {
      const agora = pulo(t, 0);
      expect(agora.alto).toBeGreaterThanOrEqual(0);
      expect(agora.alto).toBeLessThanOrEqual(1);
      expect(Math.abs(agora.alto - antes.alto)).toBeLessThan(0.03);
      expect(Math.abs(agora.sy - antes.sy)).toBeLessThan(0.03);
      pico = Math.max(pico, agora.alto);
      antes = agora;
    }
    expect(pico).toBeGreaterThan(0.99);
    // A foto parada é o alto do pulo, para qualquer defasagem.
    for (const d of [0, 97, 679]) expect(pulo(augeDoPulo(d), d).alto).toBeCloseTo(1, 6);
  });

  it('a morte começa inteira, não dá tranco entre os atos e termina em nada', () => {
    const ini = morte(0);
    expect(ini).toMatchObject({ ato: 0, sx: 1, sy: 1, queimado: 0, alfa: 1 });
    expect(ini.dy).toBeCloseTo(0, 12);
    expect(morte(1).alfa).toBe(0);
    // Fora da faixa não explode nem volta à vida.
    expect(morte(-3)).toEqual(ini);
    expect(morte(7)).toEqual(morte(1));

    let antes = ini;
    for (let k = 1; k <= 1000; k++) {
      const agora = morte(k / 1000);
      expect(agora.ato).toBeGreaterThanOrEqual(antes.ato);
      expect(agora.queimado).toBeGreaterThanOrEqual(antes.queimado);
      expect(agora.alfa).toBeLessThanOrEqual(antes.alfa);
      // A 60 qps cada quadro anda ~0,017: mil passos é folga de 17x.
      for (const c of ['dy', 'sx', 'sy', 'gira', 'alfa'] as const) {
        expect(Math.abs(agora[c] - antes[c]), `${c} em ${k / 1000}`).toBeLessThan(0.03);
      }
      antes = agora;
    }
  });

  it('o nível de detalhe acompanha o tamanho da casa', () => {
    expect(detalheDe(22)).toBe(0);
    expect(detalheDe(26)).toBe(0);
    expect(detalheDe(40)).toBe(1);
    expect(detalheDe(58)).toBe(1);
    expect(detalheDe(96)).toBe(2);
    expect(detalheDe(200)).toBe(2);
  });

  it('o ruído é determinístico e fica em 0..1', () => {
    for (let n = -50; n < 200; n += 0.7) {
      const r = ruido(n);
      expect(r).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThan(1);
      expect(ruido(n)).toBe(r);
    }
  });
});

/** Luminância relativa (WCAG) de `#rrggbb`. */
function luminancia(cor: string): number {
  const c = [0, 1, 2].map((i) => {
    const v = parseInt(cor.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const contraste = (a: string, b: string): number => {
  const [x, y] = [luminancia(a), luminancia(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
};

describe('cores (puro)', () => {
  it('misturar respeita as pontas e devolve sempre #rrggbb', () => {
    expect(misturar('#102030', '#ffffff', 0)).toBe('#102030');
    expect(misturar('#102030', '#ffffff', 1)).toBe('#ffffff');
    expect(misturar('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(misturar('#102030', '#ffffff', -4)).toBe('#102030');
    expect(misturar('#102030', '#ffffff', 9)).toBe('#ffffff');
    for (let k = 0; k <= 1; k += 0.013) expect(misturar('#f58d27', '#3b3642', k)).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('animar cor não cria paleta nova a cada quadro', () => {
    // 600 quadros de morte passam por poucos degraus: o resto vem do cache.
    const vistas = new Set<unknown>();
    for (let n = 0; n <= 600; n++) vistas.add(paletaQueimada('pavio', n / 600));
    expect(vistas.size).toBeLessThanOrEqual(20);
    for (const p of TODOS) {
      expect(paletaNormal(p)).toBe(paletaNormal(p));
      expect(paletaFantasma(p)).toBe(paletaFantasma(p));
      expect(paletaMaldita(p)).toBe(paletaMaldita(p));
    }
  });

  it('a cor de identidade é a do corpo, e as oito são diferentes', () => {
    const cores = new Set(TODOS.map(corDoPersonagem));
    expect(cores.size).toBe(8);
    for (const p of TODOS) expect(corDoPersonagem(p)).toBe(VISUAL[p].corpo);
  });

  it('todo boneco se destaca do chão da arena: pelo corpo ou por um fio claro', () => {
    const CHAO = '#303b6c';
    for (const p of TODOS) {
      const v = paletaNormal(p);
      const pelaBorda = v.borda !== null && contraste(v.borda, CHAO) >= 3;
      expect(contraste(v.corpo, CHAO) >= 3 || pelaBorda, p).toBe(true);
      // O rosto se lê: olho branco contra o corpo, pupila contra o branco.
      expect(contraste(v.pupila, v.branco)).toBeGreaterThan(7);
    }
  });

  it('fantasma e queimado têm fio claro por fora (muralha clara, chão escuro)', () => {
    for (const p of TODOS) {
      expect(paletaFantasma(p).borda).not.toBeNull();
      expect(paletaQueimada(p, 1).borda).not.toBeNull();
      expect(paletaQueimada(p, 0)).toBe(paletaNormal(p));
    }
  });

  it('o amaldiçoado ainda é reconhecível: a cor não vai longe da original', () => {
    for (const p of TODOS) {
      const a = paletaNormal(p).corpo;
      const b = paletaMaldita(p).corpo;
      const dist = Math.hypot(...[0, 1, 2].map((i) => parseInt(a.slice(1 + i * 2, 3 + i * 2), 16) - parseInt(b.slice(1 + i * 2, 3 + i * 2), 16)));
      expect(dist).toBeGreaterThan(10);
      expect(dist).toBeLessThan(90);
    }
  });
});

// --- Um canvas de mentira: acompanha a transformação e anota o que foi pedido ---

interface Arco { x: number; y: number; r: number }
interface Anotado {
  chamadas: string[];
  arcos: Arco[];
  elipses: Arco[];
  /** Caixa de tudo que foi traçado (pontos de controle incluídos: é um teto). */
  caixa: { e: number; d: number; c: number; b: number };
  pilha: number;
  pilhaMin: number;
  alfa: number;
  carimbos: number;
}

function telaFalsa(): { ctx: CanvasRenderingContext2D; a: Anotado } {
  const a: Anotado = {
    chamadas: [], arcos: [], elipses: [], caixa: { e: Infinity, d: -Infinity, c: Infinity, b: -Infinity },
    pilha: 0, pilhaMin: 0, alfa: 1, carimbos: 0,
  };
  let m = [1, 0, 0, 1, 0, 0] as [number, number, number, number, number, number];
  const pilha: (typeof m)[] = [];
  const pt = (x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  const marcar = (x: number, y: number): void => {
    const [px, py] = pt(x, y);
    a.caixa.e = Math.min(a.caixa.e, px);
    a.caixa.d = Math.max(a.caixa.d, px);
    a.caixa.c = Math.min(a.caixa.c, py);
    a.caixa.b = Math.max(a.caixa.b, py);
  };
  const vezes = (n: typeof m): void => {
    m = [
      m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
      m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
      m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
    ];
  };
  const escala = (): number => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
  const metodos: Record<string, (...v: number[]) => unknown> = {
    save: () => { pilha.push(m); a.pilha++; },
    restore: () => { m = pilha.pop() ?? m; a.pilha--; a.pilhaMin = Math.min(a.pilhaMin, a.pilha); },
    translate: (x = 0, y = 0) => vezes([1, 0, 0, 1, x, y]),
    scale: (x = 1, y = 1) => vezes([x, 0, 0, y, 0, 0]),
    rotate: (g = 0) => vezes([Math.cos(g), Math.sin(g), -Math.sin(g), Math.cos(g), 0, 0]),
    setTransform: (...n) => { m = n as typeof m; },
    getTransform: () => ({ a: m[0], b: m[1], c: m[2], d: m[3], e: m[4], f: m[5] }),
    moveTo: (x = 0, y = 0) => marcar(x, y),
    lineTo: (x = 0, y = 0) => marcar(x, y),
    quadraticCurveTo: (x1 = 0, y1 = 0, x = 0, y = 0) => { marcar(x1, y1); marcar(x, y); },
    bezierCurveTo: (x1 = 0, y1 = 0, x2 = 0, y2 = 0, x = 0, y = 0) => { marcar(x1, y1); marcar(x2, y2); marcar(x, y); },
    arc: (x = 0, y = 0, r = 0) => {
      const [px, py] = pt(x, y);
      a.arcos.push({ x: px, y: py, r: r * escala() });
      marcar(x - r, y - r); marcar(x + r, y + r);
    },
    ellipse: (x = 0, y = 0, rx = 0, ry = 0) => {
      const [px, py] = pt(x, y);
      a.elipses.push({ x: px, y: py, r: rx * escala() });
      marcar(x - rx, y - ry); marcar(x + rx, y + ry);
    },
    fillRect: (x = 0, y = 0, w = 0, h = 0) => { marcar(x, y); marcar(x + w, y + h); },
    drawImage: () => { a.carimbos++; },
  };
  const estado: Record<string, unknown> = { globalAlpha: 1 };
  const ctx = new Proxy({}, {
    get(_, nome: string) {
      if (nome in estado) return estado[nome];
      return (...v: number[]) => {
        a.chamadas.push(`${nome}(${v.map((n) => (typeof n === 'number' ? n.toFixed(4) : String(n))).join(',')})`);
        return metodos[nome]?.(...v);
      };
    },
    set(_, nome: string, valor) {
      estado[nome] = valor;
      if (nome === 'globalAlpha') a.alfa = valor as number;
      else a.chamadas.push(`${nome}=${String(valor)}`);
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, a };
}

/** Desenha na casa de lado 100 com o centro na origem: as medidas saem em centésimos de casa. */
function desenhar(p: Personagem, dir: Dir, tempo: number, pose: Pose): Anotado {
  const { ctx, a } = telaFalsa();
  desenharPersonagem(ctx, p, 0, 0, 100, dir, 0, tempo, pose);
  return a;
}

describe('o desenho, num canvas de mentira', () => {
  // As poses translúcidas pintam numa tela à parte e carimbam: aqui ela também é de mentira.
  const g = globalThis as { document?: unknown };
  const documentoDeVerdade = g.document;
  let camada: Anotado | null = null;
  beforeAll(() => {
    g.document = {
      createElement: () => ({
        width: 0, height: 0,
        getContext: () => { const f = telaFalsa(); camada = f.a; return f.ctx; },
      }),
    };
  });
  afterAll(() => { g.document = documentoDeVerdade; });

  const POSES: Pose[] = [
    { tipo: 'normal' }, { tipo: 'normal', andando: true }, { tipo: 'normal', amaldicoado: true },
    { tipo: 'carregando' }, { tipo: 'carregando', andando: true }, { tipo: 'vitoria' }, { tipo: 'fantasma' },
    { tipo: 'morrendo', progresso: 0 }, { tipo: 'morrendo', progresso: 0.3 }, { tipo: 'morrendo', progresso: 0.6 },
    { tipo: 'morrendo', progresso: 0.9 }, { tipo: 'morrendo' },
  ];

  it('toda combinação desenha, devolve o canvas como achou e não deixa o alfa mexido', () => {
    for (const p of TODOS) for (const dir of DIRS) for (const pose of POSES) for (const tempo of [0, 777, 12_345]) {
      const { ctx, a } = telaFalsa();
      desenharPersonagem(ctx, p, 300, 200, 26, dir, 0, tempo, pose);
      const onde = `${p} ${dir} ${pose.tipo} ${pose.progresso ?? ''} @${tempo}`;
      expect(a.chamadas.length, onde).toBeGreaterThan(0);
      expect(a.pilha, onde).toBe(0);
      expect(a.pilhaMin, onde).toBe(0);
      expect(a.alfa, onde).toBe(1);
      expect(a.chamadas.some((c) => c.includes('NaN') || c.includes('undefined')), onde).toBe(false);
      // Nada de sombra borrada nem de gradiente por quadro: é o que derruba o celular.
      expect(a.chamadas.some((c) => c.startsWith('shadowBlur') || c.includes('Gradient')), onde).toBe(false);
    }
  });

  it('é função dos parâmetros: mesma entrada, mesmo desenho, em qualquer ordem de chamada', () => {
    const um = desenhar('trovao', 'ESQUERDA', 4321, { tipo: 'normal', andando: true }).chamadas;
    desenhar('nevoa', 'CIMA', 99, { tipo: 'vitoria' });
    desenhar('trovao', 'DIREITA', 8, { tipo: 'morrendo', progresso: 0.5 });
    const outro = desenhar('trovao', 'ESQUERDA', 4321, { tipo: 'normal', andando: true }).chamadas;
    expect(outro).toEqual(um);
  });

  it('em progresso 1 da morte não sobra nada: nem corpo, nem sombra', () => {
    for (const p of TODOS) {
      expect(desenhar(p, 'BAIXO', 500, { tipo: 'morrendo', progresso: 1 }).chamadas).toEqual([]);
      expect(desenhar(p, 'BAIXO', 500, { tipo: 'morrendo', progresso: 1.4 }).chamadas).toEqual([]);
    }
  });

  it('parado, cabe na caixa combinada com a arena (com a folga do contorno)', () => {
    for (const p of TODOS) for (const dir of DIRS) for (const tempo of [0, 400, 1900, 7777]) {
      const { caixa } = desenhar(p, dir, tempo, { tipo: 'normal' });
      const onde = `${p} ${dir} @${tempo}`;
      // O combinado: x em ±48, topo em −78, sombra até +46. A anotação inclui
      // pontos de controle, que ficam por fora da curva: por isso o teto folgado.
      expect(caixa.e, onde).toBeGreaterThan(-62);
      expect(caixa.d, onde).toBeLessThan(62);
      expect(caixa.c, onde).toBeGreaterThan(-90);
      expect(caixa.b, onde).toBeLessThan(47);
      expect(caixa.b, onde).toBeGreaterThan(42);
    }
  });

  it('carregando, as duas mãos encostam na bomba que a arena desenha', () => {
    // A arena põe a bomba em (cx, cy − 0,68·t) com raio 0,26·t.
    const BOMBA = { x: 0, y: -68, r: 26 };
    for (const p of TODOS) for (const dir of DIRS) for (const andando of [false, true]) for (const tempo of [0, 815, 3000]) {
      const a = desenhar(p, dir, tempo, { tipo: 'carregando', andando, passo: tempo / 1000 });
      // As mãos vão por cima de tudo: são os quatro últimos círculos, e de
      // cada par (contorno por baixo, mão por cima) interessa o de cima.
      const maos = a.arcos.slice(-4).filter((_, k) => k % 2 === 1);
      expect(maos.length).toBe(2);
      expect(Math.sign(maos[0]!.x)).not.toBe(Math.sign(maos[1]!.x));
      for (const mao of maos) {
        const dist = Math.hypot(mao.x - BOMBA.x, mao.y - BOMBA.y);
        const onde = `${p} ${dir} @${tempo}`;
        // Encosta (ou entra um pouco), por baixo: segura, não atravessa.
        expect(dist - mao.r, onde).toBeLessThan(BOMBA.r);
        expect(dist + mao.r, onde).toBeGreaterThan(BOMBA.r);
        expect(mao.y, onde).toBeGreaterThan(BOMBA.y);
      }
    }
  });

  it('fantasma não tem sombra nem pés e é carimbado translúcido de uma vez', () => {
    for (const p of TODOS) {
      camada = null;
      const a = desenhar(p, 'BAIXO', 1234, { tipo: 'fantasma' });
      // No canvas de destino só chega o carimbo.
      expect(a.carimbos).toBe(1);
      expect(a.chamadas.some((c) => c.startsWith('fill(') || c.startsWith('stroke('))).toBe(false);
      expect(camada).not.toBeNull();
      // Na camada, nenhuma elipse no chão (a sombra fica em +40, os pés em +33).
      const noChao = camada!.elipses.filter((e) => e.r > 5 && Math.abs(e.x) < 30 && e.y > 30);
      expect(noChao).toEqual([]);
    }
  });

  it('a foto parada da vitória é o alto do pulo', () => {
    for (const p of TODOS) {
      const parado = desenhar(p, 'BAIXO', instanteDaFoto(p, 'vitoria'), { tipo: 'vitoria' });
      const outro = desenhar(p, 'BAIXO', instanteDaFoto(p, 'vitoria') + 390, { tipo: 'vitoria' });
      expect(parado.caixa.c).toBeLessThan(outro.caixa.c);
      expect(instanteDaFoto(p, 'normal')).toBe(0);
    }
  });
});
