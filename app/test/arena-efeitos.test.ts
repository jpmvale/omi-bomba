/**
 * Os efeitos da arena contra quadros do motor de verdade: o que cada
 * acontecimento acende, o teto das partículas e o que zera tudo.
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { LARGURA, PAVIO_PASSOS, aplicarEntrada, createMatch, passo, project, type MatchState, type MatchView } from '@omi-bomba/rules';
import {
  MAX_PARTICULAS, alimentarEfeitos, efeitosVivos, idadeDaBomba, idadeDoItem, particulasVivas, reiniciarEfeitos, tremorEm,
} from '../src/jogo/efeitos';
import { definirMovimentoReduzido } from '../src/jogo/pincel';

/** Uma partida de dois, já jogando, sem caixas: o palco de cada teste. */
function palco(): MatchState {
  const m = createMatch({ matchId: 'm', seed: 'efeitos', playerIds: ['a', 'b'], options: { vitorias: 3, fechamento: 5 } });
  m.fase = 'JOGANDO';
  m.passo = 100;
  m.faseAtePasso = 99999;
  m.fechaNoPasso = 99999;
  m.grade = m.grade.map((c) => (c === 2 ? 0 : c));
  m.ocultos = {};
  const [a, b] = m.jogadores;
  Object.assign(a!, { x: 1, y: 1 });
  Object.assign(b!, { x: 13, y: 11 });
  return m;
}

function bomba(m: MatchState, x: number, y: number, falta: number, alcance = 2): void {
  m.bombas.push({
    id: m.proximaBomba++, x, y, dono: 'b', alcance, colocadaNoPasso: m.passo - PAVIO_PASSOS + falta, explodeNoPasso: m.passo + falta,
    deslize: null, carregadaPor: null, voo: null,
  });
}

/** Roda `n` passos alimentando os efeitos como a loja de quadros faz. Devolve o estado e o relógio. */
function rodar(m: MatchState, n: number, t0 = 1000): { m: MatchState; agora: number; visto: MatchView } {
  let antes = project(m);
  alimentarEfeitos(null, '', antes, antes.grade!, t0);
  let agora = t0;
  for (let k = 0; k < n; k++) {
    m = passo(m);
    agora += 50;
    const v = project(m);
    alimentarEfeitos(antes, antes.grade!, v, v.grade!, agora);
    antes = v;
  }
  return { m, agora, visto: antes };
}

beforeEach(() => {
  reiniciarEfeitos();
  definirMovimentoReduzido(false);
});

