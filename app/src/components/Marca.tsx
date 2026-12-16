import { useId } from 'react';

/**
 * A bomba da marca: redonda, de brinquedo, iluminada pelo próprio pavio.
 * É o "O" do logotipo, o carregando e o ícone do aparelho (`public/favicon.svg`
 * repete este desenho; mudou aqui, mude lá e rode `scripts/gerar-marca.mjs`).
 */
export function Bomba({ tamanho, className }: { tamanho?: number | string; className?: string }) {
  const id = useId();
  return (
    <svg className={className} width={tamanho} height={tamanho} viewBox="0 0 64 64" aria-hidden focusable="false">
      <defs>
        <radialGradient id={`${id}c`} cx="0.36" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#8e9cf2" />
          <stop offset="0.5" stopColor="#3f4b9a" />
          <stop offset="1" stopColor="#171d47" />
        </radialGradient>
        <radialGradient id={`${id}f`}>
          <stop offset="0" stopColor="#ff8a1f" stopOpacity="0.75" />
          <stop offset="1" stopColor="#ff8a1f" stopOpacity="0" />
        </radialGradient>
      </defs>
      {/* o clarão do pavio */}
      <circle className="bomba-clarao" cx="51" cy="11" r="12" fill={`url(#${id}f)`} />
      {/* o pavio */}
      <path d="M41 19q3-9 10-8" fill="none" stroke="#05070f" strokeWidth="6.5" strokeLinecap="round" />
      <path d="M41 19q3-9 10-8" fill="none" stroke="#d89a55" strokeWidth="3.2" strokeLinecap="round" />
      {/* o bocal */}
      <rect x="33.5" y="15" width="13" height="10" rx="3" transform="rotate(33 40 20)" fill="#5563b8" stroke="#05070f" strokeWidth="2.5" />
      {/* o corpo: o contorno escuro some na noite, então um fio de luz fria por fora o segura */}
      <circle cx="29" cy="38" r="23" fill="none" stroke="#9db8ff" strokeWidth="1.2" opacity="0.4" />
      <circle cx="29" cy="38" r="21" fill={`url(#${id}c)`} stroke="#05070f" strokeWidth="3" />
      {/* a luz quente do fogo na borda, e o brilho de brinquedo */}
      <path d="M43.5 25.500a19 19 0 0 1 4 17" fill="none" stroke="#ff8a1f" strokeWidth="2.6" strokeLinecap="round" opacity="0.9" />
      <ellipse cx="20.5" cy="29.5" rx="6" ry="4.2" transform="rotate(-38 20.5 29.5)" fill="#fff" opacity="0.38" />
      {/* a faísca */}
      <path
        className="bomba-faisca"
        d="M51 3.8l1.6 5.4 4.9-2.7-2.7 4.9 5.4 1.6-5.4 1.6 2.7 4.9-4.9-2.7-1.6 5.4-1.6-5.4-4.9 2.7 2.7-4.9-5.4-1.6 5.4-1.6-2.7-4.9 4.9 2.700z"
        fill="#ffd34d"
        stroke="#ff4d2e"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle cx="51" cy="13" r="2.4" fill="#fff8dc" />
    </svg>
  );
}

/**
 * O logotipo: a palavra em Inter 900 apertada, com a bomba no lugar do "O".
 * "mi" na cor do texto, "Bomba" em fogo; as letras têm uma borda de baixo,
 * como os botões — é a mesma ideia de brinquedo gordinho.
 *
 * O tamanho vem do `font-size` de quem contém (ou de `--marca`).
 */
export function Marca({ className = '' }: { className?: string }) {
  return (
    <span className={`marca ${className}`} role="img" aria-label="OmiBomba">
      <Bomba className="marca-o" />
      <span className="marca-mi" aria-hidden>mi</span>
      <span className="marca-bomba" aria-hidden>Bomba</span>
    </span>
  );
}
