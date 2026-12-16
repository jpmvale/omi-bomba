import type { CSSProperties } from 'react';
import type { PublicPlayer, RoomView } from '@omi-bomba/protocol';
import { ALCANCE_INICIAL, ALTURA, TICK_MS, anelEm, type Dir, type JogadorVisto, type MatchView } from '@omi-bomba/rules';
import { Avatar } from '../../components/Avatar';
import { corDoPersonagem } from '../../components/cores';
import { Icone, type NomeDoIcone } from '../../components/Icone';
import { IconeDeItem } from '../../components/IconeDeItem';
import { NOME_DA_MALDICAO, vitorias } from './frases';
import type { Formato } from './uso';

type Estado = 'vivo' | 'morto' | 'borda' | 'caiu';

const MARCA: Partial<Record<Estado, NomeDoIcone>> = { borda: 'fantasma', caiu: 'semSinal' };
const DITO: Record<Estado, string> = { vivo: 'na arena', morto: 'fora da rodada', borda: 'fantasma na borda', caiu: 'sem conexão' };
/** O diâmetro do retrato no placar de cada formato. */
const FOTO: Record<Formato, number> = { pe: 30, deitado: 24, largo: 38 };

function estadoDe(p: PublicPlayer, j: JogadorVisto | undefined, v: MatchView): Estado {
  if (p.connection !== 'CONECTADO' && !p.bot) return 'caiu';
  if (!j || j.vivo) return 'vivo';
  return j.fantasma && v.fase === 'JOGANDO' ? 'borda' : 'morto';
}

/** As vitórias em pontos, até o alvo da partida: o placar inteiro cabe num relance. */
export function Pips({ feitas, alvo, novo = false }: { feitas: number; alvo: number; novo?: boolean }) {
  return (
    <span className="pips" role="img" aria-label={`${vitorias(feitas)} de ${alvo}`}>
      {Array.from({ length: alvo }, (_, i) => (
        <i key={i} className={`pip ${i < feitas ? 'pip--cheio' : ''} ${novo && i === feitas - 1 ? 'pip--novo' : ''}`} />
      ))}
    </span>
  );
}

/**
 * O placar: os jogadores na ordem da partida, cada um com o retrato no anel
 * da sua cor, as vitórias em pontos e o estado (na arena, fantasma na borda,
 * fora, sem conexão). Em tela larga cada linha ainda mostra os poderes.
 */
