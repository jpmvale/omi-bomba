/**
 * Do quadro para a lista de sons: a parte pura do som do jogo.
 *
 * O que se confere aqui é o que o ouvido cobraria: cada coisa soa uma vez, do
 * lado certo, o que é meu soa mais que o dos outros, e nada do passado é
 * despejado em quem acabou de chegar.
 */

import { describe, expect, it } from 'vitest';
import {
  PASSOS_POR_SEGUNDO,
  aplicarEntrada,
  createMatch,
  endMatch,
  passo,
  project,
  type Evento,
  type MatchState,
  type MatchView,
} from '@omi-bomba/rules';
import { criarMemoriaDosQuadros, panDaColuna, sonsDoQuadro, vibracaoDoQuadro, type SomPedido } from '../src/som/quadro';

const partida = (): MatchState =>
  createMatch({ matchId: 'm1', seed: 'semente', playerIds: ['eu', 'outro', 'terceiro'], options: { vitorias: 2, fechamento: 1 } });

/** Um quadro de partida em andamento, com os eventos pedidos. */
function quadro(passoN: number, eventos: Evento[] = [], extra: Partial<MatchView> = {}): MatchView {
  const base = project(partida(), false);
  const jogadores = base.jogadores.map((j) =>
    j.id === 'eu' ? { ...j, x: 7, y: 6 } : j.id === 'outro' ? { ...j, x: 1, y: 1 } : { ...j, x: 13, y: 11 },
  );
  return { ...base, passo: passoN, fase: 'JOGANDO', faseAtePasso: 9000, fechaNoPasso: 5000, jogadores, eventos, ...extra };
}

const nomes = (sons: SomPedido[]): string[] => sons.map((s) => s.nome);
const ex = (x: number, y: number): Evento => ({ tipo: 'EXPLOSAO', x, y });

