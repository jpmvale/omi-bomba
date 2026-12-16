import { useState, type ReactNode } from 'react';
import { Gaveta } from '../../components/Gaveta';
import { Icone, type NomeDoIcone } from '../../components/Icone';
import { Segmentado } from '../../components/Segmentado';
import { definirSom, useSom } from '../../som';

function Item({ icone, children, onClick, perigo = false, extra }: {
  icone: NomeDoIcone; children: ReactNode; onClick: () => void; perigo?: boolean; extra?: ReactNode;
}) {
  return (
    <button type="button" className={`menu-item ${perigo ? 'menu-item--perigo' : ''}`} onClick={onClick}>
      <Icone nome={icone} />
      <span className="cresce">{children}</span>
      {extra}
    </button>
  );
}

/**
 * O menu da partida: tudo que não é jogar. Fica atrás de um botão no canto de
 * cima, longe dos polegares — "Encerrar partida" já esteve logo abaixo do
 * direcional, a um escorregão de acabar com a partida de todo mundo. Agora
 * ele mora aqui, e ainda pede confirmação.
 */
export function Menu({
  codigo, souHost, acabou, toque, canhoto, telaCheia, aoMudarLado, aoAbrirConversa, aoAbrirRegras, aoSair, aoEncerrar, aoFechar,
}: {
  codigo: string;
  souHost: boolean;
  acabou: boolean;
  toque: boolean;
  canhoto: boolean;
  telaCheia: { pode: boolean; cheia: boolean; alternar: () => void };
  aoMudarLado: (canhoto: boolean) => void;
  /** Ausente onde a conversa já está na tela (painel lateral). */
  aoAbrirConversa?: (() => void) | undefined;
  aoAbrirRegras: () => void;
  aoSair: () => void;
  aoEncerrar: () => void;
  aoFechar: () => void;
}) {
  const som = useSom();
  const [confirmando, setConfirmando] = useState<'encerrar' | 'sair' | null>(null);
  const vibra = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

  return (
    <Gaveta rotulo="Menu da partida" aoFechar={aoFechar} className="gaveta--estreita menu">
      {(fechar) => confirmando ? (
        <div className="menu-confirma" role="alert">
          <span className="menu-confirma-icone"><Icone nome="alerta" tamanho={28} /></span>
          <h2>{confirmando === 'encerrar' ? 'Encerrar a partida?' : 'Sair da sala?'}</h2>
          <p>
            {confirmando === 'encerrar'
              ? 'Acaba agora para todo mundo. Quem estiver na frente sozinho leva.'
              : acabou ? 'Você volta para o início.' : 'A partida continua sem você: um bot assume o seu personagem.'}
          </p>
          <div className="menu-confirma-botoes">
            <button
              type="button"
              className="perigo grande bloco"
              onClick={() => { (confirmando === 'encerrar' ? aoEncerrar : aoSair)(); fechar(); }}
            >
              {confirmando === 'encerrar' ? 'Encerrar partida' : 'Sair da sala'}
            </button>
            <button type="button" className="fantasma grande bloco" onClick={() => setConfirmando(null)}>
              {confirmando === 'encerrar' ? 'Continuar jogando' : 'Ficar'}
            </button>
          </div>
        </div>
      ) : (
        <div className="menu-lista">
          <div className="gaveta-topo">
            <h2>Partida <span className="menu-codigo">sala {codigo}</span></h2>
            <button type="button" className="icone" aria-label="Fechar" onClick={fechar}><Icone nome="fechar" /></button>
          </div>

          {aoAbrirConversa && <Item icone="chat" onClick={() => { fechar(); aoAbrirConversa(); }}>Conversa</Item>}
          <Item
            icone={som.mudo ? 'somMudo' : 'som'}
            onClick={() => definirSom({ mudo: !som.mudo })}
            extra={<span className={`selo ${som.mudo ? '' : 'selo--sucesso'}`}>{som.mudo ? 'desligado' : 'ligado'}</span>}
          >
            Som
          </Item>
          {vibra && toque && (
            <Item
              icone="vibrar"
              onClick={() => definirSom({ vibracao: !som.vibracao })}
              extra={<span className={`selo ${som.vibracao ? 'selo--sucesso' : ''}`}>{som.vibracao ? 'ligada' : 'desligada'}</span>}
            >
              Vibração
            </Item>
          )}
          {telaCheia.pode && (
            <Item icone={telaCheia.cheia ? 'telaNormal' : 'telaCheia'} onClick={() => { telaCheia.alternar(); fechar(); }}>
              {telaCheia.cheia ? 'Sair da tela cheia' : 'Tela cheia'}
            </Item>
          )}
          <Item icone="ajuda" onClick={() => { fechar(); aoAbrirRegras(); }}>Como se joga</Item>

          {toque && !acabou && (
            <div className="menu-lado">
              <span className="rotulo">direcional</span>
              <Segmentado
                rotulo="Lado do direcional"
                opcoes={[{ valor: 'esq', texto: 'À esquerda' }, { valor: 'dir', texto: 'À direita' }]}
                valor={canhoto ? 'dir' : 'esq'}
                aoMudar={(lado) => aoMudarLado(lado === 'dir')}
              />
            </div>
          )}

          <div className="menu-fundo">
            <Item icone="sair" onClick={() => setConfirmando('sair')}>Sair da sala</Item>
            {souHost && !acabou && (
              <Item icone="alerta" perigo onClick={() => setConfirmando('encerrar')}>Encerrar partida…</Item>
            )}
          </div>
        </div>
      )}
    </Gaveta>
  );
}
