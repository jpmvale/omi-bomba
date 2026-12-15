/**
 * Do quadro da partida para a lista de sons — a parte PURA do som do jogo.
 *
 * Duas fontes: os `eventos` do quadro (o motor já diz o que aconteceu: bomba,
 * explosão, morte…) e o que só se vê comparando com o quadro anterior (a fase
 * que virou, a contagem que andou, a caixa que sumiu da grade, a bomba que
 * quicou). Quem toca é a fachada; aqui só se decide o quê, de que lado e com
 * que presença — o que é do próprio jogador soa cheio, o dos outros, recuado.
 */

import { ALTURA, LARGURA, PASSOS_POR_SEGUNDO, anelEm, type JogadorVisto, type MatchView } from '@omi-bomba/rules';
import { VARIANTE_DO_ITEM } from './sons';
import type { NomeDoSom } from './tipos';

export interface SomPedido {
  nome: NomeDoSom;
  /** De -1 (esquerda) a 1 (direita). */
  pan: number;
  /** De 0 a 1. */
  volume: number;
  /** Segundos de espera antes de soar. */
  atraso?: number;
  /** A versão do som (ver `OpcoesDoSom.variante`). */
  variante?: number;
}

/** O quanto o som vai para o lado: a arena inteira cabe em ±0,7, nunca um ouvido só. */
const PAN_MAXIMO = 0.7;
/** O que é do próprio jogador fica mais no centro: é ele quem fez, não veio de um canto. */
const PAN_PROPRIO = 0.5;
/** Presença do que é dos outros, frente ao que é meu (1). */
const DOS_OUTROS = 0.5;

/**
 * Salto de passos acima do qual o quadro anterior não serve de comparação
 * (o servidor recupera no máximo 4 por quadro; mais que isso é reconexão ou
 * aba que dormiu). Sem comparação não há transição: nada de "vai!" atrasado.
 */
const SALTO_MAXIMO = 12;

/** A diagonal da arena: a maior distância que existe. */
const LONGE = Math.hypot(LARGURA - 1, ALTURA - 1);

export const panDaColuna = (x: number): number =>
  Math.max(-1, Math.min(1, (x / (LARGURA - 1)) * 2 - 1)) * PAN_MAXIMO;

/** Onde o jogador está, em casas: vivo na arena, morto na borda. */
function casaDe(j: JogadorVisto): [number, number] {
  if (!j.vivo && j.fantasma) {
    const [x, y] = anelEm(j.fantasma.anel);
    return [x, y];
  }
  return [j.x, j.y];
}

/**
 * Os sons deste quadro. `anterior` é o último quadro que JÁ SOOU (ou `null`);
 * `gradeAnterior` e `grade` são as grades dos dois, quando o chamador as
 * guardou à parte (o servidor só manda a grade no quadro em que ela muda).
 *
 * Quadro repetido ou velho devolve lista vazia. Quadro sem anterior que sirva
 * só rende os próprios eventos — que são de agora —, nunca uma transição. E o
 * mesmo passo com outro desfecho (o anfitrião encerrou a partida entre dois
 * passos) só rende a transição: os eventos dele já soaram.
 */
