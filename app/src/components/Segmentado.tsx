import type { CSSProperties, ReactNode } from 'react';

/**
 * Escolha entre poucas opções, com a peça selecionada deslizando de uma para
 * a outra. Os botões são `aria-pressed`, como já eram: quem lê a tela ouve
 * "3, pressionado".
 *
 * `travado` mostra a escolha sem deixar mexer (as regras da partida para quem
 * não é o anfitrião): continua legível, só não convida ao toque.
 */
export function Segmentado<T extends string | number>({
  opcoes, valor, aoMudar, rotulo, travado = false, className = '',
}: {
  opcoes: readonly { valor: T; texto: ReactNode; nome?: string }[];
  valor: T;
  aoMudar: (v: T) => void;
  /** O nome do grupo para quem não vê ("Rodadas para vencer"). */
  rotulo: string;
  travado?: boolean;
  className?: string;
}) {
  const i = Math.max(0, opcoes.findIndex((o) => o.valor === valor));
  return (
    <div
      className={`segmentado ${travado ? 'segmentado--travado' : ''} ${className}`}
      role="group"
      aria-label={rotulo}
      style={{ '--n': opcoes.length, '--i': i } as CSSProperties}
    >
      {opcoes.map((o) => (
        <button
          key={String(o.valor)}
          type="button"
          aria-pressed={o.valor === valor}
          aria-label={o.nome}
          disabled={travado}
          data-som="alternar"
          onClick={() => { if (o.valor !== valor) aoMudar(o.valor); }}
        >
          {o.texto}
        </button>
      ))}
    </div>
  );
}
