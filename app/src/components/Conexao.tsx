import type { EstadoConexao } from '../net/socket';
import { Gaveta } from './Gaveta';
import { Icone, type NomeDoIcone } from './Icone';

/**
 * Faixa discreta enquanto reconecta: a tela continua visível embaixo. Mora no
 * fluxo, no topo da casca — empurra a tela em vez de cobrir o cabeçalho.
 */
export function FaixaConexao({ estado }: { estado: EstadoConexao }) {
  if (estado !== 'RECONECTANDO' && estado !== 'CONECTANDO') return null;
  return (
    <div className="faixa-conexao" role="status">
      <Icone nome={estado === 'CONECTANDO' ? 'girar' : 'semSinal'} tamanho={16} className={estado === 'CONECTANDO' ? 'girando' : ''} />
      {/* A causa vai num `span` à parte: no cabeçalho estreito da partida só cabe o "Reconectando…". */}
      {estado === 'CONECTANDO' ? 'Conectando…' : <span><span className="faixa-conexao-causa">Conexão caiu. </span>Reconectando…</span>}
    </div>
  );
}

/** Bloqueia a tela quando não adianta insistir. Sempre com uma saída. */
export function BloqueioConexao({
  estado, aoJogarAqui, aoVoltar,
}: { estado: EstadoConexao; aoJogarAqui: () => void; aoVoltar: () => void }) {
  if (estado !== 'SESSAO_ASSUMIDA' && estado !== 'ENCERRADA' && estado !== 'DESATUALIZADO') return null;
  const textos: Record<typeof estado, [titulo: string, detalhe: string, acao: string | null, icone: NomeDoIcone]> = {
    SESSAO_ASSUMIDA: ['Você abriu esta sala em outra aba.', 'Só uma aba joga por vez.', 'Jogar aqui', 'trocar'],
    ENCERRADA: ['Você não está mais nesta sala.', 'A conexão com ela foi encerrada.', null, 'sair'],
    DESATUALIZADO: ['Saiu uma versão nova do jogo.', 'Recarregue para continuar jogando.', 'Recarregar', 'girar'],
  };
  const [titulo, detalhe, acao, icone] = textos[estado];
  return (
    // Sem `aoFechar`: é bloqueio, e a saída são os botões de dentro.
    <Gaveta rotulo={titulo} className="gaveta--estreita" alerta>
      <div className="bloqueio">
        <span className="bloqueio-icone" aria-hidden><Icone nome={icone} tamanho={30} /></span>
        <div>
          <h2>{titulo}</h2>
          <p>{detalhe}</p>
        </div>
        <div className="pilha">
          {acao && (
            <button type="button" className="grande bloco" onClick={estado === 'DESATUALIZADO' ? () => location.reload() : aoJogarAqui}>{acao}</button>
          )}
          <button type="button" className="fantasma bloco" onClick={aoVoltar}>Voltar ao início</button>
        </div>
      </div>
    </Gaveta>
  );
}