export function sonsDoQuadro(
  v: MatchView,
  anterior: MatchView | null,
  eu: string | null,
  gradeAnterior: string | undefined = anterior?.grade,
  grade: string | undefined = v.grade,
): SomPedido[] {
  const mesma = anterior !== null && anterior.matchId === v.matchId;
  // Partida já encerrada, vista pela primeira vez (recarregou na tela do fim):
  // os eventos que ela carrega são do último passo, de minutos atrás.
  if (!mesma) {
    if (v.endReason !== null) return [];
  } else if (v.passo < anterior.passo || (v.passo === anterior.passo && v.endReason === anterior.endReason)) {
    return [];
  }
  const repetido = mesma && v.passo === anterior.passo;
  const antes = mesma && v.passo - anterior.passo <= SALTO_MAXIMO ? anterior : null;

  const sons: SomPedido[] = [];
  const jogador = (id: string): JogadorVisto | undefined => v.jogadores.find((j) => j.id === id);
  const eumesmo = eu === null ? undefined : jogador(eu);
  const jogo = eumesmo !== undefined;
  const minhaCasa = eumesmo ? casaDe(eumesmo) : null;

  /** Presença por distância: 1 colado em mim, `minimo` do outro lado da arena. Sem mim, o meio-termo. */
  const porDistancia = (x: number, y: number, minimo: number): number => {
    if (!minhaCasa) return (1 + minimo) / 2;
    const d = Math.min(1, Math.hypot(x - minhaCasa[0], y - minhaCasa[1]) / LONGE);
    return 1 - (1 - minimo) * d;
  };

  /** Um som de alguém: do lado em que ele está, cheio se sou eu. */
  const de = (id: string, nome: NomeDoSom, outros = DOS_OUTROS, variante?: number): void => {
    const j = jogador(id);
    const pan = j ? panDaColuna(casaDe(j)[0]) : 0;
    const meu = id === eu;
    const som: SomPedido = { nome, pan: meu ? pan * PAN_PROPRIO : pan, volume: meu ? 1 : outros };
    if (variante !== undefined) som.variante = variante;
    sons.push(som);
  };

  // ---- os eventos do quadro -------------------------------------------------

  let explosoes = 0;
  let explosaoX = 0;
  let explosaoPerto = 0;
  let blocos = 0;
  let blocoX = 0;
  let blocoPerto = 0;
  let morri = false;
  let mortes = 0;

  for (const e of repetido ? [] : v.eventos) {
    switch (e.tipo) {
      case 'EXPLOSAO':
        explosoes += 1;
        explosaoX += e.x;
        explosaoPerto = Math.max(explosaoPerto, porDistancia(e.x, e.y, 0.55));
        break;
      case 'FECHOU':
        blocos += 1;
        blocoX += e.x;
        blocoPerto = Math.max(blocoPerto, porDistancia(e.x, e.y, 0.45));
        break;
      case 'MORTE':
        mortes += 1;
        if (e.playerId === eu) {
          morri = true;
          de(e.playerId, 'morri');
        } else {
          // Fui eu que peguei: soa mais perto.
          de(e.playerId, 'morte', e.autor === eu ? 0.9 : 0.7);
        }
        break;
      case 'BOMBA':
        de(e.playerId, 'bomba', 0.45);
        break;
      case 'CHUTE':
        de(e.playerId, 'chute');
        break;
      case 'LEVANTOU':
        de(e.playerId, 'levantou', 0.45);
        break;
      case 'ARREMESSO':
        de(e.playerId, 'arremesso');
        break;
      case 'VOLTOU':
        de(e.playerId, 'voltou', 0.7);
        break;
      case 'PEGOU':
        // A caveira vem com um evento de maldição no mesmo passo: é ele que soa.
        if (e.item !== 'CAVEIRA') de(e.playerId, 'pegou', 0.4, VARIANTE_DO_ITEM[e.item]);
        break;
      case 'MALDICAO':
        // Recebi (do chão ou de alguém): o som azedo. Passei adiante: o alívio.
        if (e.de !== null && e.de === eu) de(e.de, 'passou');
        else if (e.playerId === eu || e.de === null) de(e.playerId, 'caveira', 0.45);
        else de(e.playerId, 'passou', 0.4);
        break;
    }
  }

  if (explosoes > 0) {
    // Uma corrente é UMA explosão um pouco maior e até duas réplicas, não a soma de todas.
    const pan = panDaColuna(explosaoX / explosoes);
    const volume = Math.min(1, explosaoPerto * (1 + 0.05 * Math.min(explosoes - 1, 4)));
    sons.push({ nome: 'explosao', pan, volume });
    if (explosoes >= 2) sons.push({ nome: 'explosao', pan: pan * 0.6, volume: volume * 0.55, atraso: 0.07, variante: 1 });
    if (explosoes >= 4) sons.push({ nome: 'explosao', pan: -pan * 0.6, volume: volume * 0.42, atraso: 0.15, variante: 1 });
  }
  if (blocos > 0) sons.push({ nome: 'bloco', pan: panDaColuna(blocoX / blocos), volume: blocoPerto });

  // ---- o que só se vê comparando com o quadro anterior ----------------------

  if (antes) {
    const mesmaRodada = antes.rodada === v.rodada;

    // Caixa que virou chão. Só dentro da mesma rodada: na virada a grade inteira é outra.
    if (grade && gradeAnterior && mesmaRodada && grade !== gradeAnterior && gradeAnterior.length === grade.length) {
      let caixas = 0;
      let somaX = 0;
      let perto = 0;
      for (let i = 0; i < grade.length; i++) {
        if (gradeAnterior.charCodeAt(i) !== 50 || grade.charCodeAt(i) !== 48) continue; // '2' → '0'
        const x = i % LARGURA;
        caixas += 1;
        somaX += x;
        perto = Math.max(perto, porDistancia(x, Math.floor(i / LARGURA), 0.5));
      }
      if (caixas > 0) {
        // Um nada depois da explosão que a quebrou, para as duas se ouvirem.
        sons.push({ nome: 'caixa', pan: panDaColuna(somaX / caixas), volume: Math.min(1, perto * (0.8 + 0.07 * Math.min(caixas, 3))), atraso: 0.05 });
      }
    }

    // Bomba no ar: `casas` cresceu, quicou; deixou de voar e continua ali, pousou.
    for (const b of antes.bombas) {
      if (!b.voo) continue;
      const agora = v.bombas.find((x) => x.id === b.id);
      if (!agora) continue;
      const presenca = (b.dono === eu ? 1 : 0.6) * porDistancia(agora.x, agora.y, 0.6);
      if (agora.voo && agora.voo.casas > b.voo.casas) sons.push({ nome: 'quique', pan: panDaColuna(b.x), volume: 0.85 * presenca });
      else if (!agora.voo && agora.carregadaPor === null) sons.push({ nome: 'pouso', pan: panDaColuna(agora.x), volume: 0.8 * presenca });
    }

    // A contagem. O "3" não tem quadro próprio (o passo 0 chega no retrato da
    // sala), então cada toque sai no primeiro quadro DEPOIS da virada do
    // segundo — e o "vai!" espera o mesmo passo, para o compasso ficar inteiro.
    if (v.fase === 'CONTAGEM' && antes.fase === 'CONTAGEM' && mesmaRodada) {
      const virada = Math.floor((antes.faseAtePasso - antes.passo) / PASSOS_POR_SEGUNDO) * PASSOS_POR_SEGUNDO;
      const numero = virada / PASSOS_POR_SEGUNDO;
      if (numero >= 1 && numero <= 3 && v.faseAtePasso - v.passo < virada) {
        sons.push({ nome: 'contagem', pan: 0, volume: 0.9, variante: numero });
      }
    }
    if (antes.fase === 'CONTAGEM' && v.fase === 'JOGANDO' && mesmaRodada) {
      sons.push({ nome: 'vai', pan: 0, volume: 1, atraso: 1 / PASSOS_POR_SEGUNDO });
    }

    // A arena começou a fechar.
    if (v.fase === 'JOGANDO' && mesmaRodada && antes.passo < v.fechaNoPasso && v.passo >= v.fechaNoPasso) {
      sons.push({ nome: 'fechando', pan: 0, volume: 0.9 });
    }

    // Fim da rodada. Espera a explosão e a morte que a decidiram: são elas a notícia.
    if (antes.fase === 'JOGANDO' && v.fase === 'FIM_DA_RODADA' && mesmaRodada) {
      const venci = v.vencedorDaRodada !== null && v.vencedorDaRodada === eu;
      const nome: NomeDoSom = v.vencedorDaRodada === null ? 'empate' : venci || !jogo ? 'venceuRodada' : 'perdeuRodada';
      sons.push({ nome, pan: 0, volume: jogo ? 1 : 0.7, atraso: morri ? 0.75 : mortes > 0 ? 0.4 : 0.15 });
    }

    // Fim da partida (pelo placar, ou porque o anfitrião encerrou).
    if (antes.endReason === null && v.endReason !== null) {
      const nome: NomeDoSom = v.campeao === null ? 'empate' : v.campeao === eu || !jogo ? 'venceuPartida' : 'perdeuPartida';
      sons.push({ nome, pan: 0, volume: jogo ? 1 : 0.7, atraso: 0.1 });
    }
  }

  return sons;
}

