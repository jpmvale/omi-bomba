import { definirSom, useSom } from '../som';

/** Liga e desliga o som. Vai em toda tela: quem está no ônibus precisa achar rápido. */
export function BotaoSom() {
  const som = useSom();
  return (
    <button
      className="fantasma"
      aria-label={som.mudo ? 'Ligar o som' : 'Desligar o som'}
      aria-pressed={!som.mudo}
      onClick={() => definirSom({ mudo: !som.mudo })}
      style={{ padding: '0 10px' }}
    >
      {som.mudo ? '🔇' : '🔊'}
    </button>
  );
}