describe('sonsDoQuadro: os eventos', () => {
  it('uma explosão vira um som, do lado em que ela aconteceu', () => {
    const esquerda = sonsDoQuadro(quadro(100, [ex(1, 6)]), quadro(99), 'eu');
    const direita = sonsDoQuadro(quadro(100, [ex(13, 6)]), quadro(99), 'eu');
    expect(nomes(esquerda)).toEqual(['explosao']);
    expect(esquerda[0]!.pan).toBeLessThan(-0.5);
    expect(direita[0]!.pan).toBeGreaterThan(0.5);
    // A arena inteira cabe em ±0,7: nunca um ouvido só.
    expect(panDaColuna(0)).toBeCloseTo(-0.7);
    expect(panDaColuna(14)).toBeCloseTo(0.7);
    expect(panDaColuna(7)).toBeCloseTo(0);
  });

  it('dez explosões no mesmo quadro não são dez sons: uma, mais duas réplicas', () => {
    const dez = Array.from({ length: 10 }, (_, i) => ex(2 + i, 6));
    const sons = sonsDoQuadro(quadro(100, dez), quadro(99), 'eu');
    expect(nomes(sons)).toEqual(['explosao', 'explosao', 'explosao']);
    expect(sons.map((s) => s.variante ?? 0)).toEqual([0, 1, 1]);
    // As réplicas vêm depois e mais baixas.
    expect(sons[1]!.atraso).toBeGreaterThan(0);
    expect(sons[2]!.atraso!).toBeGreaterThan(sons[1]!.atraso!);
    expect(sons[1]!.volume).toBeLessThan(sons[0]!.volume);
    for (const s of sons) expect(s.volume).toBeLessThanOrEqual(1);
  });

  it('a explosão colada em mim soa mais que a do outro lado da arena', () => {
    const perto = sonsDoQuadro(quadro(100, [ex(7, 6)]), quadro(99), 'eu')[0]!;
    const longe = sonsDoQuadro(quadro(100, [ex(13, 12)]), quadro(99), 'eu')[0]!;
    expect(perto.volume).toBe(1);
    expect(longe.volume).toBeLessThan(0.85);
    expect(longe.volume).toBeGreaterThan(0.5);
  });

  it('o que é meu soa cheio e mais ao centro; o dos outros, recuado e do lado deles', () => {
    const minha = sonsDoQuadro(quadro(100, [{ tipo: 'BOMBA', playerId: 'eu' }]), quadro(99), 'eu')[0]!;
    const dele = sonsDoQuadro(quadro(100, [{ tipo: 'BOMBA', playerId: 'outro' }]), quadro(99), 'eu')[0]!;
    expect(minha).toMatchObject({ nome: 'bomba', volume: 1 });
    expect(dele.nome).toBe('bomba');
    expect(dele.volume).toBeLessThan(0.6);
    expect(dele.pan).toBeLessThan(-0.5);
  });

  it('a própria morte é outro som, e a dos outros soa mais quando fui eu que peguei', () => {
    const morri = sonsDoQuadro(quadro(100, [{ tipo: 'MORTE', playerId: 'eu', autor: 'outro' }]), quadro(99), 'eu');
    const matei = sonsDoQuadro(quadro(100, [{ tipo: 'MORTE', playerId: 'outro', autor: 'eu' }]), quadro(99), 'eu');
    const vi = sonsDoQuadro(quadro(100, [{ tipo: 'MORTE', playerId: 'outro', autor: 'terceiro' }]), quadro(99), 'eu');
    expect(nomes(morri)).toEqual(['morri']);
    expect(nomes(matei)).toEqual(['morte']);
    expect(matei[0]!.volume).toBeGreaterThan(vi[0]!.volume);
  });

  it('cada item bom tem a sua figura; a caveira não soa como item', () => {
    const fogo = sonsDoQuadro(quadro(100, [{ tipo: 'PEGOU', playerId: 'eu', item: 'FOGO' }]), quadro(99), 'eu');
    const luva = sonsDoQuadro(quadro(100, [{ tipo: 'PEGOU', playerId: 'eu', item: 'LUVA' }]), quadro(99), 'eu');
    expect(fogo[0]).toMatchObject({ nome: 'pegou', variante: 0 });
    expect(luva[0]).toMatchObject({ nome: 'pegou', variante: 4 });
    const caveira = sonsDoQuadro(
      quadro(100, [
        { tipo: 'PEGOU', playerId: 'eu', item: 'CAVEIRA' },
        { tipo: 'MALDICAO', playerId: 'eu', maldicao: 'LENTO', de: null },
      ]),
      quadro(99),
      'eu',
    );
    expect(nomes(caveira)).toEqual(['caveira']);
  });

  it('passar a caveira adiante é alívio; receber de alguém é o som azedo', () => {
    const passei = sonsDoQuadro(quadro(100, [{ tipo: 'MALDICAO', playerId: 'outro', maldicao: 'LENTO', de: 'eu' }]), quadro(99), 'eu');
    const recebi = sonsDoQuadro(quadro(100, [{ tipo: 'MALDICAO', playerId: 'eu', maldicao: 'LENTO', de: 'outro' }]), quadro(99), 'eu');
    const alheio = sonsDoQuadro(quadro(100, [{ tipo: 'MALDICAO', playerId: 'terceiro', maldicao: 'LENTO', de: 'outro' }]), quadro(99), 'eu');
    expect(passei[0]).toMatchObject({ nome: 'passou', volume: 1 });
    expect(nomes(recebi)).toEqual(['caveira']);
    expect(alheio[0]!.nome).toBe('passou');
    expect(alheio[0]!.volume).toBeLessThan(0.5);
  });

  it('os blocos que caem no mesmo quadro são um baque só', () => {
    const sons = sonsDoQuadro(quadro(100, [{ tipo: 'FECHOU', x: 1, y: 1 }, { tipo: 'FECHOU', x: 2, y: 1 }]), quadro(99), 'eu');
    expect(nomes(sons)).toEqual(['bloco']);
  });

  it('todo pedido sai com volume de 0 a 1 e pan dentro de ±0,7', () => {
    const tudo: Evento[] = [
      ex(0, 0), ex(14, 12),
      { tipo: 'BOMBA', playerId: 'outro' }, { tipo: 'CHUTE', playerId: 'terceiro' }, { tipo: 'LEVANTOU', playerId: 'eu' },
      { tipo: 'ARREMESSO', playerId: 'eu' }, { tipo: 'VOLTOU', playerId: 'outro' }, { tipo: 'FECHOU', x: 14, y: 0 },
    ];
    const sons = sonsDoQuadro(quadro(100, tudo), quadro(99), null);
    expect(sons.length).toBeGreaterThanOrEqual(7);
    for (const s of sons) {
      expect(s.volume).toBeGreaterThan(0);
      expect(s.volume).toBeLessThanOrEqual(1);
      expect(Math.abs(s.pan)).toBeLessThanOrEqual(0.7 + 1e-9);
    }
  });
});

