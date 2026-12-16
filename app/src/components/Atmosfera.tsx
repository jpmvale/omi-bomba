import type { CSSProperties } from 'react';

/**
 * As brasas: posição, tamanho e ritmo saem de uma conta fixa, e não de
 * sorteio — a tela é a mesma a cada visita e a cada captura.
 */
const BRASAS = Array.from({ length: 14 }, (_, i) => ({
  '--x': `${(i * 37 + 9) % 100}%`,
  '--s': `${3 + ((i * 5) % 4)}px`,
  '--t': `${8 + ((i * 13) % 9)}s`,
  '--d': `${-((i * 23) % 17)}s`,
  '--dx': `${((i * 29) % 80) - 40}px`,
}) as CSSProperties);

/**
 * O fundo de noite com atmosfera: o clarão quente que vem de baixo, o chão
 * quadriculado da arena sumindo na distância e brasas subindo.
 *
 * Tudo CSS barato: dois gradientes parados e catorze pontinhos que só animam
 * `transform` e `opacity` (o navegador compõe sem repintar). Na arena as
 * brasas somem (`telas.css`): lá quem manda no quadro é o canvas.
 */
export function Atmosfera() {
  return (
    <div className="atmosfera" aria-hidden>
      <div className="atmosfera-chao" />
      {BRASAS.map((estilo, i) => <span key={i} className="brasa" style={estilo} />)}
    </div>
  );
}
