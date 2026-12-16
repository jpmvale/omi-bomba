import { useEffect, useRef, useState } from 'react';
import type { Personagem, RoomView } from '@omi-bomba/protocol';
import { ALTURA, PASSOS_POR_SEGUNDO, type Abate, type MatchView } from '@omi-bomba/rules';
import { Avatar } from '../../components/Avatar';
import { Icone } from '../../components/Icone';
import { Retrato } from '../../components/Retrato';
import { segundosRestantes } from '../../jogo/desenho';
import { frase, type NomeDe } from './frases';
import { Pips } from './Placar';

/** Quanto tempo o "Vai!" fica na tela depois da contagem. */
const VAI_MS = 750;
/** Um abate fica no registro ao vivo por este tempo. */
const ABATE_A_VISTA = 6 * PASSOS_POR_SEGUNDO;

/**
 * A contagem por cima da arena: 3, 2, 1 e "Vai!". Cada número entra com um
 * estalo (a `key` remonta o elemento, e a animação recomeça).
 */
export function Contagem({ v }: { v: MatchView }) {
  const fase = v.fase;
  const antes = useRef(fase);
  const [vai, setVai] = useState(false);

  useEffect(() => {
    const veioDaContagem = antes.current === 'CONTAGEM' && fase === 'JOGANDO';
    antes.current = fase;
    if (!veioDaContagem) { setVai(false); return; }
    setVai(true);
    const t = setTimeout(() => setVai(false), VAI_MS);
    return () => clearTimeout(t);
  }, [fase]);

  if (v.endReason !== null) return null;
  const contando = fase === 'CONTAGEM';
  if (!contando && !vai) return <div className="contagem" role="status" aria-live="assertive" />;
  const texto = contando ? String(Math.max(1, segundosRestantes(v))) : 'Vai!';
  return (
    <div className="contagem" role="status" aria-live="assertive" aria-atomic="true">
      {contando && <span className="contagem-rodada">Rodada {v.rodada}</span>}
      <span key={texto} className={`contagem-numero ${contando ? '' : 'contagem-numero--vai'}`}>{texto}</span>
    </div>
  );
}

/**
 * O fim da rodada: quem venceu (o retrato comemorando), como ficou o placar
 * dele e quando vem a próxima. A faixa foge do vencedor: se ele está na metade
 * de cima da arena ela aparece embaixo, e vice-versa — quem comemora na arena
 * é o boneco, e a faixa não pode ficar em cima dele.
 */
export function FimDaRodada({ v, sala, eu, nomeDe, grande = false }: {
  v: MatchView; sala: RoomView; eu: string; nomeDe: NomeDe;
  /** Em tela larga a arena é enorme, e a faixa cresce junto. */
  grande?: boolean;
}) {
  if (v.fase !== 'FIM_DA_RODADA' || v.endReason !== null) return <div className="rodada-fim-regiao" role="status" aria-live="polite" />;
  const id = v.vencedorDaRodada;
  const vencedor = id ? sala.players.find((p) => p.id === id) : undefined;
  const naArena = id ? v.jogadores.find((j) => j.id === id) : undefined;
  const embaixo = naArena ? naArena.y < ALTURA / 2 : false;
  const feitas = id ? v.placar[id] ?? 0 : 0;
  const decidiu = feitas >= v.options.vitorias;
  const s = segundosRestantes(v);
  return (
    <div className={`rodada-fim-regiao ${embaixo ? 'rodada-fim-regiao--embaixo' : ''}`} role="status" aria-live="polite">
      <div className={`rodada-fim ${grande ? 'rodada-fim--grande' : ''}`}>
        {vencedor ? (
          <span className="rodada-fim-foto"><Retrato personagem={vencedor.personagem} tamanho={grande ? 88 : 60} pose="vitoria" animado /></span>
        ) : (
          <span className="rodada-fim-foto rodada-fim-foto--empate"><Icone nome="relogio" tamanho={grande ? 40 : 28} /></span>
        )}
        <div className="rodada-fim-texto">
          <strong>{vencedor ? (id === eu ? 'Você venceu a rodada!' : `${vencedor.nickname} venceu a rodada`) : 'Empate!'}</strong>
          {vencedor ? <Pips feitas={feitas} alvo={v.options.vitorias} novo /> : <span className="rodada-fim-sub">Ninguém pontua.</span>}
          {/* A contagem muda a cada segundo dentro de uma região viva: quem ouve a tela escutaria
              "em 3", "em 2", "em 1" por cima do resultado. A próxima rodada já se anuncia na contagem dela. */}
          <span className="rodada-fim-sub" aria-hidden={decidiu ? undefined : true}>
            {decidiu ? 'Fechou a partida!' : s > 0 ? `Rodada ${v.rodada + 1} em ${s}…` : `Rodada ${v.rodada + 1}…`}
          </span>
        </div>
      </div>
      <span className="sr-only">
        {v.abates.filter((a) => a.rodada === v.rodada).map((a) => frase(a, nomeDe)).join('. ')}
      </span>
    </div>
  );
}

/** Um abate em desenho: quem → quem. A frase inteira vai junto para quem ouve a tela (e aparece em tela larga). */
export function LinhaDeAbate({ a, personagemDe, nomeDe, tamanho = 20 }: {
  a: Abate; personagemDe: (id: string | null) => Personagem | undefined; nomeDe: NomeDe; tamanho?: number;
}) {
  const autor = a.autor !== null && a.autor !== a.vitima ? personagemDe(a.autor) : undefined;
  const vitima = personagemDe(a.vitima);
  return (
    <li className="abate" data-causa={a.causa === 'FECHAMENTO' ? 'arena' : a.autor === a.vitima ? 'propria' : 'fogo'}>
      <span className="abate-desenho" aria-hidden>
        {autor && <Avatar personagem={autor} tamanho={tamanho} />}
        <Icone nome={a.causa === 'FECHAMENTO' ? 'bloco' : 'estouro'} tamanho={Math.round(tamanho * 0.8)} className="abate-icone" />
        {vitima && <Avatar personagem={vitima} tamanho={tamanho} apagado />}
        {a.voltou && <Icone nome="girar" tamanho={Math.round(tamanho * 0.7)} className="abate-voltou" />}
      </span>
      <span className="abate-frase">{frase(a, nomeDe)}</span>
    </li>
  );
}

/**
 * O registro ao vivo: os últimos abates da rodada, por alguns segundos, em
 * desenho — fora da arena, para não cobrir a ação.
 */
export function Registro({ v, sala, nomeDe }: { v: MatchView; sala: RoomView; nomeDe: NomeDe }) {
  const personagemDe = (id: string | null) => sala.players.find((p) => p.id === id)?.personagem;
  const recentes = v.fase === 'JOGANDO'
    ? v.abates.filter((a) => a.rodada === v.rodada && v.passo - a.passo < ABATE_A_VISTA).slice(-3)
    : [];
  return (
    <ul className="registro-vivo" aria-live="polite" aria-label="Quem pegou quem">
      {recentes.map((a) => (
        <LinhaDeAbate key={`${a.passo}-${a.vitima}`} a={a} personagemDe={personagemDe} nomeDe={nomeDe} />
      ))}
    </ul>
  );
}
