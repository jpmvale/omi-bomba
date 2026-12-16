import type { CSSProperties } from 'react';
import { NOME_DO_PERSONAGEM, PERSONAGENS, type Personagem } from '@omi-bomba/protocol';
import { corDoPersonagem } from './cores';
import { Retrato } from './Retrato';

/**
 * Os oito personagens, todos à vista: quatro por linha, sem rolagem. O
 * escolhido acende na cor dele; os tomados por outra pessoa da arena ficam
 * apagados e dizem "em uso".
 */
export function EscolhaDePersonagem({
  atual, tomados = new Set(), aoEscolher, tamanho = 48,
}: {
  /** Lado do retrato de cada opção, em px. */
  tamanho?: number;
  atual: Personagem;
  tomados?: Set<Personagem>;
  aoEscolher: (p: Personagem) => void;
}) {
  return (
    <div className="personagens" role="radiogroup" aria-label="Personagem">
      {PERSONAGENS.map((p) => {
        const tomado = tomados.has(p) && p !== atual;
        return (
          <button
            key={p}
            type="button"
            role="radio"
            aria-checked={atual === p}
            aria-label={`${NOME_DO_PERSONAGEM[p]}${tomado ? ' (já escolhido)' : ''}`}
            disabled={tomado}
            data-som="alternar"
            className={`personagem ${atual === p ? 'personagem--escolhido' : ''}`}
            style={{ '--cor': corDoPersonagem(p) } as CSSProperties}
            onClick={() => aoEscolher(p)}
          >
            <Retrato personagem={p} tamanho={tamanho} apagado={tomado} />
            <span className="personagem-nome">{NOME_DO_PERSONAGEM[p]}</span>
            {tomado && <span className="personagem-uso">em uso</span>}
          </button>
        );
      })}
    </div>
  );
}
