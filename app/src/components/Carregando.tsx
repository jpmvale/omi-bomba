import { Bomba } from './Marca';

/** A espera com cara de jogo: a bomba da marca balançando, e uma frase curta. */
export function Carregando({ texto }: { texto: string }) {
  return (
    <div className="carregando" role="status">
      <Bomba className="carregando-bomba" tamanho={64} />
      <span>{texto}</span>
    </div>
  );
}
