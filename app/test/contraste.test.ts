/**
 * O piso de contraste do design system: todo par texto/fundo que as telas
 * usam precisa dar 4,5:1 (WCAG AA para texto normal), e o anel de foco 3:1.
 *
 * O teste lê `app/src/estilos/tokens.css` de verdade, e não uma cópia dos
 * valores: quem mexer numa cor de texto ou de superfície e furar o piso quebra
 * aqui, e não na tela de alguém com sol na cara. Par novo de texto/fundo numa
 * tela entra na lista abaixo.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { PERSONAGENS } from '@omi-bomba/protocol';
import { FUNDO_DO_NOME, contraste, corDoNome } from '../src/components/cores';

const css = readFileSync(fileURLToPath(new URL('../src/estilos/tokens.css', import.meta.url)), 'utf8');
const tokens = new Map<string, string>();
for (const [, nome, valor] of css.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-f]{6})\s*;/gi)) tokens.set(nome!, valor!.toLowerCase());

const cor = (nome: string): string => {
  const valor = tokens.get(nome);
  if (!valor) throw new Error(`token --${nome} não existe em tokens.css (ou não é um hex de seis dígitos)`);
  return valor;
};

/** [texto, fundos em que ele é escrito]. */
const TEXTO: [string, string[]][] = [
  ['texto', ['poco', 'fundo', 'superficie', 'superficie-2', 'superficie-3', 'fogo-fundo', 'frio-fundo', 'perigo-fundo', 'sucesso-fundo', 'aviso-fundo']],
  ['texto-medio', ['poco', 'fundo', 'superficie', 'superficie-2', 'superficie-3', 'fogo-fundo', 'frio-fundo', 'perigo-fundo']],
  // O mais fraco: rótulos, dicas, o texto do campo vazio e o do botão desligado.
  ['texto-fraco', ['poco', 'fundo', 'superficie', 'superficie-2', 'superficie-3']],
  // Em cima do fogo (botão primário, peça do segmentado) o texto é escuro, nas duas pontas do gradiente.
  ['sobre-fogo', ['fogo-1', 'fogo-2']],
  ['fogo-texto', ['poco', 'fundo', 'superficie', 'fogo-fundo']],
  ['sobre-frio', ['frio', 'texto']],
  ['frio', ['fundo', 'superficie', 'frio-fundo']],
  ['perigo', ['fundo', 'superficie', 'superficie-2', 'perigo-fundo']],
  ['sucesso', ['fundo', 'superficie', 'sucesso-fundo']],
  ['sobre-sucesso', ['sucesso']],
  ['aviso', ['fundo', 'superficie', 'aviso-fundo']],
  // A tela da partida: a ficha da caveira, e o relógio em alerta e fechando.
  ['maldicao', ['maldicao-fundo', 'fundo', 'superficie']],
  ['texto', ['maldicao-fundo']],
  // O cartão da caveira nas regras: a descrição é escrita em cima do roxo dela.
  ['texto-medio', ['maldicao-fundo']],
];

describe('contraste dos tokens', () => {
  it('leu os tokens do arquivo de verdade', () => {
    expect(tokens.size).toBeGreaterThan(25);
  });

  for (const [texto, fundos] of TEXTO) {
    for (const fundo of fundos) {
      it(`--${texto} sobre --${fundo} dá 4,5:1`, () => {
        expect(contraste(cor(texto), cor(fundo))).toBeGreaterThanOrEqual(4.5);
      });
    }
  }

  it('o anel de foco dá 3:1 em toda superfície', () => {
    for (const fundo of ['poco', 'fundo', 'superficie', 'superficie-2', 'superficie-3', 'fogo-fundo', 'frio-fundo', 'perigo-fundo']) {
      expect(contraste(cor('foco'), cor(fundo)), fundo).toBeGreaterThanOrEqual(3);
    }
  });

  it('o contorno do campo de texto dá 3:1 contra o que está em volta', () => {
    // Contorno não é texto: a WCAG pede 3:1 para o limite de um controle. O
    // campo é um poço escuro, e sem o contorno ele some no cartão.
    for (const fundo of ['poco', 'fundo', 'superficie']) {
      expect(contraste(cor('contorno'), cor(fundo)), fundo).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('o apelido na cor do personagem', () => {
  it('o fundo de referência é a superfície mais clara em que um nome é escrito', () => {
    expect(FUNDO_DO_NOME).toBe(cor('superficie-2'));
  });

  for (const p of PERSONAGENS) {
    it(`${p} dá 4,5:1 na conversa e no herói`, () => {
      for (const fundo of ['fundo', 'superficie', 'superficie-2']) {
        expect(contraste(corDoNome(p), cor(fundo)), fundo).toBeGreaterThanOrEqual(4.5);
      }
    });
  }
});