describe('sonsDoQuadro: sem duplicata e sem passado', () => {
  it('o mesmo quadro de novo, ou um mais velho, não soa', () => {
    const q = quadro(100, [ex(7, 6)]);
    expect(sonsDoQuadro(q, q, 'eu')).toEqual([]);
    expect(sonsDoQuadro(quadro(99, [ex(7, 6)]), q, 'eu')).toEqual([]);
  });

  it('quem entra no meio da partida ouve só o que acontece agora, nunca uma transição', () => {
    const sons = sonsDoQuadro(quadro(100, [ex(7, 6)]), null, 'eu');
    expect(nomes(sons)).toEqual(['explosao']);
    // Sem anterior não há "vai!", nem fim de rodada, nem alarme atrasado.
    const fim = quadro(100, [], { fase: 'FIM_DA_RODADA', vencedorDaRodada: 'eu', fechaNoPasso: 50 });
    expect(sonsDoQuadro(fim, null, 'eu')).toEqual([]);
  });

  it('partida já encerrada vista pela primeira vez não soa nada (os eventos são velhos)', () => {
    const fim = quadro(100, [ex(7, 6)], { endReason: 'VITORIA', campeao: 'eu' });
    expect(sonsDoQuadro(fim, null, 'eu')).toEqual([]);
    expect(sonsDoQuadro(fim, { ...quadro(99), matchId: 'outra' }, 'eu')).toEqual([]);
  });

  it('depois de um salto grande (aba que dormiu) não há transição, só os eventos do quadro', () => {
    const antes = quadro(100, [], { fase: 'CONTAGEM' });
    const sons = sonsDoQuadro(quadro(400, [ex(7, 6)]), antes, 'eu');
    expect(nomes(sons)).toEqual(['explosao']);
  });

  it('o mesmo passo com a partida encerrada só rende o fim: os eventos já soaram', () => {
    const antes = quadro(100, [ex(7, 6)]);
    const encerrada = quadro(100, [ex(7, 6)], { endReason: 'ENCERRADA_PELO_HOST', campeao: null });
    expect(nomes(sonsDoQuadro(encerrada, antes, 'eu'))).toEqual(['empate']);
  });
});

