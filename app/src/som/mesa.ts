/**
 * A mesa de som: decide SE um pedido vira som, e com que força.
 *
 * Três regras, todas para o caso ruim — a tela cheia de bomba:
 *   - antirrepetição: o mesmo som pedido de novo em cima do anterior é
 *     descartado (colado) ou atenuado (seguido), em vez de somado;
 *   - teto de vozes: passou do limite, o som menos importante e mais velho cede
 *     a vez — ou o novo nem entra, se for ele o menos importante;
 *   - cada voz solta os próprios nós quando a última fonte dela para.
 *
 * Não sabe de DOM nem de relógio de parede: recebe o contexto e o instante,
 * então a mesma mesa roda num `OfflineAudioContext` para a medição.
 */

import { RECEITAS } from './sons';
import type { NomeDoSom, OpcoesDoSom } from './tipos';

/** Vozes ao mesmo tempo. Cada voz tem de 2 a 12 nós; 12 vozes é folga para um celular mediano. */
export const TETO_DE_VOZES = 12;

interface Ficha {
  /** Ganho da voz: é aqui que os sons se equilibram entre si, sem mexer na receita. */
  ganho: number;
  /** 0 enfeite, 1 ação, 2 explosão e aviso, 3 o que não pode faltar (a própria morte, os fins). */
  prioridade: 0 | 1 | 2 | 3;
  /** Pedido de novo antes disto (s): descartado. */
  colado: number;
  /** Pedido de novo antes disto (s): atenuado, tanto mais quanto mais perto. */
  seguido: number;
}

const ficha = (ganho: number, prioridade: Ficha['prioridade'], colado = 0.03, seguido = Math.max(colado, 0.09)): Ficha => ({
  ganho,
  prioridade,
  colado,
  seguido,
});

/**
 * O equilíbrio entre os sons. Os ganhos saíram da medição (ver o relatório da
 * rodada): a explosão é a referência, a interface fica bem abaixo dela, e o
 * que toca muitas vezes seguidas (bloco, caixa, clique) fica abaixo do resto.
 */
export const FICHAS: Record<NomeDoSom, Ficha> = {
  clique: ficha(1, 1, 0.04),
  alternar: ficha(1, 1, 0.05),
  entrou: ficha(1, 1, 0.1, 0.3),
  saiu: ficha(1, 1, 0.1, 0.3),
  pronto: ficha(1, 1, 0.1, 0.3),
  chat: ficha(1.3, 1, 0.12, 0.4),
  erro: ficha(0.55, 2, 0.15, 0.4),
  aviso: ficha(1, 1, 0.15, 0.5),
  contagem: ficha(1, 3, 0.2),
  vai: ficha(0.55, 3, 0.2),
  bomba: ficha(0.85, 1, 0.03, 0.08),
  explosao: ficha(0.5, 2, 0.02, 0.16),
  caixa: ficha(1, 0, 0.04, 0.12),
  pegou: ficha(1, 1, 0.03, 0.1),
  caveira: ficha(0.7, 2, 0.05, 0.2),
  passou: ficha(1.3, 1, 0.05, 0.2),
  chute: ficha(0.7, 1, 0.03, 0.1),
  levantou: ficha(1.5, 1, 0.03, 0.1),
  arremesso: ficha(1, 1, 0.03, 0.1),
  quique: ficha(1, 0, 0.03, 0.1),
  pouso: ficha(0.8, 0, 0.03, 0.1),
  morte: ficha(1, 2, 0.04, 0.15),
  morri: ficha(0.62, 3, 0.3),
  voltou: ficha(1, 2, 0.1, 0.3),
  fechando: ficha(0.62, 3, 0.5),
  bloco: ficha(0.8, 0, 0.05, 0.15),
  venceuRodada: ficha(0.8, 3, 0.5),
  perdeuRodada: ficha(1, 3, 0.5),
  empate: ficha(1, 3, 0.5),
  venceuPartida: ficha(0.9, 3, 1),
  perdeuPartida: ficha(1, 3, 1),
};

/** Quanto sobra de um som repetido em cima do anterior (o resto volta linear até `seguido`). */
const PISO_DO_SEGUIDO = 0.4;

interface Voz {
  nome: NomeDoSom;
  prioridade: number;
  inicio: number;
  fim: number;
  saida: GainNode;
  pan: StereoPannerNode | null;
  fontes: AudioScheduledSourceNode[];
  /** Fontes que ainda não pararam. */
  vivas: number;
  solta: boolean;
}

