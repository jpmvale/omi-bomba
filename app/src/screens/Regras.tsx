import type { ReactNode } from 'react';
import { ALCANCE_INICIAL, ALCANCE_MAX, BOMBAS_MAX, FECHAMENTO_OPCOES, VELOCIDADE_MAX_NIVEL, type TipoItem } from '@omi-bomba/rules';
import { Gaveta } from '../components/Gaveta';
import { Icone } from '../components/Icone';
import { IconeDeItem } from '../components/IconeDeItem';
import { Bomba } from '../components/Marca';

/** Os itens na ordem em que se aprende: os três comuns, os dois raros, a caveira. */
const ITENS: { tipo: TipoItem; nome: string; raro?: 'raro' | 'rara'; texto: ReactNode }[] = [
  { tipo: 'FOGO', nome: 'Fogo', texto: <>Explosão mais longa: começa em {ALCANCE_INICIAL} casas e vai até {ALCANCE_MAX}.</> },
  { tipo: 'BOMBA', nome: 'Bomba', texto: <>Uma bomba a mais ao mesmo tempo, até {BOMBAS_MAX}.</> },
  { tipo: 'VELOCIDADE', nome: 'Velocidade', texto: <>Você anda mais rápido, até {VELOCIDADE_MAX_NIVEL} níveis.</> },
  { tipo: 'CHUTE', nome: 'Chute', raro: 'raro', texto: <>Ande contra uma bomba para empurrá-la; ela escorrega até bater em algo.</> },
  {
    tipo: 'LUVA', nome: 'Luva', raro: 'rara',
    texto: <>De frente para uma bomba, aperte a bomba para levantá-la; aperte de novo para arremessá-la 2 casas para onde está olhando. Se cair em bloco, bomba ou alguém, quica até a próxima casa livre (e passa pela borda para o outro lado). Na mão ou no ar, o pavio para.</>,
  },
  { tipo: 'CAVEIRA', nome: 'Caveira', texto: <>Maldição por 15 s: direcional invertido, sem bomba ou lento. Encoste em alguém para passar a caveira adiante.</> },
];

const TEMPOS = `${FECHAMENTO_OPCOES.slice(0, -1).join(', ')} ou ${FECHAMENTO_OPCOES[FECHAMENTO_OPCOES.length - 1]} min`;

/**
 * As regras em uma gaveta: curtas o bastante para ler esperando a sala encher.
 * Em vez de uma parede de texto, blocos que se leem de relance — os controles
 * desenhados, a bomba em três fatos, os itens com o desenho que têm na arena.
 */