describe('efeitos da arena', () => {
  it('explosão: clarão, onda, marca no chão, faíscas e tremor', () => {
    const m = palco();
    bomba(m, 5, 5, 2);
    const { agora } = rodar(m, 2);
    const vivos = efeitosVivos(agora + 10);
    expect(vivos).toEqual(expect.arrayContaining(['clarao', 'onda', 'marca']));
    expect(particulasVivas(agora + 10)).toBeGreaterThan(0);
    const [tx, ty] = tremorEm(agora + 30);
    expect(Math.abs(tx) + Math.abs(ty)).toBeGreaterThan(0);
    // Contido: nunca passa de um décimo de casa, e acaba.
    expect(Math.hypot(tx, ty)).toBeLessThanOrEqual(0.15);
    expect(tremorEm(agora + 2000)).toEqual([0, 0]);
  });

  it('quem pediu menos movimento não vê tremor e vê menos partículas', () => {
    const cheio = palco();
    bomba(cheio, 5, 5, 2);
    const a = rodar(cheio, 2);
    const normais = particulasVivas(a.agora + 10);
    reiniciarEfeitos();
    definirMovimentoReduzido(true);
    const calmo = palco();
    bomba(calmo, 5, 5, 2);
    const b = rodar(calmo, 2);
    expect(tremorEm(b.agora + 30)).toEqual([0, 0]);
    expect(particulasVivas(b.agora + 10)).toBeLessThan(normais);
    expect(efeitosVivos(b.agora + 10)).toContain('clarao');
  });

  it('caixa que quebra vira lasca; o item dela aparece com pop quando o fogo apaga', () => {
    const m = palco();
    m.grade[5 * LARGURA + 6] = 2;
    m.ocultos[5 * LARGURA + 6] = 'FOGO';
    bomba(m, 5, 5, 1);
    const semCaixa = palco();
    bomba(semCaixa, 5, 5, 1);
    const ref = rodar(semCaixa, 1);
    const semLascas = particulasVivas(ref.agora + 10);
    reiniciarEfeitos();
    const { m: depois, agora } = rodar(m, 1);
    expect(depois.grade[5 * LARGURA + 6]).toBe(0);
    expect(particulasVivas(agora + 10)).toBeGreaterThan(semLascas);
    // O item só entra no quadro quando o fogo que o revelou apaga.
    expect(idadeDoItem(6, 5, 'FOGO', agora)).toBe(Infinity);
    const fim = rodar(depois, 12, agora);
    expect(fim.visto.itens).toHaveLength(1);
    expect(idadeDoItem(6, 5, 'FOGO', fim.agora)).toBeLessThan(600);
    expect(idadeDoItem(6, 5, 'FOGO', fim.agora)).toBeGreaterThanOrEqual(0);
  });

  it('item pego sobe para quem pegou; item no fogo queima', () => {
    const m = palco();
    m.itens.push({ x: 2, y: 1, tipo: 'VELOCIDADE', visivelNoPasso: 0 });
    let estado = m;
    let antes = project(estado);
    alimentarEfeitos(null, '', antes, antes.grade!, 0);
    let agora = 0;
    for (let k = 0; k < 8 && antes.itens.length > 0; k++) {
      estado = passo(aplicarEntrada(estado, 'a', { dir: 'DIREITA', bomba: false }));
      agora += 50;
      const v = project(estado);
      alimentarEfeitos(antes, antes.grade!, v, v.grade!, agora);
      antes = v;
    }
    expect(antes.itens).toHaveLength(0);
    expect(efeitosVivos(agora + 10)).toContain('pegou');

    reiniciarEfeitos();
    const q = palco();
    q.itens.push({ x: 6, y: 5, tipo: 'LUVA', visivelNoPasso: 0 });
    bomba(q, 5, 5, 1);
    const r = rodar(q, 1);
    expect(r.visto.itens).toHaveLength(0);
    expect(efeitosVivos(r.agora + 10)).toContain('queimou');
    expect(efeitosVivos(r.agora + 10)).not.toContain('pegou');
  });

  it('a bomba colocada ganha idade para o pop; a que já estava lá, não', () => {
    const m = palco();
    bomba(m, 9, 9, 40);
    let estado = aplicarEntrada(m, 'a', { dir: null, bomba: true });
    const antes = project(estado);
    alimentarEfeitos(null, '', antes, antes.grade!, 0);
    estado = passo(estado);
    const v = project(estado);
    alimentarEfeitos(antes, antes.grade!, v, v.grade!, 50);
    const nova = v.bombas.find((b) => b.dono === 'a')!;
    const velha = v.bombas.find((b) => b.dono === 'b')!;
    expect(idadeDaBomba(nova.id, 80).nasceuHa).toBe(30);
    expect(idadeDaBomba(velha.id, 80).nasceuHa).toBeGreaterThan(1e6);
  });

  it('o mesmo passo duas vezes não repete o efeito', () => {
    const m = palco();
    bomba(m, 5, 5, 1);
    const { visto, agora } = rodar(m, 1);
    const antes = efeitosVivos(agora + 1).length;
    alimentarEfeitos(visto, visto.grade!, visto, visto.grade!, agora + 1);
    expect(efeitosVivos(agora + 2)).toHaveLength(antes);
  });

  it('as partículas têm teto, mesmo com a arena inteira explodindo', () => {
    const m = palco();
    for (let y = 1; y < 12; y += 2) for (let x = 3; x < 13; x += 2) bomba(m, x, y, 1 + ((x + y) % 3), 8);
    for (let i = 0; i < m.grade.length; i++) if (m.grade[i] === 0 && i % 5 === 0) m.grade[i] = 2;
    const { agora } = rodar(m, 4);
    expect(particulasVivas(agora + 1)).toBeLessThanOrEqual(MAX_PARTICULAS);
    expect(particulasVivas(agora + 1)).toBeGreaterThan(20);
  });

  it('rodada nova (ou partida nova) zera tudo', () => {
    const m = palco();
    bomba(m, 5, 5, 1);
    const { visto, agora } = rodar(m, 1);
    expect(efeitosVivos(agora + 1).length).toBeGreaterThan(0);
    const outra = { ...visto, rodada: visto.rodada + 1, passo: visto.passo + 1 };
    alimentarEfeitos(visto, visto.grade!, outra, visto.grade!, agora + 50);
    expect(efeitosVivos(agora + 51)).toHaveLength(0);
    expect(particulasVivas(agora + 51)).toBe(0);
    expect(tremorEm(agora + 51)).toEqual([0, 0]);
  });
});
