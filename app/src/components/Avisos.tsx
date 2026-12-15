import type { Aviso } from '../state/loja';
import { Icone, type NomeDoIcone } from './Icone';

const ICONE: Record<Aviso['tipo'], NomeDoIcone> = { info: 'info', erro: 'alerta', ponto: 'trofeu' };

/**
 * Os avisos de passagem: quem venceu a rodada, quem entrou, o que deu errado.
 *
 * ONDE a pilha aparece não é assunto daqui: cada tela diz, pelas variáveis
 * `--avisos-topo`/`--avisos-base`/`--avisos-alinha` (ver `tokens.css`), para o
 * aviso nunca cair em cima do cabeçalho, do placar ou da arena.
 *
 * Duas regiões vivas, porque erro interrompe e o resto espera a vez: quem
 * ouve a tela escuta "Sala cheia" na hora, e "Link copiado" quando der. As
 * regiões não têm caixa (`display: contents`); a ordem na pilha é a de
 * chegada (`order`), seja qual for a região.
 */
export function Avisos({ avisos }: { avisos: Aviso[] }) {
  const cartao = (a: Aviso) => (
    <div key={a.id} className={`aviso aviso--${a.tipo} ${a.saindo ? 'aviso--saindo' : ''}`} style={{ order: a.id }}>
      <Icone nome={ICONE[a.tipo]} />
      <span>{a.texto}</span>
    </div>
  );
  return (
    <div className="avisos">
      <div className="avisos-regiao" role="status" aria-live="polite">
        {avisos.filter((a) => a.tipo !== 'erro').map(cartao)}
      </div>
      <div className="avisos-regiao" role="alert" aria-live="assertive">
        {avisos.filter((a) => a.tipo === 'erro').map(cartao)}
      </div>
    </div>
  );
}