/**
 * A vibração do quadro, no celular: a própria morte, e a explosão que passou
 * raspando (até duas casas, e só para quem está vivo). `null` é nada.
 */
export function vibracaoDoQuadro(v: MatchView, eu: string | null): number | number[] | null {
  if (eu === null || v.eventos.length === 0) return null;
  let perto = false;
  for (const e of v.eventos) {
    if (e.tipo === 'MORTE' && e.playerId === eu) return [30, 50, 90];
    if (e.tipo !== 'EXPLOSAO' || perto) continue;
    const j = v.jogadores.find((x) => x.id === eu);
    if (j?.vivo && Math.abs(e.x - j.x) + Math.abs(e.y - j.y) <= 2) perto = true;
  }
  return perto ? 25 : null;
}

/** O que a memória diz de um quadro novo: contra o que compará-lo. */
export interface QuadroNovo {
  /** O quadro anterior que serve de base (o mais recente entre o que já soou e o que a tela tinha). */
  base: MatchView | null;
  gradeDaBase: string | undefined;
  grade: string | undefined;
  /** Mesmo passo de um quadro que já soou, com outro desfecho: só a transição é nova. */
  repetido: boolean;
}

/**
 * A memória do que já soou.
 *
 * A tela passa o quadro que ELA tem como anterior, mas o retrato da sala
 * (`room:state`) atualiza a arena sem passar pelo som — e no passo em que a
 * partida acaba ele chega ANTES do quadro, com o mesmo passo. Confiando só na
 * tela, o último quadro pareceria repetido, e a explosão final e a fanfarra
 * ficariam mudas. Com memória própria, repetido é o que já SOOU.
 *
 * Guarda também a última grade: o servidor só a manda no quadro em que muda
 * (e, depois de um retrato, nem nesse), e é da diferença dela que sai o som
 * da caixa.
 */
