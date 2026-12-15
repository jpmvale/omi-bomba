/**
 * O estado do som (mudo, volume, vibração) e o som dos botões: as duas partes
 * do som que não dependem de `AudioContext`.
 */

import { describe, expect, it } from 'vitest';
import { somDoClique, type AlvoDoClique } from '../src/som/botoes';
import { ESTADO_PADRAO, assinarSom, definirSom, estadoDoSom, lerEstado } from '../src/som/estado';
import { FICHAS, TETO_DE_VOZES } from '../src/som/mesa';
import { NOMES_DOS_SONS } from '../src/som/sons';
import { ganhoDoVolume } from '../src/som/barra';

describe('lerEstado', () => {
  it('sem nada guardado, ou com lixo, devolve o padrão', () => {
    expect(lerEstado(null)).toEqual(ESTADO_PADRAO);
    expect(lerEstado('')).toEqual(ESTADO_PADRAO);
    expect(lerEstado('{não é json')).toEqual(ESTADO_PADRAO);
    expect(lerEstado('42')).toEqual(ESTADO_PADRAO);
    expect(lerEstado('null')).toEqual(ESTADO_PADRAO);
  });

  it('aproveita o que tem a forma certa e ignora o resto', () => {
    expect(lerEstado('{"mudo":true,"volume":"alto","vibracao":0}')).toEqual({ ...ESTADO_PADRAO, mudo: true });
    expect(lerEstado('{"volume":0.3}')).toEqual({ ...ESTADO_PADRAO, volume: 0.3 });
  });

  it('prende o volume entre 0 e 1', () => {
    expect(lerEstado('{"volume":7}').volume).toBe(1);
    expect(lerEstado('{"volume":-2}').volume).toBe(0);
    expect(lerEstado('{"volume":null}').volume).toBe(ESTADO_PADRAO.volume);
  });
});

describe('definirSom', () => {
  it('avisa quem assinou com o novo e o antigo, e só quando algo muda', () => {
    definirSom({ ...ESTADO_PADRAO });
    const avisos: [boolean, boolean][] = [];
    const sair = assinarSom((novo, antigo) => avisos.push([novo.mudo, antigo.mudo]));
    definirSom({ mudo: true });
    definirSom({ mudo: true });
    definirSom({ mudo: false });
    sair();
    definirSom({ mudo: true });
    expect(avisos).toEqual([[true, false], [false, true]]);
    expect(estadoDoSom().mudo).toBe(true);
    definirSom({ ...ESTADO_PADRAO });
  });

  it('funciona sem `localStorage` (é o caso deste teste) e não aceita valor torto', () => {
    definirSom({ volume: 3 });
    expect(estadoDoSom().volume).toBe(1);
    definirSom({ volume: Number.NaN });
    expect(estadoDoSom().volume).toBe(ESTADO_PADRAO.volume);
    definirSom({ ...ESTADO_PADRAO });
  });

  it('o objeto do estado só troca quando muda (é o que o `useSyncExternalStore` exige)', () => {
    const a = estadoDoSom();
    definirSom({ mudo: a.mudo });
    expect(estadoDoSom()).toBe(a);
  });
});

describe('a mesa', () => {
  it('todo som tem receita e ficha, com ganho e janelas que fazem sentido', () => {
    expect(NOMES_DOS_SONS.slice().sort()).toEqual(Object.keys(FICHAS).sort());
    for (const nome of NOMES_DOS_SONS) {
      const f = FICHAS[nome];
      expect(f.ganho, nome).toBeGreaterThan(0);
      expect(f.ganho, nome).toBeLessThanOrEqual(2);
      expect(f.seguido, nome).toBeGreaterThanOrEqual(f.colado);
    }
    expect(TETO_DE_VOZES).toBeGreaterThanOrEqual(8);
  });

  it('o volume é ao quadrado: metade do controle é um quarto do ganho', () => {
    expect(ganhoDoVolume(0)).toBe(0);
    expect(ganhoDoVolume(1)).toBe(1);
    expect(ganhoDoVolume(0.5)).toBeCloseTo(0.25);
  });
});

