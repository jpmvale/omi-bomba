/**
 * Como um corpo anda pela grade — a regra inteira, num lugar só.
 *
 * Mora fora do `engine` porque o cliente também a roda: para o próprio boneco
 * responder na hora em que a tecla desce, o navegador anda com ele por conta
 * própria e depois se acerta com o servidor (`app/src/jogo/previsao.ts`). Se
 * as duas pontas andassem por regras diferentes, o acerto viraria tranco.
 *
 * - segurando a direção, anda; soltando, para onde está, mesmo entre duas
 *   casas (`paraAoSoltar`, gente) ou termina a casa em que estava (bot);
 * - inverter no meio do caminho vale na hora (é o "ops, volta" de quem viu a
 *   bomba), desde que a casa de onde saiu não tenha uma bomba;
 * - virar para o lado no meio do caminho vale ao chegar no centro da casa;
 * - o toque (a última direção apertada) vale por `TOQUE_PASSOS` mesmo depois
 *   de solto: o toque rápido não se perde entre dois passos, e a curva pedida
 *   um pouco antes da esquina é feita nela;
 * - a curva pedida DEPOIS da esquina (sem saída na casa da frente) recua até
 *   a esquina e é feita nela (`curvaPerdida`).
 *
 * A sobra de um passo que chega no centro continua no mesmo passo, senão a
 * velocidade dependeria de quantos centros a pessoa atravessa.
 */

import { UNIDADE, VELOCIDADE_BASE, VELOCIDADE_LENTA, VELOCIDADE_POR_NIVEL } from './constantes.js';
import { DELTA, OPOSTA } from './mapa.js';
import type { Dir, JogadorNoJogo } from './types.js';

/** O que o movimento lê e escreve de um jogador. */
export type Andante = Pick<JogadorNoJogo, 'x' | 'y' | 'mov' | 'olhando' | 'querDir' | 'toque' | 'maldicao' | 'velocidade' | 'paraAoSoltar'>;

export const velocidadeDe = (j: Pick<JogadorNoJogo, 'maldicao' | 'velocidade'>): number =>
  j.maldicao?.tipo === 'LENTO' ? VELOCIDADE_LENTA : VELOCIDADE_BASE + j.velocidade * VELOCIDADE_POR_NIVEL;

/**
 * Um passo de caminhada. `livre` diz se dá para entrar numa casa; `esbarrou`
 * é chamado quando a pessoa quer andar e a casa à frente está ocupada (é
 * onde o motor chuta a bomba).
 */