export function Regras({ aoFechar }: { aoFechar: () => void }) {
  return (
    <Gaveta rotulo="Como se joga" aoFechar={aoFechar} className="gaveta--larga">
      {(fechar) => (
        <div className="regras">
          <div className="gaveta-topo regras-topo">
            <h2>Como se joga</h2>
            <button type="button" className="icone" aria-label="Fechar" onClick={fechar}><Icone nome="fechar" /></button>
          </div>

          <p className="regras-abertura">
            Cada rodada é numa arena nova. <strong>Quem ficar por último em pé vence a rodada</strong>; quem vencer primeiro o número de rodadas combinado leva a partida.
          </p>

          <section className="regra" aria-labelledby="regra-controles">
            <h3 id="regra-controles"><span className="regra-num" aria-hidden>1</span>Controles</h3>
            <div className="controles-desenho">
              <div className="controle">
                <span className="rotulo">teclado</span>
                <div className="controle-desenho" aria-hidden>
                  <span className="setas">
                    <span className="tecla">↑</span>
                    <span className="tecla">←</span>
                    <span className="tecla">↓</span>
                    <span className="tecla">→</span>
                  </span>
                  <span className="tecla tecla--larga">espaço</span>
                </div>
                <p className="controle-legenda"><strong>Andar:</strong> setas ou WASD.<br /><strong>Bomba:</strong> espaço (ou Enter).</p>
              </div>
              <div className="controle">
                <span className="rotulo">celular</span>
                <div className="controle-desenho controle-desenho--toque" aria-hidden>
                  <span className="mini-direcional">
                    <svg width="44" height="44" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3l3 4H9l3-4zM12 21l-3-4h6l-3 4zM3 12l4-3v6l-4-3zM21 12l-4 3V9l4 3z" /></svg>
                  </span>
                  <span className="mini-bomba"><Bomba tamanho={30} /></span>
                </div>
                <p className="controle-legenda"><strong>Andar:</strong> o direcional na tela.<br /><strong>Bomba:</strong> o botão da bomba.</p>
              </div>
            </div>
          </section>

          <section className="regra" aria-labelledby="regra-bomba">
            <h3 id="regra-bomba"><span className="regra-num" aria-hidden>2</span>A bomba</h3>
            <div className="fatos">
              <div className="fato">
                <span className="fato-numero">2,5 s</span>
                <span className="fato-texto">até explodir, numa cruz.</span>
              </div>
              <div className="fato">
                <span className="fato-numero">1 por vez</span>
                <span className="fato-texto">é como você começa.</span>
              </div>
              <div className="fato">
                <span className="fato-numero">Corrente</span>
                <span className="fato-texto">fogo que encosta em outra bomba a detona na hora.</span>
              </div>
            </div>
            <p>O fogo <strong>para nas paredes</strong> e <strong>quebra a primeira caixa</strong> que encontra.</p>
          </section>

          <section className="regra" aria-labelledby="regra-itens">
            <h3 id="regra-itens"><span className="regra-num" aria-hidden>3</span>Itens</h3>
            <p>Caixas às vezes escondem itens.</p>
            <ul className="itens">
              {ITENS.map((i) => (
                <li key={i.tipo} className={`item-regra ${i.tipo === 'CAVEIRA' ? 'item-regra--caveira' : ''}`}>
                  <IconeDeItem tipo={i.tipo} tamanho={44} />
                  <div>
                    <span className="item-regra-nome">
                      {i.nome}
                      {i.raro && <span className="selo selo--frio">{i.raro}</span>}
                      {i.tipo === 'CAVEIRA' && <span className="selo selo--maldicao">maldição</span>}
                    </span>
                    <p className="item-regra-texto">{i.texto}</p>
                  </div>
                </li>
              ))}
            </ul>
            <p>Fogo destrói item no chão. Quem morre espalha pela arena os itens que tinha.</p>
          </section>

          <div className="regras-dupla pilha">
            <section className="regra-destaque" aria-labelledby="regra-fantasma">
              <Icone nome="fantasma" tamanho={24} />
              <div>
                <h3 id="regra-fantasma">Quem morre não sai do jogo</h3>
                <p>
                  Vira <strong>fantasma na borda</strong>. Anda por ela com ← e → (nas laterais, ← sobe e → desce) e arremessa para dentro uma bomba simples por vez. Se essa bomba pegar alguém, o fantasma <strong>volta à arena</strong> no lugar de quem caiu, sem poderes.
                </p>
              </div>
            </section>
            <section className="regra-destaque regra-destaque--fogo" aria-labelledby="regra-fechamento">
              <Icone nome="bloco" tamanho={24} />
              <div>
                <h3 id="regra-fechamento">A arena fecha</h3>
                <p>
                  Depois do tempo combinado na sala ({TEMPOS}), <strong>blocos caem do céu</strong> do canto para o centro, em espiral. Quem estiver embaixo é esmagado.
                </p>
              </div>
            </section>
          </div>

          <p className="fraco linha"><Icone nome="semSinal" tamanho={18} />Se cair a conexão, um bot segura o seu personagem até você voltar.</p>

          <button type="button" className="grande bloco" onClick={fechar}>Entendi</button>
        </div>
      )}
    </Gaveta>
  );
}
