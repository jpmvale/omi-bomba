import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import {
  BOT_DIFFICULTIES,
  LIMITS,
  NOME_DO_PERSONAGEM,
  type BotDifficulty,
  type ChatMessage,
  type Personagem,
  type PublicPlayer,
  type RoomView,
} from '@omi-bomba/protocol';
import { FECHAMENTO_OPCOES, VITORIAS_OPCOES } from '@omi-bomba/rules';
import { Avatar } from '../components/Avatar';
import { BotaoSom } from '../components/BotaoSom';
import { Chat } from '../components/Chat';
import { corDoNome, corDoPersonagem } from '../components/cores';
import { EscolhaDePersonagem } from '../components/EscolhaDePersonagem';
import { Gaveta } from '../components/Gaveta';
import { Icone } from '../components/Icone';
import { Marca } from '../components/Marca';
import { Retrato } from '../components/Retrato';
import { Segmentado } from '../components/Segmentado';
import { useMidia } from '../components/useMidia';
import { linkDoConvite } from '../net/sessao';
import { avisar } from '../state/loja';
import { CodigoEmTeclas } from './Home';

const NOME_DIFICULDADE: Record<BotDifficulty, string> = { FACIL: 'fácil', MEDIO: 'médio', DIFICIL: 'difícil' };

type Enviar = (tipo: string, payload?: unknown) => void;

/**
 * A sala de espera: o convite, os cinco lugares da arena, a regra da partida
 * e o pronto. A ação da vez (pronto, começar) mora numa barra fixa embaixo —
 * no celular ela está sempre debaixo do polegar, por mais que a tela role.
 */