export function Placar({ v, sala, eu, formato }: { v: MatchView; sala: RoomView; eu: string; formato: Formato }) {
  const alvo = v.options.vitorias;
  return (
    <ol className="p-placar" aria-label="Placar">
      {v.playerOrder.map((id) => {
        const p = sala.players.find((x) => x.id === id);
        const j = v.jogadores.find((x) => x.id === id);
        if (!p) return null;
        const estado = estadoDe(p, j, v);
        const feitas = v.placar[id] ?? 0;
        const marca = MARCA[estado];
        const venceuAgora = v.fase === 'FIM_DA_RODADA' && v.vencedorDaRodada === id;
        return (
          <li
            key={id}
            className="pl"
            data-eu={id === eu ? '' : undefined}
            data-estado={estado}
            data-venceu={venceuAgora ? '' : undefined}
            style={{ '--cor': corDoPersonagem(p.personagem) } as CSSProperties}
          >
            <Avatar personagem={p.personagem} tamanho={FOTO[formato]} apagado={estado !== 'vivo'}>
              {marca && <span className="pl-marca"><Icone nome={marca} tamanho={formato === 'largo' ? 14 : 12} /></span>}
            </Avatar>
            <span className="pl-nome corta">{id === eu ? 'Você' : p.nickname}</span>
            <Pips feitas={feitas} alvo={alvo} novo={venceuAgora} />
            <span className="sr-only">, {DITO[estado]}</span>
            {formato === 'largo' && (
              <span className="pl-extra">
                {j?.vivo ? <Poderes j={j} compacto /> : <span className="pl-estado">{DITO[estado]}</span>}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function Ficha({ tipo, valor, dito }: { tipo: 'FOGO' | 'BOMBA' | 'VELOCIDADE' | 'CHUTE' | 'LUVA'; valor?: number; dito: string }) {
  return (
    <span className="ficha" role="img" aria-label={dito}>
      <IconeDeItem tipo={tipo} tamanho={20} />
      {valor !== undefined && <b aria-hidden>{valor}</b>}
    </span>
  );
}

/**
 * O que o jogador tem, com o desenho do item da arena. `compacto` (as linhas
 * dos outros, em tela larga) mostra só o que passou do começo; o meu mostra
 * fogo, bombas e velocidade sempre, para a faixa não mudar de lugar.
 */
export function Poderes({ j, compacto = false }: { j: JogadorVisto; compacto?: boolean }) {
  return (
    <span className="poderes">
      {(!compacto || j.alcance > ALCANCE_INICIAL) && <Ficha tipo="FOGO" valor={j.alcance} dito={`fogo ${j.alcance}`} />}
      {(!compacto || j.bombas > 1) && <Ficha tipo="BOMBA" valor={j.bombas} dito={`${j.bombas} ${j.bombas === 1 ? 'bomba' : 'bombas'}`} />}
      {(!compacto || j.velocidade > 0) && <Ficha tipo="VELOCIDADE" valor={j.velocidade} dito={`velocidade ${j.velocidade}`} />}
      {j.chute && <Ficha tipo="CHUTE" dito="chute" />}
      {j.luva && <Ficha tipo="LUVA" dito="luva" />}
      {compacto && j.maldicao && (
        <span className="ficha ficha--maldicao" role="img" aria-label={`caveira: ${NOME_DA_MALDICAO[j.maldicao.tipo].toLowerCase()}`}>
          <IconeDeItem tipo="CAVEIRA" tamanho={20} />
        </span>
      )}
    </span>
  );
}

/**
 * A faixa do MEU jogador: os poderes em fichas, a caveira com o nome do que
 * ela faz e quanto falta, e — morto — o que dá para fazer da borda.
 */
export function MeuEstado({ j, v }: { j: JogadorVisto; v: MatchView }) {
  if (!j.vivo) {
    if (v.fase !== 'JOGANDO') return null;
    return (
      <p className="meu-dica">
        <Icone nome="fantasma" tamanho={18} />
        <span><strong>Você virou fantasma.</strong> Ande pela borda e arremesse bombas para dentro: pegou alguém, você volta.</span>
      </p>
    );
  }
  const falta = j.maldicao ? Math.max(0, Math.ceil(((j.maldicao.atePasso - v.passo) * TICK_MS) / 1000)) : 0;
  return (
    <div className="meu" aria-label="Seus poderes">
      <Poderes j={j} />
      {j.maldicao && (
        <span className="ficha ficha--maldicao ficha--escrita">
          <IconeDeItem tipo="CAVEIRA" tamanho={20} />
          <span>{NOME_DA_MALDICAO[j.maldicao.tipo]}</span>
          <b className="num">{falta}s</b>
        </span>
      )}
    </div>
  );
}

const LATERAIS: readonly Dir[] = ['CIMA', 'BAIXO', 'ESQUERDA', 'DIREITA'];
const DEITADAS: readonly Dir[] = ['ESQUERDA', 'DIREITA'];

/**
 * As direções que movem o fantasma onde ele está: nas bordas de cima e de
 * baixo, só ← e →; nas laterais, ↑ e ↓ (e ← → valem como subir e descer).
 * `null` para quem está vivo: todas valem.
 */
export function direcoesDoFantasma(j: JogadorVisto | undefined): readonly Dir[] | null {
  if (!j || j.vivo || !j.fantasma) return null;
  const [, y] = anelEm(j.fantasma.anel);
  return y === 0 || y === ALTURA - 1 ? DEITADAS : LATERAIS;
}
