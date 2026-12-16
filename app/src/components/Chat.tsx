import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { LIMITS, type ChatMessage, type PublicPlayer } from '@omi-bomba/protocol';
import { Avatar } from './Avatar';
import { corDoNome } from './cores';
import { Icone } from './Icone';

/**
 * O chat da sala. No lobby e na arena, com o histórico que a sala guarda.
 *
 * Cada fala é um balão: as dos outros à esquerda, com o retrato e o apelido
 * na cor do personagem de quem falou; as minhas à direita, em fogo. Falas
 * seguidas da mesma pessoa se agrupam — o retrato e o nome aparecem uma vez.
 * Quem assiste aparece marcado.
 */
export function Chat({
  mensagens, jogadores, eu, aoEnviar, silenciado, altura = 260,
}: {
  mensagens: ChatMessage[];
  jogadores: PublicPlayer[];
  eu: string | null;
  aoEnviar: (texto: string) => void;
  silenciado: boolean;
  /** Altura da lista no celular; em tela larga quem contém pode esticá-la (`.chat` é flex). */
  altura?: number;
}) {
  const [texto, setTexto] = useState('');
  const lista = useRef<HTMLDivElement>(null);

  // Pela última fala, e não pelo tamanho da lista: cheia (200), ela troca de fala sem mudar de tamanho.
  const ultima = mensagens[mensagens.length - 1]?.id;
  useEffect(() => {
    const el = lista.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [ultima]);

  const enviar = () => {
    const t = texto.trim();
    if (!t) return;
    aoEnviar(t);
    setTexto('');
  };

  return (
    <div className="chat" style={{ '--chat-altura': `${altura}px` } as CSSProperties}>
      <div ref={lista} className="chat-lista" aria-live="polite" tabIndex={mensagens.length > 0 ? 0 : undefined} aria-label="Mensagens da sala">
        {mensagens.length === 0 && (
          <div className="vazio">
            <Icone nome="chat" tamanho={28} />
            <span>Ninguém falou nada ainda.</span>
          </div>
        )}
        {mensagens.map((m, i) => {
          const minha = m.playerId === eu;
          const anterior = mensagens[i - 1];
          const continua = anterior?.playerId === m.playerId && anterior.spectator === m.spectator;
          const autor = jogadores.find((x) => x.id === m.playerId);
          return (
            <div key={m.id} className={`fala ${minha ? 'fala--minha' : ''} ${continua ? 'fala--continua' : ''}`}>
              {!minha && (
                <span className="fala-retrato">
                  {!continua && autor && <Avatar personagem={autor.personagem} tamanho={28} />}
                </span>
              )}
              <div className="fala-balao">
                {!continua && (
                  <span className="fala-autor" style={{ color: autor && !minha ? corDoNome(autor.personagem) : undefined }}>
                    {minha ? 'Você' : m.nickname}
                    {m.spectator && <span className="fala-assistindo"> (assistindo)</span>}
                  </span>
                )}
                <span className="fala-texto">{m.text}</span>
              </div>
            </div>
          );
        })}
      </div>
      <form className="chat-envio" onSubmit={(e) => { e.preventDefault(); enviar(); }}>
        <input
          value={texto}
          onChange={(e) => setTexto(e.target.value.slice(0, LIMITS.chatTextMax))}
          placeholder={silenciado ? 'O anfitrião silenciou você' : 'Mensagem'}
          disabled={silenciado}
          aria-label="Mensagem para a sala"
          maxLength={LIMITS.chatTextMax}
          enterKeyHint="send"
          autoComplete="off"
        />
        <button type="submit" aria-label="Enviar" title="Enviar" disabled={silenciado || texto.trim().length === 0}>
          <Icone nome="enviar" />
        </button>
      </form>
    </div>
  );
}