/** Um botão de mentira, com o tanto de `Element` que a decisão usa. */
function botao(atributos: Record<string, string> = {}, opcoes: { disabled?: boolean; pai?: AlvoDoClique | null; irmaos?: number } = {}): AlvoDoClique {
  const el: AlvoDoClique = {
    disabled: opcoes.disabled ?? false,
    parentElement: opcoes.pai ?? null,
    getAttribute: (nome) => atributos[nome] ?? null,
    querySelectorAll: () => ({ length: 0 }),
    closest(seletor) {
      if (seletor === '[data-som]') return 'data-som' in atributos ? el : (opcoes.pai?.closest(seletor) ?? null);
      return el;
    },
  };
  return el;
}

/** Um contêiner com `data-som` (ou sem) e N filhos com `aria-pressed`. */
function grupo(atributos: Record<string, string>, filhosMarcaveis: number): AlvoDoClique {
  const el: AlvoDoClique = {
    parentElement: null,
    getAttribute: (nome) => atributos[nome] ?? null,
    querySelectorAll: () => ({ length: filhosMarcaveis }),
    closest: (seletor) => (seletor === '[data-som]' && 'data-som' in atributos ? el : null),
  };
  return el;
}

describe('somDoClique', () => {
  it('todo botão toca o clique; o que não é botão, nada', () => {
    expect(somDoClique(botao())).toEqual({ nome: 'clique' });
    expect(somDoClique(null)).toBeNull();
    expect(somDoClique({})).toBeNull();
    const fora: AlvoDoClique = { ...botao(), closest: () => null };
    expect(somDoClique(fora)).toBeNull();
  });

  it('`data-som` troca o som, `nenhum` cala, e nome desconhecido cai no clique', () => {
    expect(somDoClique(botao({ 'data-som': 'pronto' }))).toEqual({ nome: 'pronto' });
    expect(somDoClique(botao({ 'data-som': 'nenhum' }))).toBeNull();
    expect(somDoClique(botao({ 'data-som': 'buzina' }))).toEqual({ nome: 'clique' });
    // Vale também em quem contém o botão.
    expect(somDoClique(botao({}, { pai: grupo({ 'data-som': 'nenhum' }, 0) }))).toBeNull();
  });

  it('botão desabilitado não toca', () => {
    expect(somDoClique(botao({}, { disabled: true }))).toBeNull();
    expect(somDoClique(botao({ 'aria-disabled': 'true' }))).toBeNull();
  });

  it('`alternar` sobe ao ligar e desce ao desligar (o botão ainda mostra o estado de antes)', () => {
    expect(somDoClique(botao({ 'data-som': 'alternar', 'aria-pressed': 'false' }))).toEqual({ nome: 'alternar', variante: 1 });
    expect(somDoClique(botao({ 'data-som': 'alternar', 'aria-pressed': 'true' }))).toEqual({ nome: 'alternar', variante: 0 });
    expect(somDoClique(botao({ 'data-som': 'alternar' }))).toEqual({ nome: 'alternar', variante: 1 });
  });

  it('numa escolha de um entre vários, apertar o que já está escolhido é só um clique', () => {
    const radio = botao({ 'data-som': 'alternar', role: 'radio', 'aria-checked': 'true' });
    expect(somDoClique(radio)).toEqual({ nome: 'clique' });
    const outro = botao({ 'data-som': 'alternar', role: 'radio', 'aria-checked': 'false' });
    expect(somDoClique(outro)).toEqual({ nome: 'alternar', variante: 1 });
    const segmentado = botao({ 'data-som': 'alternar', 'aria-pressed': 'true' }, { pai: grupo({}, 3) });
    expect(somDoClique(segmentado)).toEqual({ nome: 'clique' });
  });
});