describe('sonsDoQuadro: as transições', () => {
  it('a contagem do motor de verdade dá três toques e um "vai!", com um segundo entre eles', () => {
    let m = partida();
    let anterior = project(m);
    const toques: { nome: string; passo: number }[] = [];
    for (let i = 0; i < 3 * PASSOS_POR_SEGUNDO + 10; i++) {
      m = passo(m);
      const v = project(m, false);
      for (const s of sonsDoQuadro(v, anterior, 'eu')) toques.push({ nome: s.nome, passo: v.passo });
      anterior = v;
    }
    expect(toques.map((t) => t.nome)).toEqual(['contagem', 'contagem', 'contagem', 'vai']);
    expect(toques[1]!.passo - toques[0]!.passo).toBe(PASSOS_POR_SEGUNDO);
    expect(toques[2]!.passo - toques[1]!.passo).toBe(PASSOS_POR_SEGUNDO);
  });

  it('a bomba do motor de verdade: um "bomba" ao soltar, uma explosão quando estoura, nada no meio', () => {
    let m = partida();
    for (let i = 0; i < 3 * PASSOS_POR_SEGUNDO; i++) m = passo(m);
    let anterior = project(m);
    m = aplicarEntrada(m, 'eu', { dir: null, bomba: true });
    const ouvidos: string[] = [];
    for (let i = 0; i < 70 && ouvidos.filter((n) => n === 'explosao').length === 0; i++) {
      m = passo(m);
      const v = project(m);
      ouvidos.push(...nomes(sonsDoQuadro(v, anterior, 'eu')));
      anterior = v;
    }
    expect(ouvidos.filter((n) => n === 'bomba')).toHaveLength(1);
    expect(ouvidos.filter((n) => n === 'explosao')).toHaveLength(1);
    expect(ouvidos.indexOf('bomba')).toBeLessThan(ouvidos.indexOf('explosao'));
  });

  it('caixa que virou chão soa; parede nova e virada de rodada, não', () => {
    const antes = quadro(99, [], { grade: '0220' });
    expect(nomes(sonsDoQuadro(quadro(100, [], { grade: '0020' }), antes, 'eu'))).toEqual(['caixa']);
    expect(sonsDoQuadro(quadro(100, [], { grade: '0120' }), antes, 'eu')).toEqual([]);
    expect(sonsDoQuadro(quadro(100, [], { grade: '0000', rodada: 2, fase: 'CONTAGEM' }), antes, 'eu')).toEqual([]);
    // A grade pode vir por fora (o servidor só a manda quando muda).
    expect(nomes(sonsDoQuadro(quadro(100), quadro(99), 'eu', '0220', '0020'))).toEqual(['caixa']);
  });

  it('a arena começando a fechar toca o alarme uma vez', () => {
    const antes = quadro(99, [], { fechaNoPasso: 100 });
    expect(nomes(sonsDoQuadro(quadro(100, [], { fechaNoPasso: 100 }), antes, 'eu'))).toEqual(['fechando']);
    expect(sonsDoQuadro(quadro(101, [], { fechaNoPasso: 100 }), quadro(100, [], { fechaNoPasso: 100 }), 'eu')).toEqual([]);
  });

  it('bomba arremessada: quica quando ganha casas, pousa quando deixa de voar', () => {
    const bomba = { id: 1, x: 5, y: 5, dono: 'eu', alcance: 2, explodeNoPasso: 500, deslize: null, carregadaPor: null };
    const voando = { ...bomba, voo: { dir: 'DIREITA' as const, deX: 3, deY: 5, casas: 2, progresso: 1500 } };
    const quicou = { ...bomba, x: 6, voo: { ...voando.voo, casas: 3, progresso: 2000 } };
    const pousou = { ...bomba, voo: null };
    const antes = quadro(99, [], { bombas: [voando] });
    expect(nomes(sonsDoQuadro(quadro(100, [], { bombas: [quicou] }), antes, 'eu'))).toEqual(['quique']);
    expect(nomes(sonsDoQuadro(quadro(100, [], { bombas: [pousou] }), antes, 'eu'))).toEqual(['pouso']);
    // Explodiu no ar (sumiu): nem um, nem outro.
    expect(sonsDoQuadro(quadro(100, [], { bombas: [] }), antes, 'eu')).toEqual([]);
  });

  it('fim da rodada: venci, perdi, empatou — e espera a morte que o decidiu', () => {
    const antes = quadro(99);
    const fim = (vencedor: string | null, eventos: Evento[] = []): SomPedido[] =>
      sonsDoQuadro(quadro(100, eventos, { fase: 'FIM_DA_RODADA', vencedorDaRodada: vencedor }), antes, 'eu');
    expect(nomes(fim('eu'))).toEqual(['venceuRodada']);
    expect(nomes(fim('outro'))).toEqual(['perdeuRodada']);
    expect(nomes(fim(null))).toEqual(['empate']);
    const comMorte = fim('outro', [{ tipo: 'MORTE', playerId: 'eu', autor: 'outro' }]);
    expect(nomes(comMorte)).toEqual(['morri', 'perdeuRodada']);
    expect(comMorte[1]!.atraso!).toBeGreaterThan(fim('outro')[0]!.atraso!);
    // Só na virada: o quadro seguinte, ainda no fim da rodada, não repete.
    const depois = quadro(101, [], { fase: 'FIM_DA_RODADA', vencedorDaRodada: 'eu' });
    expect(sonsDoQuadro(depois, quadro(100, [], { fase: 'FIM_DA_RODADA', vencedorDaRodada: 'eu' }), 'eu')).toEqual([]);
  });

  it('fim da partida: fanfarra para o campeão, derrota para os outros, vitória recuada para quem assiste', () => {
    const antes = quadro(99, [], { fase: 'FIM_DA_RODADA', vencedorDaRodada: 'eu' });
    const fim = (campeao: string | null, eu: string | null): SomPedido[] =>
      sonsDoQuadro(quadro(100, [], { fase: 'FIM_DA_RODADA', vencedorDaRodada: 'eu', endReason: 'VITORIA', campeao }), antes, eu);
    expect(nomes(fim('eu', 'eu'))).toEqual(['venceuPartida']);
    expect(nomes(fim('outro', 'eu'))).toEqual(['perdeuPartida']);
    const assistindo = fim('outro', 'visitante');
    expect(nomes(assistindo)).toEqual(['venceuPartida']);
    expect(assistindo[0]!.volume).toBeLessThan(1);
  });
});