export function moverJogador(
  j: Andante,
  agora: number,
  livre: (x: number, y: number) => boolean,
  esbarrou?: (d: Dir) => void,
): void {
  // A caveira de direcional invertido troca cada direção pela oposta.
  const inv = (d: Dir | null): Dir | null => (d !== null && j.maldicao?.tipo === 'INVERTIDO' ? OPOSTA[d] : d);
  if (j.toque && j.toque.ate < agora) j.toque = null;
  const segurada = inv(j.querDir);
  let tocada = inv(j.toque?.dir ?? null);
  const usarToque = (d: Dir): void => {
    if (d === tocada) {
      j.toque = null;
      tocada = null;
    }
  };

  let resto = velocidadeDe(j);
  let inverteu = false;

  while (resto > 0) {
    // Gente que soltou a direção para onde está, mesmo entre duas casas.
    if (j.mov && j.paraAoSoltar && segurada === null && tocada === null) break;
    if (!j.mov) {
      // Parado no centro: o toque pedido vale antes da tecla segurada (é a
      // curva que a pessoa pediu); se ele não tem saída, vale a segurada.
      const opcoes = [tocada, segurada].filter((d): d is Dir => d !== null);
      const d = opcoes.find((o) => {
        const [dx, dy] = DELTA[o];
        return livre(j.x + dx, j.y + dy);
      });
      if (!d) {
        const frente = segurada ?? tocada;
        if (frente) {
          j.olhando = frente;
          esbarrou?.(frente);
        }
        break;
      }
      usarToque(d);
      j.olhando = d;
      j.mov = { dir: d, progresso: 0 };
    } else if (!inverteu && livre(j.x, j.y) && curvaPerdida(j.x, j.y, j.mov.dir, j.mov.progresso, tocada, segurada, livre)) {
      // Recua até o centro da casa de onde saiu, olhando para a curva; lá,
      // o toque ainda valendo faz a curva com o que sobrar do passo. Recua
      // sem trocar o rumo: a tecla que seguia segurada (→ enquanto se toca
      // ↓) não vira meia-volta e não desfaz a curva.
      j.olhando = tocada!;
      // O toque segura até chegar à esquina: lento, o recuo passa do prazo.
      if (j.toque && j.toque.ate <= agora) j.toque = { ...j.toque, ate: agora + 1 };
      const recua = Math.min(resto, j.mov.progresso);
      j.mov.progresso -= recua;
      resto -= recua;
      if (j.mov.progresso === 0) j.mov = null;
      continue;
    } else if (!inverteu) {
      const volta = OPOSTA[j.mov.dir];
      if (segurada === volta || tocada === volta) {
        inverteu = true;
        if (livre(j.x, j.y)) {
          usarToque(volta);
          const [dx, dy] = DELTA[j.mov.dir];
          j.x += dx;
          j.y += dy;
          j.mov = { dir: volta, progresso: UNIDADE - j.mov.progresso };
          j.olhando = volta;
        }
      }
    }

    const anda = Math.min(resto, UNIDADE - j.mov.progresso);
    j.mov.progresso += anda;
    resto -= anda;

    if (j.mov.progresso >= UNIDADE) {
      const [dx, dy] = DELTA[j.mov.dir];
      j.x += dx;
      j.y += dy;
      j.mov = null;
      // Quem deu meia-volta para no centro da casa a que voltou, sem levar a
      // sobra adiante: voltar é "voltar para ESTA casa". Levando a sobra, o
      // bot que voltava para virar de lado passava do ponto, voltava de
      // novo e ficava tremendo no lugar. Para a pessoa é um passo só.
      if ((segurada === null && tocada === null) || inverteu) break;
    }
  }
}

/**
 * A curva pedida logo DEPOIS da esquina: andando, a pessoa aperta para o lado
 * quando já passou um pouco do centro da casa em que podia virar, e a casa da
 * frente não tem saída para aquele lado (é pilar). Sem ajuda, o boneco seguia
 * até o pilar e parava de cara para ele, e a pessoa tinha de voltar à mão.
 * Com ajuda, recua até o centro de onde saiu e vira ali: é o espelho do
 * toque, que perdoa a curva pedida um pouco ANTES da esquina.
 *
 * Até meia casa sempre; além disso só para quem não segue segurando o rumo
 * (parado entre duas casas, por exemplo). E só com
 * tecla apertada agora (`tocada`), nunca com a que já vinha segurada: quem
 * segura → e toca ↑ para subir não pode ser puxado de volta para a fileira
 * de baixo assim que começa a subir. O bot não guarda toque, então nunca é
 * ajudado: anda o que decidiu.
 */
function curvaPerdida(
  x: number,
  y: number,
  rumo: Dir,
  progresso: number,
  tocada: Dir | null,
  segurada: Dir | null,
  livre: (x: number, y: number) => boolean,
): boolean {
  if (tocada === null || tocada === rumo || tocada === OPOSTA[rumo]) return false;
  // Passada meia casa, só recua quem não segue segurando o rumo: quem segura
  // → e toca ↑ já perto da casa seguinte está pedindo a PRÓXIMA esquina (o
  // toque o leva até lá); quem parou entre duas casas e aperta ↑ quer a mais
  // perto que tem saída.
  if (progresso >= UNIDADE / 2 && segurada === rumo) return false;
  const [dx, dy] = DELTA[rumo];
  const [lx, ly] = DELTA[tocada];
  return livre(x + lx, y + ly) && !livre(x + dx + lx, y + dy + ly);
}
