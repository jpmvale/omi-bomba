import { definirSom, useSom } from '../som';

/**
 * Liga e desliga o som. Vai em toda tela: quem está no ônibus precisa achar rápido.
 *
 * O ícone é um alto-falante de traço (2 px, cantos redondos, `currentColor`):
 * com som, duas ondas saindo dele; mudo, um xis no lugar das ondas. A troca é
 * de forma, não só de cor.
 */
export function BotaoSom() {
  const som = useSom();
  return (
    <button
      type="button"
      className="fantasma icone"
      aria-label={som.mudo ? 'Ligar o som' : 'Desligar o som'}
      aria-pressed={!som.mudo}
      // O som deste botão é a confirmação que o motor toca ao desmutar; o clique comum sobraria.
      data-som="nenhum"
      onClick={() => definirSom({ mudo: !som.mudo })}
    >
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
        style={{ display: 'block' }}
      >
        <path d="M4 9.5h3l4.5-4v13l-4.5-4H4a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1z" />
        {som.mudo ? (
          <path d="M16 9.5l5 5M21 9.5l-5 5" />
        ) : (
          <>
            <path d="M15.5 9.2a4 4 0 0 1 0 5.6" />
            <path d="M18.3 6.6a7.6 7.6 0 0 1 0 10.8" />
          </>
        )}
      </svg>
    </button>
  );
}