describe('a memória dos quadros', () => {
  it('o retrato da sala que chega antes do quadro, com o mesmo passo, não cala o quadro', () => {
    const memoria = criarMemoriaDosQuadros();
    const q99 = quadro(99);
    expect(memoria.receber(q99, null)).not.toBeNull();
    // O retrato (`room:state`) pôs na arena o passo 100 sem passar pelo som…
    const doRetrato = quadro(100, [ex(7, 6)], { endReason: 'VITORIA', campeao: 'eu', grade: '00' });
    // …e o quadro do mesmo passo chega logo depois, com a tela já no passo 100.
    const q100 = quadro(100, [ex(7, 6)], { endReason: 'VITORIA', campeao: 'eu' });
    const novo = memoria.receber(q100, doRetrato);
    expect(novo).not.toBeNull();
    expect(novo!.base).toBe(q99);
    expect(nomes(sonsDoQuadro(q100, novo!.base, 'eu', novo!.gradeDaBase, novo!.grade))).toEqual(['explosao', 'venceuPartida']);
    // E não repete: nem o mesmo quadro, nem o retrato reenviado.
    expect(memoria.receber(q100, doRetrato)).toBeNull();
    expect(memoria.receber(doRetrato, q100)).toBeNull();
  });

  it('guarda a grade entre os quadros: a caixa quebrada soa mesmo com a grade vindo só de vez em quando', () => {
    const memoria = criarMemoriaDosQuadros();
    // Entrei pela sala: a tela tem o retrato, com a grade.
    const retrato = quadro(98, [], { grade: '0220', gradeVersao: 5 });
    const q99 = quadro(99, [], { gradeVersao: 5 });
    const a = memoria.receber(q99, retrato)!;
    expect(sonsDoQuadro(q99, a.base, 'eu', a.gradeDaBase, a.grade)).toEqual([]);
    // Vários quadros sem grade, e então a caixa quebra.
    const q100 = quadro(100, [], { gradeVersao: 5 });
    memoria.receber(q100, q99);
    const q101 = quadro(101, [ex(1, 0)], { grade: '0020', gradeVersao: 6 });
    const b = memoria.receber(q101, q100)!;
    expect(nomes(sonsDoQuadro(q101, b.base, 'eu', b.gradeDaBase, b.grade))).toEqual(['explosao', 'caixa']);
  });

  it('a grade que só veio no retrato (o quadro do mesmo passo vem sem ela) ainda rende o som da caixa', () => {
    const memoria = criarMemoriaDosQuadros();
    const q99 = quadro(99, [], { grade: '0220', gradeVersao: 5 });
    memoria.receber(q99, null);
    const doRetrato = quadro(100, [], { grade: '0020', gradeVersao: 6 });
    const q100 = quadro(100, [], { gradeVersao: 6 });
    const novo = memoria.receber(q100, doRetrato)!;
    expect(nomes(sonsDoQuadro(q100, novo.base, 'eu', novo.gradeDaBase, novo.grade))).toEqual(['caixa']);
  });

  it('o anfitrião encerra entre dois passos: o retrato repete o passo e só o fim soa', () => {
    const memoria = criarMemoriaDosQuadros();
    let m = partida();
    for (let i = 0; i < 70; i++) m = passo(m);
    const ultimo = project(m, false);
    memoria.receber(ultimo, null);
    const encerrada = project(endMatch(m, 'ENCERRADA_PELO_HOST'));
    const novo = memoria.receber(encerrada, ultimo)!;
    expect(novo.repetido).toBe(true);
    expect(nomes(sonsDoQuadro(encerrada, novo.base, 'eu', novo.gradeDaBase, novo.grade))).toEqual(['empate']);
  });

  it('partida nova não herda a memória da anterior', () => {
    const memoria = criarMemoriaDosQuadros();
    memoria.receber(quadro(500), null);
    const nova = { ...quadro(1, [], { fase: 'CONTAGEM' }), matchId: 'm2' };
    const novo = memoria.receber(nova, quadro(500));
    expect(novo).not.toBeNull();
    expect(novo!.base).toBeNull();
  });
});

describe('vibracaoDoQuadro', () => {
  it('vibra na própria morte e na explosão que passou raspando; longe, não', () => {
    expect(vibracaoDoQuadro(quadro(100, [{ tipo: 'MORTE', playerId: 'eu', autor: null }]), 'eu')).toEqual([30, 50, 90]);
    expect(vibracaoDoQuadro(quadro(100, [ex(8, 6)]), 'eu')).toBe(25);
    expect(vibracaoDoQuadro(quadro(100, [ex(12, 6)]), 'eu')).toBeNull();
    expect(vibracaoDoQuadro(quadro(100, [{ tipo: 'MORTE', playerId: 'outro', autor: 'eu' }]), 'eu')).toBeNull();
    expect(vibracaoDoQuadro(quadro(100, [ex(7, 6)]), null)).toBeNull();
  });
});