export function Lobby({
  sala, eu, chat, enviar, aoSair, aoAbrirRegras,
}: {
  sala: RoomView;
  eu: string;
  chat: ChatMessage[];
  enviar: Enviar;
  aoSair: () => void;
  aoAbrirRegras: () => void;
}) {
  const souHost = sala.hostId === eu;
  const euJogador = sala.players.find((p) => p.id === eu);
  const porId = new Map(sala.players.map((p) => [p.id, p]));
  const sentados = sala.ordem.map((id) => porId.get(id)).filter((p): p is PublicPlayer => p !== undefined);
  const assistindo = sala.players.filter((p) => p.isSpectator);
  const faltaPronto = sentados.filter((p) => !p.pronto);
  const podeComecar = sentados.length >= LIMITS.minPlayers && faltaPronto.length === 0 && sentados.some((p) => !p.bot);
  const [dificuldade, setDificuldade] = useState<BotDifficulty>('MEDIO');
  const [trocando, setTrocando] = useState(false);
  const [menuDe, setMenuDe] = useState<string | null>(null);
  // Em tela larga os lugares viram pedestais e o retrato cresce (a mesma
  // medida de `.assentos` em `telas.css`: mudou lá, mude aqui).
  const pedestais = useMidia('(min-width: 720px)');
  const retrato = pedestais ? 84 : 52;

  const tomados = new Set<Personagem>(sentados.filter((p) => p.id !== eu).map((p) => p.personagem));
  const vagos = Math.max(0, LIMITS.maxPlayers - sentados.length);
  const naArena = Boolean(euJogador && !euJogador.isSpectator);

  const link = linkDoConvite(sala.code);
  const copiar = async (texto: string, feito: string) => {
    try {
      await navigator.clipboard.writeText(texto);
      avisar(feito);
    } catch {
      avisar(texto);
    }
  };
  const compartilhar = async () => {
    const texto = `Bora jogar OmiBomba? Entra na sala ${sala.code}:`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'OmiBomba', text: texto, url: link });
        return;
      }
    } catch { /* cancelou: tenta copiar */ }
    await copiar(link, 'Link copiado');
  };

  const host = porId.get(sala.hostId ?? '');
  const alvoDoMenu = menuDe ? porId.get(menuDe) : undefined;

  // A barra de ação é fixa: a tela precisa saber a altura dela para o
  // conteúdo não acabar escondido atrás, e os avisos para subirem acima dela.
  const barra = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = barra.current;
    if (!el) return;
    const raiz = document.documentElement;
    const medir = () => raiz.style.setProperty('--barra-fixa', `${Math.round(el.getBoundingClientRect().height)}px`);
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    return () => { obs.disconnect(); raiz.style.removeProperty('--barra-fixa'); };
  }, []);

  // Menu aberto para alguém que saiu da sala: fecha sozinho.
  useEffect(() => { if (menuDe && !alvoDoMenu) setMenuDe(null); }, [menuDe, alvoDoMenu]);

  const motivo = !souHost
    ? (host ? `Quem começa a partida é ${host.nickname}.` : null)
    : podeComecar
      ? 'Todo mundo pronto!'
      : sentados.length < LIMITS.minPlayers
        ? 'Precisa de pelo menos 2 na arena. Chame um bot!'
        : faltaPronto.length > 0
          ? `Esperando: ${faltaPronto.map((p) => p.nickname).join(', ')}`
          : 'Precisa de pelo menos uma pessoa na arena.';

  return (
    <div className="sala tela">
      <header className="sala-topo">
        <span className="sala-marca"><Marca /></span>
        <div className="icones">
          <BotaoSom />
          <button type="button" aria-label="Regras" title="Como se joga" onClick={aoAbrirRegras}><Icone nome="ajuda" /></button>
          <button type="button" aria-label="Sair" title="Sair da sala" onClick={aoSair}><Icone nome="sair" /></button>
        </div>
      </header>

      <div className="sala-corpo">
        <div className="sala-principal">
          <section className="convite" aria-label="Convite">
            <div className="convite-codigo">
              <span className="rotulo">sala</span>
              <button
                type="button"
                className="convite-teclas"
                aria-label={`Copiar o código da sala ${sala.code}`}
                title="Copiar o código"
                onClick={() => void copiar(sala.code, 'Código copiado')}
              >
                <CodigoEmTeclas codigo={sala.code} />
                <Icone nome="copiar" tamanho={18} />
              </button>
            </div>
            <div className="convite-acoes">
              <p className="fraco">Mande o link e a pessoa cai direto aqui.</p>
              <button type="button" className="frio" onClick={() => void compartilhar()}>
                <Icone nome="compartilhar" />
                Convidar pelo link
              </button>
            </div>
          </section>

          <section className="pilha" aria-label="Na arena">
            <div className="secao-titulo">
              <h2 className="rotulo">na arena · <span className="num">{sentados.length}/{LIMITS.maxPlayers}</span></h2>
              {souHost && vagos > 0 && (
                <div className="bots-nivel">
                  <span className="bots-nivel-rotulo" aria-hidden><Icone nome="robo" tamanho={18} /><span>Bots</span></span>
                  <Segmentado
                    rotulo="Dificuldade dos bots"
                    className="segmentado--compacto"
                    valor={dificuldade}
                    aoMudar={setDificuldade}
                    opcoes={BOT_DIFFICULTIES.map((d) => ({ valor: d, texto: NOME_DIFICULDADE[d] }))}
                  />
                </div>
              )}
            </div>

            <ul className="assentos">
              {sentados.map((p) => (
                <Assento
                  key={p.id}
                  jogador={p}
                  souEu={p.id === eu}
                  anfitriao={p.id === sala.hostId}
                  retrato={retrato}
                  aoTrocar={() => setTrocando(true)}
                  acao={souHost && p.id !== eu ? (
                    p.bot ? (
                      <button type="button" className="icone" aria-label={`Tirar ${p.nickname}`} title="Tirar o bot" onClick={() => enviar('host:removeBot', { playerId: p.id })}>
                        <Icone nome="fechar" tamanho={18} />
                      </button>
                    ) : (
                      <button type="button" className="icone" aria-label={`Opções para ${p.nickname}`} aria-haspopup="dialog" onClick={() => setMenuDe(p.id)}>
                        <Icone nome="reticencias" />
                      </button>
                    )
                  ) : null}
                />
              ))}
              {Array.from({ length: vagos }, (_, i) => (
                <li key={`vago-${i}`} className="assento assento--vago">
                  <span className="assento-buraco" aria-hidden><Icone nome="mais" tamanho={18} /></span>
                  <div className="assento-texto">
                    <span className="assento-nome">Lugar vago</span>
                    <span className="assento-papel">{souHost ? 'Mande o link ou chame um bot' : 'Mande o link para alguém'}</span>
                  </div>
                  {souHost ? (
                    <button
                      type="button"
                      className="fantasma assento-acao"
                      aria-label={`Chamar bot ${NOME_DIFICULDADE[dificuldade]}`}
                      onClick={() => enviar('host:addBot', { difficulty: dificuldade })}
                    >
                      <Icone nome="robo" tamanho={18} />
                      <span>+ Bot</span>
                    </button>
                  ) : (
                    <button type="button" className="fantasma assento-acao" aria-label="Convidar alguém para este lugar" onClick={() => void compartilhar()}>
                      <Icone nome="compartilhar" tamanho={18} />
                      <span>Convidar</span>
                    </button>
                  )}
                </li>
              ))}
            </ul>

            {assistindo.length > 0 && (
              <p className="assistindo">
                <Icone nome="olho" tamanho={18} />
                <span>Assistindo: {assistindo.map((p) => p.nickname).join(', ')}</span>
              </p>
            )}
          </section>

          <section className="cartao regras-da-partida" aria-label="Regras da partida">
            <div className="regras-da-partida-titulo">
              <h2 className="rotulo">regras da partida</h2>
              {!souHost && host && <span className="fraco corta">quem escolhe é {host.nickname}</span>}
            </div>
            <div className="opcao">
              <span className="opcao-icone" aria-hidden><Icone nome="trofeu" tamanho={22} /></span>
              <div className="opcao-texto">
                <span className="opcao-nome">Vence quem levar</span>
                <span className="fraco">{sala.options.vitorias === 1 ? 'Uma rodada só.' : `Primeiro a vencer ${sala.options.vitorias} rodadas.`}</span>
              </div>
              <Segmentado
                rotulo="Rodadas para vencer a partida"
                valor={sala.options.vitorias}
                travado={!souHost}
                aoMudar={(v) => enviar('host:setOptions', { options: { vitorias: v } })}
                opcoes={VITORIAS_OPCOES.map((v) => ({ valor: v, texto: String(v) }))}
              />
            </div>
            <div className="opcao">
              <span className="opcao-icone" aria-hidden><Icone nome="relogio" tamanho={22} /></span>
              <div className="opcao-texto">
                <span className="opcao-nome">Arena fecha após</span>
                <span className="fraco">Depois disso caem blocos do céu, do canto para o centro. Quem estiver embaixo é esmagado.</span>
              </div>
              <Segmentado
                rotulo="Minutos até a arena fechar"
                valor={sala.options.fechamento}
                travado={!souHost}
                aoMudar={(min) => enviar('host:setOptions', { options: { fechamento: min } })}
                opcoes={FECHAMENTO_OPCOES.map((min) => ({ valor: min, texto: `${min} min` }))}
              />
            </div>
          </section>
        </div>

        <section className="sala-conversa cartao" aria-label="Conversa">
          <h2 className="rotulo">conversa</h2>
          <Chat
            mensagens={chat}
            jogadores={sala.players}
            eu={eu}
            silenciado={euJogador?.silenciado ?? false}
            aoEnviar={(text) => enviar('chat:send', { text })}
            altura={220}
          />
        </section>
      </div>

      <div ref={barra} className="barra-acao">
        <div className="barra-acao-dentro">
          {motivo && (
            <p className={`barra-motivo ${souHost && podeComecar ? 'barra-motivo--ok' : ''}`} role="status">{motivo}</p>
          )}
          <div className="barra-botoes">
            {naArena && euJogador ? (
              <>
                <button
                  type="button"
                  className="fantasma barra-assistir"
                  title="Sair da arena e só assistir"
                  onClick={() => enviar('player:setSpectator', { spectator: true })}
                >
                  <Icone nome="olho" />
                  <span>Assistir</span>
                </button>
                <button
                  type="button"
                  // Pronto dado vira secundário: a ação que sobra para o anfitrião
                  // é começar, e para os outros é esperar. O som é o `pronto`
                  // que toca quando o servidor confirma, não o clique.
                  className={`grande ${euJogador.pronto ? 'fantasma barra-menor' : 'cresce'}`}
                  data-som="nenhum"
                  onClick={() => enviar('player:setPronto', { pronto: !euJogador.pronto })}
                >
                  {euJogador.pronto ? 'Não estou pronto' : 'Estou pronto'}
                </button>
              </>
            ) : (
              <button
                type="button"
                className="grande cresce frio"
                disabled={sentados.length >= LIMITS.maxPlayers}
                onClick={() => enviar('player:setSpectator', { spectator: false })}
              >
                Entrar na arena
              </button>
            )}
            {souHost && (
              <button
                type="button"
                className={`grande ${naArena && !euJogador?.pronto ? 'barra-menor' : 'cresce'}`}
                disabled={!podeComecar}
                onClick={() => enviar('host:startMatch')}
              >
                Começar partida
              </button>
            )}
          </div>
        </div>
      </div>

      {trocando && euJogador && naArena && (
        <Gaveta rotulo="Trocar de personagem" aoFechar={() => setTrocando(false)} className="gaveta--estreita">
          {(fechar) => (
            <div className="pilha trocar" style={{ '--cor': corDoPersonagem(euJogador.personagem) } as CSSProperties}>
              <div className="gaveta-topo">
                <h2>Seu personagem</h2>
                <button type="button" className="icone" aria-label="Fechar" onClick={fechar}><Icone nome="fechar" /></button>
              </div>
              <div className="palco palco--pequeno">
                <div key={euJogador.personagem} className="palco-boneco">
                  <Retrato personagem={euJogador.personagem} tamanho={112} animado />
                </div>
                <span className="palco-nome" style={{ color: corDoNome(euJogador.personagem) }}>{NOME_DO_PERSONAGEM[euJogador.personagem]}</span>
              </div>
              <EscolhaDePersonagem
                atual={euJogador.personagem}
                tomados={tomados}
                aoEscolher={(personagem) => enviar('player:setProfile', { nickname: euJogador.nickname, personagem })}
              />
              <button type="button" className="bloco" onClick={fechar}>Fechar</button>
            </div>
          )}
        </Gaveta>
      )}

      {alvoDoMenu && (
        <Gaveta rotulo={`Opções para ${alvoDoMenu.nickname}`} aoFechar={() => setMenuDe(null)} className="gaveta--estreita">
          {(fechar) => (
            <div className="pilha">
              <div className="gaveta-topo">
                <div className="linha cresce" style={{ gap: 12 }}>
                  <Avatar personagem={alvoDoMenu.personagem} tamanho={44} />
                  <div className="pilha cresce" style={{ gap: 0 }}>
                    <strong className="corta">{alvoDoMenu.nickname}</strong>
                    <span className="fraco">{alvoDoMenu.silenciado ? 'silenciado no chat' : NOME_DO_PERSONAGEM[alvoDoMenu.personagem]}</span>
                  </div>
                </div>
                <button type="button" className="icone" aria-label="Fechar" onClick={fechar}><Icone nome="fechar" /></button>
              </div>
              <button
                type="button"
                className="fantasma bloco menu-item"
                onClick={() => { fechar(); enviar('host:silenciar', { playerId: alvoDoMenu.id, silenciado: !alvoDoMenu.silenciado }); }}
              >
                <Icone nome={alvoDoMenu.silenciado ? 'chat' : 'silenciar'} />
                {alvoDoMenu.silenciado ? 'Liberar chat' : 'Silenciar'}
              </button>
              <button
                type="button"
                className="perigo bloco menu-item"
                onClick={() => { fechar(); enviar('host:kick', { playerId: alvoDoMenu.id }); }}
              >
                <Icone nome="expulsar" />
                Expulsar
              </button>
            </div>
          )}
        </Gaveta>
      )}
    </div>
  );
}