export function criarMemoriaDosQuadros(): { receber(v: MatchView, anterior: MatchView | null): QuadroNovo | null } {
  let soou: MatchView | null = null;
  let sabida: { matchId: string; versao: number; grade: string } | null = null;

  return {
    /** `null` se o quadro já soou (repetido ou velho); senão, a base de comparação — e ele passa a ser o último. */
    receber(v, anterior) {
      const meu = soou !== null && soou.matchId === v.matchId ? soou : null;
      if (meu && (v.passo < meu.passo || (v.passo === meu.passo && v.endReason === meu.endReason))) return null;

      const daTela = anterior !== null && anterior.matchId === v.matchId ? anterior : null;
      const base = daTela && daTela.passo < v.passo && (!meu || daTela.passo > meu.passo) ? daTela : meu;

      const minha = sabida !== null && sabida.matchId === v.matchId ? sabida : null;
      const gradeDe = (q: MatchView | null): string | undefined =>
        q === null ? undefined : (q.grade ?? (minha !== null && minha.versao === q.gradeVersao ? minha.grade : undefined));
      // A grade deste quadro: a dele, a que eu já sabia, ou a do retrato que chegou na frente.
      const grade = gradeDe(v) ?? (daTela && daTela.gradeVersao === v.gradeVersao ? daTela.grade : undefined);
      const gradeDaBase = gradeDe(base);

      soou = v;
      if (grade !== undefined && (minha === null || minha.versao !== v.gradeVersao)) {
        sabida = { matchId: v.matchId, versao: v.gradeVersao, grade };
      }
      return { base, gradeDaBase, grade, repetido: meu !== null && meu.passo === v.passo };
    },
  };
}
