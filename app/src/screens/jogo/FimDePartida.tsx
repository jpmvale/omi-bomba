import type { CSSProperties, ReactNode } from 'react';
import { NOME_DO_PERSONAGEM, type RoomView } from '@omi-bomba/protocol';
import type { MatchView } from '@omi-bomba/rules';
import { Avatar } from '../../components/Avatar';
import { corDoNome, corDoPersonagem } from '../../components/cores';
import { Icone } from '../../components/Icone';
import { Retrato } from '../../components/Retrato';
import { useMidia } from '../../components/useMidia';
import { vitorias, type NomeDe } from './frases';
import { LinhaDeAbate } from './Momentos';

type Enviar = (tipo: string, payload?: unknown) => void;

/** O confete: catorze papéis, cada um com a sua queda. Só `transform` e `opacity`. */
const CONFETE = Array.from({ length: 14 }, (_, i) => ({
  '--x': `${4 + ((i * 37) % 92)}%`,
  '--atraso': `${(i * 137) % 900}ms`,
  '--giro': `${(i % 2 ? 1 : -1) * (240 + ((i * 53) % 300))}deg`,
  '--vai': `${((i * 29) % 60) - 30}px`,
  '--c': ['var(--fogo-1)', 'var(--fogo-2)', 'var(--fogo-3)', 'var(--frio)', 'var(--sucesso)'][i % 5],
}) as CSSProperties);

/**
 * O fim da partida: o campeão comemorando, a tabela de quem fez o quê, o
 * registro rodada a rodada e a decisão do anfitrião (revanche ou sala).
 *
 * É uma folha por cima da arena, com rolagem própria — a página continua
 * sem rolar. As ações ficam presas embaixo, onde o polegar alcança.
 */
export function FimDePartida({ v, sala, eu, souHost, nomeDe, enviar, registroAberto, acoes }: {
  v: MatchView;
  sala: RoomView;
  eu: string;
  souHost: boolean;
  nomeDe: NomeDe;
  enviar: Enviar;
  /** Em tela larga o registro já vem aberto: sobra espaço. */
  registroAberto: boolean;
  /** Os botões do topo (conversa, menu), que a folha cobriria. */
  acoes: ReactNode;
}) {
  const campeao = sala.players.find((p) => p.id === v.campeao);
  const host = sala.players.find((p) => p.id === sala.hostId);
  const feitas = campeao ? v.placar[campeao.id] ?? 0 : 0;
  // A pose de vitória enquadra braços erguidos e pulo: no mesmo quadro o corpo sai menor que o do
  // retrato parado. 156 devolve ao campeão o porte do herói da home; em tela baixa (celular
  // deitado, 360×640) a tabela precisa da altura e ele fica com 132.
  const baixo = useMidia('(max-height: 660px)');
  return (
    <section className="fim" aria-label="Fim da partida">
      <div className="fim-folha">
        <div className="fim-acoes-topo">{acoes}</div>

        {campeao ? (
          <header className="fim-campeao" style={{ '--cor': corDoPersonagem(campeao.personagem) } as CSSProperties}>
            <div className="confete" aria-hidden>
              {CONFETE.map((estilo, i) => <i key={i} style={estilo} />)}
            </div>
            <span className="fim-palco">
              <Retrato personagem={campeao.personagem} tamanho={baixo ? 132 : 156} pose="vitoria" animado />
            </span>
            <span className="fim-selo"><Icone nome="trofeu" tamanho={16} /> {v.endReason === 'VITORIA' ? 'Campeão da partida' : 'Na frente quando encerrou'}</span>
            <h2 style={{ color: corDoNome(campeao.personagem) }}>
              {campeao.id === eu ? 'Você venceu!' : `${campeao.nickname} venceu!`}
            </h2>
            <p className="fim-sub">{NOME_DO_PERSONAGEM[campeao.personagem]} · {vitorias(feitas)} em {v.rodada} {v.rodada === 1 ? 'rodada' : 'rodadas'}</p>
          </header>
        ) : (
          <header className="fim-campeao fim-campeao--ninguem">
            <span className="fim-selo"><Icone nome="relogio" tamanho={16} /> Partida encerrada</span>
            <h2>Sem vencedor</h2>
            <p className="fim-sub">O anfitrião encerrou com o placar empatado na frente.</p>
          </header>
        )}

        <Tabela v={v} sala={sala} eu={eu} nomeDe={nomeDe} />
        <RodadaARodada v={v} sala={sala} nomeDe={nomeDe} aberto={registroAberto} />

        <footer className="fim-decisao">
          {souHost ? (
            <div className="fim-botoes">
              <button type="button" className="grande" onClick={() => enviar('host:rematch')}><Icone nome="girar" /> Revanche</button>
              <button type="button" className="fantasma grande" onClick={() => enviar('host:toLobby')}>Voltar à sala</button>
            </div>
          ) : (
            <p className="fim-espera" role="status">
              <span className="fim-espera-pontos" aria-hidden><i /><i /><i /></span>
              Esperando {host ? host.nickname : 'o anfitrião'} decidir: revanche ou voltar à sala.
            </p>
          )}
        </footer>
      </div>
    </section>
  );
}

