import type { CSSProperties, ReactNode } from 'react';
import type { Personagem } from '@omi-bomba/protocol';
import { corDoPersonagem } from './cores';
import { Retrato } from './Retrato';

/**
 * O retrato num círculo com o anel na cor do personagem: é assim que uma
 * pessoa aparece em toda lista (lugares da sala, conversa, menus).
 *
 * `tamanho` é o diâmetro do círculo; o boneco é desenhado um pouco menor para
 * o enfeite da cabeça não encostar no anel. `children` é a marca do canto
 * (`.avatar-marca`): o "pronto", o "caiu".
 */
export function Avatar({
  personagem, tamanho = 48, apagado = false, animado = false, children,
}: {
  personagem: Personagem;
  tamanho?: number;
  apagado?: boolean;
  animado?: boolean;
  children?: ReactNode;
}) {
  return (
    <span
      className={`avatar ${apagado ? 'avatar--apagado' : ''}`}
      style={{ '--cor': corDoPersonagem(personagem), '--avatar': `${tamanho}px` } as CSSProperties}
    >
      <Retrato personagem={personagem} tamanho={Math.round(tamanho * 0.84)} apagado={apagado} animado={animado} />
      {children}
    </span>
  );
}