export interface Mesa {
  /**
   * Pede um som para o instante `quando` (no relógio do contexto). Devolve se
   * ele entrou: `false` é descarte por repetição ou por teto de vozes.
   */
  tocar(nome: NomeDoSom, opcoes: OpcoesDoSom | undefined, quando: number): boolean;
  /** Corta tudo o que está soando (a aba sumiu, o jogador calou o som). */
  calar(quando: number): void;
  /** Para conferência: vozes soando, e quantas foram criadas, soltas e recusadas até aqui. */
  conta(): { vozes: number; criadas: number; soltas: number; recusadas: number; fontes: number; paradas: number };
}

export function criarMesa(ctx: BaseAudioContext, entrada: AudioNode, acaso: () => number = Math.random): Mesa {
  const vozes: Voz[] = [];
  const ultima = new Map<string, number>();
  const conta = { criadas: 0, soltas: 0, recusadas: 0, fontes: 0, paradas: 0 };
  const temPan = typeof ctx.createStereoPanner === 'function';

  const soltar = (v: Voz): void => {
    if (v.solta) return;
    v.solta = true;
    v.saida.disconnect();
    v.pan?.disconnect();
    const i = vozes.indexOf(v);
    if (i >= 0) vozes.splice(i, 1);
    conta.soltas += 1;
  };

  /** Tira uma voz do ar em 20 ms: mais curto que isso estala, mais longo embola. */
  const cortar = (v: Voz, quando: number): void => {
    const g = v.saida.gain;
    g.cancelScheduledValues(quando);
    g.setValueAtTime(g.value, quando);
    g.linearRampToValueAtTime(0, quando + 0.02);
    for (const f of v.fontes) {
      try {
        f.stop(quando + 0.025);
      } catch {
        // Safari antigo reclama de um segundo `stop`; a fonte para no horário que já tinha.
      }
    }
    v.fim = quando + 0.025;
  };

  /** Abre vaga para um som desta prioridade, se couber. */
  const abrirVaga = (prioridade: number, quando: number): boolean => {
    // O `ended` só chega com o contexto andando; a conta por horário vale também na medição.
    let soando = 0;
    let cede: Voz | null = null;
    for (const v of vozes) {
      if (v.fim <= quando) continue;
      soando += 1;
      if (!cede || v.prioridade < cede.prioridade || (v.prioridade === cede.prioridade && v.inicio < cede.inicio)) cede = v;
    }
    if (soando < TETO_DE_VOZES) return true;
    if (!cede || cede.prioridade > prioridade) return false;
    cortar(cede, quando);
    return true;
  };

  return {
    tocar(nome, opcoes, quando) {
      const f = FICHAS[nome];
      const variante = opcoes?.variante ?? 0;
      let volume = Math.min(1, Math.max(0, opcoes?.volume ?? 1));
      if (volume <= 0.001) return false;

      // A réplica da explosão conta à parte: ela É a repetição, só que desenhada.
      const chave = nome === 'explosao' && variante === 1 ? 'replica' : nome;
      const desde = quando - (ultima.get(chave) ?? -10);
      if (desde < f.colado) {
        conta.recusadas += 1;
        return false;
      }
      if (desde < f.seguido) volume *= PISO_DO_SEGUIDO + (1 - PISO_DO_SEGUIDO) * (desde / f.seguido);

      if (!abrirVaga(f.prioridade, quando)) {
        conta.recusadas += 1;
        return false;
      }
      ultima.set(chave, quando);

      const saida = ctx.createGain();
      saida.gain.value = volume * f.ganho;
      const lado = Math.min(1, Math.max(-1, opcoes?.pan ?? 0));
      let pan: StereoPannerNode | null = null;
      if (temPan && Math.abs(lado) > 0.02) {
        pan = ctx.createStereoPanner();
        pan.pan.value = lado;
        saida.connect(pan).connect(entrada);
      } else {
        saida.connect(entrada);
      }

      const voz: Voz = { nome, prioridade: f.prioridade, inicio: quando, fim: quando, saida, pan, fontes: [], vivas: 0, solta: false };
      vozes.push(voz);
      conta.criadas += 1;
      voz.fim = RECEITAS[nome](ctx, saida, quando, {
        variante,
        acaso,
        fonte(n) {
          voz.fontes.push(n);
          voz.vivas += 1;
          conta.fontes += 1;
          n.onended = () => {
            conta.paradas += 1;
            voz.vivas -= 1;
            if (voz.vivas === 0) soltar(voz);
          };
        },
      });
      // Receita sem fonte nenhuma não tem quem avise o fim.
      if (voz.vivas === 0) soltar(voz);
      return true;
    },

    calar(quando) {
      for (const v of vozes) cortar(v, quando);
    },

    conta: () => ({ vozes: vozes.length, ...conta }),
  };
}