/** Um lugar ocupado: o retrato com o anel da cor, o nome, o papel e — bem claro — se está pronto. */
function Assento({
  jogador: p, souEu, anfitriao, retrato, aoTrocar, acao,
}: {
  /** Diâmetro do retrato, em px. */
  retrato: number;
  jogador: PublicPlayer;
  souEu: boolean;
  anfitriao: boolean;
  aoTrocar: () => void;
  acao: ReactNode;
}) {
  const caiu = !p.bot && p.connection === 'DESCONECTADO';
  const avatar = (
    <Avatar personagem={p.personagem} tamanho={retrato} apagado={caiu}>
      {p.pronto && <span className="avatar-marca" aria-hidden><Icone nome="check" tamanho={14} /></span>}
    </Avatar>
  );
  return (
    <li
      className={`assento ${p.pronto ? 'assento--pronto' : ''} ${souEu ? 'assento--eu' : ''}`}
      style={{ '--cor': corDoPersonagem(p.personagem) } as CSSProperties}
    >
      {souEu ? (
        // O próprio retrato é o botão de trocar: nada de formulário à parte.
        <button type="button" className="assento-trocar" aria-label="Trocar de personagem" title="Trocar de personagem" onClick={aoTrocar}>
          {avatar}
          <span className="assento-lapis" aria-hidden><Icone nome="trocar" tamanho={12} /></span>
        </button>
      ) : avatar}
      <div className="assento-texto">
        <span className="assento-nome">
          <span className="corta">{p.nickname}</span>
        </span>
        <span className="assento-papel">
          {/* "você" mora na linha de baixo: a de cima é toda do apelido, que em 360 px precisa dela. */}
          {souEu && <span className="selo selo--fogo">você</span>}
          {/* Ícone e palavra andam juntos: no pedestal estreito a coroa ficava numa linha e "anfitrião" na outra. */}
          {p.bot && <span className="assento-papel-par"><Icone nome="robo" tamanho={14} />bot {NOME_DIFICULDADE[p.bot.difficulty]}</span>}
          {!p.bot && anfitriao && <span className="assento-papel-par"><Icone nome="coroa" tamanho={14} />anfitrião</span>}
          {!p.bot && !anfitriao && caiu && <span className="assento-papel-par"><Icone nome="semSinal" tamanho={14} />caiu</span>}
          {!p.bot && !anfitriao && !caiu && NOME_DO_PERSONAGEM[p.personagem]}
          {p.silenciado && ' · silenciado'}
        </span>
      </div>
      <span className={`assento-estado ${p.pronto ? 'assento-estado--pronto' : ''}`}>
        {p.pronto ? 'pronto' : 'esperando'}
      </span>
      {acao}
    </li>
  );
}