/** Vitórias, abates, mortes e assistências de cada um, do primeiro ao último. */
function Tabela({ v, sala, eu, nomeDe }: { v: MatchView; sala: RoomView; eu: string; nomeDe: NomeDe }) {
  const linhas = v.playerOrder.map((id) => {
    const k = v.abates.filter((a) => a.autor === id && a.vitima !== id).length;
    const d = v.abates.filter((a) => a.vitima === id).length;
    const as = v.abates.filter((a) => a.ajudantes.includes(id)).length;
    return { id, k, d, as, feitas: v.placar[id] ?? 0 };
  }).sort((a, b) => b.feitas - a.feitas || b.k - a.k || a.d - b.d);
  return (
    <table className="tabela">
      <caption className="sr-only">Resultado da partida</caption>
      <thead>
        <tr>
          <th scope="col" className="tabela-jogador">Jogador</th>
          <th scope="col"><abbr title="Rodadas vencidas">Vitórias</abbr></th>
          <th scope="col">Abates</th>
          <th scope="col">Mortes</th>
          <th scope="col"><abbr title="Assistências">Assist.</abbr></th>
        </tr>
      </thead>
      <tbody>
        {linhas.map((l, i) => {
          const p = sala.players.find((x) => x.id === l.id);
          return (
            <tr key={l.id} data-campeao={l.id === v.campeao ? '' : undefined} data-eu={l.id === eu ? '' : undefined}>
              <th scope="row" className="tabela-jogador">
                <span className="tabela-pessoa">
                  <span className="tabela-lugar num" aria-hidden>{i + 1}</span>
                  {p && <Avatar personagem={p.personagem} tamanho={30} />}
                  <span className="corta">{nomeDe(l.id)}</span>
                </span>
              </th>
              <td className="tabela-vitorias num">{l.feitas}</td>
              <td className="num">{l.k}</td>
              <td className="num">{l.d}</td>
              <td className="num">{l.as}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Quem pegou quem, rodada a rodada. */
function RodadaARodada({ v, sala, nomeDe, aberto }: { v: MatchView; sala: RoomView; nomeDe: NomeDe; aberto: boolean }) {
  const rodadas = [...new Set(v.abates.map((a) => a.rodada))].sort((a, b) => a - b);
  if (rodadas.length === 0) return null;
  const personagemDe = (id: string | null) => sala.players.find((p) => p.id === id)?.personagem;
  return (
    <details className="rodadas" open={aberto}>
      <summary><span>Rodada a rodada</span><Icone nome="seta" tamanho={18} /></summary>
      <div className="rodadas-lista">
        {rodadas.map((r) => (
          <section key={r} className="rodadas-uma">
            <h3 className="rotulo">Rodada {r}</h3>
            <ul>
              {v.abates.filter((a) => a.rodada === r).map((a) => (
                <LinhaDeAbate key={`${a.passo}-${a.vitima}`} a={a} personagemDe={personagemDe} nomeDe={nomeDe} tamanho={22} />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </details>
  );
}
