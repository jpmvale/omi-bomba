import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChatMessage, Personagem, RoomView } from '@omi-bomba/protocol';
import { TICK_MS, type Dir, type MatchView } from '@omi-bomba/rules';
import { BotaoSom } from '../components/BotaoSom';
import { Carregando } from '../components/Carregando';
import { Chat } from '../components/Chat';
import { Controles } from '../components/Controles';
import { Gaveta } from '../components/Gaveta';
import { Icone } from '../components/Icone';
import { quadroAnterior, quadroAtual, useArena } from '../jogo/arena';
import { desenharArena, medir } from '../jogo/desenho';
import { direcoesDoFantasma } from '../jogo/direcional';
import { ligarControles, type Controle } from '../jogo/entrada';
import { criarPrevisao, type Previsao } from '../jogo/previsao';
import { FimDePartida } from './jogo/FimDePartida';
import { vitorias, type NomeDe } from './jogo/frases';
import { Menu } from './jogo/Menu';
import { Contagem, FimDaRodada, Registro } from './jogo/Momentos';
import { MeuEstado, Placar } from './jogo/Placar';
import { useCalmo, useCanhoto, useFormato, useTelaAcesa, useTelaCheia, useToque } from './jogo/uso';

type Enviar = (tipo: string, payload?: unknown) => void;

/** Densidade máxima do canvas: acima de 3 ninguém vê a diferença, e o celular paga em bateria. */
const DPR_MAX = 3;
/** Teto de pixels do canvas (monitor grande com densidade 2): além disto a pintura a 60 qps pesa à toa. */
const PIXELS_MAX = 5_000_000;
/** Nos últimos segundos antes de a arena fechar o relógio muda de cor. */
const ALERTA_S = 10;

/**
 * A tela da partida.
 *
 * A arena é a estrela: ela ocupa o que a tela tem, e todo o resto se arruma
 * em volta, de três jeitos (`useFormato`, e as mesmas consultas em
 * `estilos/jogo.css`): celular em pé (cabeçalho, placar, arena de borda a
 * borda, controles na zona do polegar), celular deitado (arena no meio, um
 * polegar de cada lado) e tela larga (arena grande e painel lateral com
 * placar e conversa). A página não rola: a partida é uma folha fixa do
 * tamanho da janela.
 *
 * O tamanho do canvas é o do contêiner que o CSS deu a ele (`ResizeObserver`),
 * arredondado para a casa inteira.
 */
export function Jogo({
  sala, eu, chat, naoLidas, enviar, aoSair, aoAbrirRegras, aoVerChat,
}: {
  sala: RoomView;
  eu: string;
  chat: ChatMessage[];
  naoLidas: number;
  enviar: Enviar;
  aoSair: () => void;
  aoAbrirRegras: () => void;
  /** A conversa está na tela (painel ou gaveta aberta)? Quem conta as não lidas é o App. */
  aoVerChat: (aVista: boolean) => void;
}) {
  const v = useArena() ?? sala.match;
  const caixa = useRef<HTMLDivElement>(null);
  const tela = useRef<HTMLCanvasElement>(null);
  const controle = useRef<Controle | null>(null);
  const previsao = useRef<Previsao | null>(null);
  const [chatAberto, setChatAberto] = useState(false);
  const [menuAberto, setMenuAberto] = useState(false);
  const formato = useFormato();
  const toque = useToque();
  const calmo = useCalmo();
  const telaCheia = useTelaCheia();
  const [canhoto, setCanhoto] = useCanhoto();

  const euJogador = sala.players.find((p) => p.id === eu);
  const jogo = v && v.playerOrder.includes(eu) && !euJogador?.bot ? v : null;
  const personagens = useMemo(
    () => new Map<string, Personagem>(sala.players.map((p) => [p.id, p.personagem])),
    [sala.players],
  );
  const matchId = v?.matchId ?? null;
  const acabou = sala.status === 'FIM_DE_PARTIDA' || (v?.endReason ?? null) !== null;
  /** O que ocupa a base da tela: é o CSS que decide quanto espaço cada um pede. */
  const base = acabou ? 'fim' : !jogo ? 'assistindo' : toque ? 'toque' : 'teclado';

  // Teclado e toque mandam a entrada; quem assiste não manda nada.
  useEffect(() => {
    if (!jogo || !matchId) return;
    // O próprio boneco anda na hora; o servidor confirma depois (`previsao.ts`).
    const p = criarPrevisao(eu);
    previsao.current = p;
    const c = ligarControles((dir: Dir | null, bomba: boolean) => {
      const seq = p.registrar(dir, bomba, performance.now());
      enviar('game:input', { matchId, dir, bomba, seq });
    });
    controle.current = c;
    return () => { c.desligar(); controle.current = null; previsao.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchId, Boolean(jogo)]);

  // O laço de desenho: lê o último quadro direto da loja da arena.
  const calmoAgora = useRef(calmo);
  calmoAgora.current = calmo;
  useEffect(() => {
    const c = tela.current;
    const box = caixa.current;
    const ctx = c?.getContext('2d');
    if (!c || !box || !ctx) return;
    let quadro = 0;
    let medidas = medir(320, 280);
    let dpr = 1;

    const ajustar = () => {
      medidas = medir(box.clientWidth, box.clientHeight);
      const area = medidas.largura * medidas.altura;
      dpr = Math.min(window.devicePixelRatio || 1, DPR_MAX, Math.sqrt(PIXELS_MAX / area));
      const largura = Math.round(medidas.largura * dpr);
      const altura = Math.round(medidas.altura * dpr);
      if (c.width !== largura || c.height !== altura) {
        c.width = largura;
        c.height = altura;
      }
      c.style.width = `${medidas.largura}px`;
      c.style.height = `${medidas.altura}px`;
      // O CSS de quem fica por cima da arena (contagem, faixa) se mede pela casa.
      box.style.setProperty('--casa', `${medidas.casa}px`);
      box.dataset.casa = String(medidas.casa);
    };
    ajustar();
    const obs = new ResizeObserver(ajustar);
    obs.observe(box);
    // Arrastar a janela para outro monitor muda a densidade sem mudar o tamanho da caixa.
    window.addEventListener('resize', ajustar);

    const pintar = (agora: number) => {
      const atual = quadroAtual();
      if (atual) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const previsto = previsao.current?.onde(atual.view, atual.grade, agora) ?? null;
        desenharArena(ctx, medidas, atual, quadroAnterior(), personagens, agora, eu, previsto, { calmo: calmoAgora.current });
      }
      quadro = requestAnimationFrame(pintar);
    };
    quadro = requestAnimationFrame(pintar);
    return () => {
      cancelAnimationFrame(quadro);
      obs.disconnect();
      window.removeEventListener('resize', ajustar);
    };
  }, [personagens, eu, Boolean(v)]);

  // A página não rola durante a partida, e o CSS da casca (onde ficam os avisos) sabe o que há na base.
  useEffect(() => {
    const raiz = document.documentElement;
    raiz.dataset.partida = base;
    return () => { delete raiz.dataset.partida; };
  }, [base]);

  useTelaAcesa(!acabou);

  // A conversa está à vista no painel lateral (tela larga) ou com a gaveta aberta.
  const conversaAVista = formato === 'largo' || chatAberto;
  useEffect(() => {
    aoVerChat(conversaAVista);
    return () => aoVerChat(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversaAVista]);
  // Virou tela larga com a gaveta aberta: a conversa já está no painel.
  useEffect(() => { if (formato === 'largo') setChatAberto(false); }, [formato]);

  if (!v) return <Carregando texto="Carregando a arena…" />;

  const souHost = sala.hostId === eu;
  const nomeDe: NomeDe = (id) => (id === eu ? 'Você' : sala.players.find((p) => p.id === id)?.nickname ?? 'Alguém');
  const euNaArena = jogo ? v.jogadores.find((j) => j.id === eu) : undefined;
  const fechando = v.fase === 'JOGANDO' && v.passo >= v.fechaNoPasso;
  const conversa = (altura?: number) => (
    <Chat
      mensagens={chat}
      jogadores={sala.players}
      eu={eu}
      silenciado={euJogador?.silenciado ?? false}
      aoEnviar={(text) => enviar('chat:send', { text })}
      {...(altura === undefined ? {} : { altura })}
    />
  );
  const acoes = (
    <div className="p-acoes icones">
      {formato === 'largo' && <BotaoSom />}
      {formato !== 'largo' && (
        <button type="button" className="icone p-chat" aria-label={naoLidas > 0 ? `Conversa, ${naoLidas} ${naoLidas === 1 ? 'nova' : 'novas'}` : 'Conversa'} onClick={() => setChatAberto(true)}>
          <Icone nome="chat" />
          {naoLidas > 0 && <span className="p-conta" aria-hidden>{naoLidas > 9 ? '9+' : naoLidas}</span>}
        </button>
      )}
      <button type="button" className="icone" aria-label="Menu da partida" aria-haspopup="dialog" onClick={() => setMenuAberto(true)}>
        <Icone nome="menu" />
      </button>
    </div>
  );

  return (
    <div
      className="partida"
      data-formato={formato}
      data-base={base}
      data-lado={canhoto ? 'canhoto' : 'destro'}
      data-fase={acabou ? 'FIM' : v.fase}
      data-fechando={fechando ? '' : undefined}
      // Toque longo não abre menu do navegador no meio da partida; o botão direito do mouse continua sendo de quem o usa.
      onContextMenu={(e) => { if ((e.nativeEvent as PointerEvent).pointerType === 'touch' && !(e.target instanceof HTMLInputElement)) e.preventDefault(); }}
    >
      <header className="p-topo">
        <div className="p-rodada">
          <strong>Rodada {v.rodada}</strong>
          <span>até {vitorias(v.options.vitorias)}</span>
        </div>
        <Relogio v={v} />
        {acoes}
      </header>

      <Placar v={v} sala={sala} eu={eu} formato={formato} />

      <div ref={caixa} className="p-arena">
        <canvas ref={tela} className="arena" role="img" aria-label="A arena" />
        <Contagem v={v} />
        <FimDaRodada v={v} sala={sala} eu={eu} nomeDe={nomeDe} grande={formato === 'largo'} />
      </div>

      <div className="p-meu">
        {euNaArena && !acabou && <MeuEstado j={euNaArena} v={v} />}
        <Registro v={v} sala={sala} nomeDe={nomeDe} />
      </div>

      <div className="p-base">
        {base === 'toque' && (
          <Controles
            aoDirecionar={(d) => controle.current?.toque(d)}
            aoBomba={() => controle.current?.bomba()}
            canhoto={canhoto}
            validas={euNaArena && !euNaArena.vivo && euNaArena.fantasma ? direcoesDoFantasma(euNaArena.fantasma.anel) : null}
            rotuloDaBomba={euNaArena && !euNaArena.vivo ? 'Arremessar bomba para dentro' : 'Soltar bomba'}
            semBomba={euNaArena?.maldicao?.tipo === 'SEM_BOMBA'}
          />
        )}
        {base === 'teclado' && <DicaDeTeclado fantasma={euNaArena ? !euNaArena.vivo : false} />}
        {base === 'assistindo' && (
          <p className="p-assistindo">
            <Icone nome="olho" tamanho={22} />
            <span><strong>Você está assistindo.</strong> Entra na próxima partida.</span>
          </p>
        )}
      </div>

      {formato === 'largo' && (
        <aside className="p-lado" aria-label="Conversa">
          <span className="rotulo">conversa</span>
          {conversa()}
        </aside>
      )}

      {acabou && (
        <FimDePartida
          v={v}
          sala={sala}
          eu={eu}
          souHost={souHost}
          nomeDe={nomeDe}
          enviar={enviar}
          registroAberto={formato === 'largo'}
          acoes={acoes}
        />
      )}

      {chatAberto && formato !== 'largo' && (
        <Gaveta rotulo="Conversa" aoFechar={() => setChatAberto(false)} className="p-gaveta-chat">
          {(fechar) => (
            <>
              <div className="gaveta-topo">
                <h2>Conversa</h2>
                <button type="button" className="icone" aria-label="Fechar" onClick={fechar}><Icone nome="fechar" /></button>
              </div>
              {conversa(formato === 'deitado' ? 120 : 280)}
            </>
          )}
        </Gaveta>
      )}

      {menuAberto && (
        <Menu
          codigo={sala.code}
          souHost={souHost}
          acabou={acabou}
          toque={base === 'toque'}
          canhoto={canhoto}
          telaCheia={telaCheia}
          aoMudarLado={setCanhoto}
          aoAbrirConversa={formato === 'largo' ? undefined : () => setChatAberto(true)}
          aoAbrirRegras={aoAbrirRegras}
          aoSair={aoSair}
          aoEncerrar={() => enviar('host:endMatch')}
          aoFechar={() => setMenuAberto(false)}
        />
      )}
    </div>
  );
}

/**
 * O relógio conta até a arena começar a fechar — é o prazo que importa para
 * quem joga. Nos últimos segundos ele avisa; fechando, vira o próprio aviso.
 */
function Relogio({ v }: { v: MatchView }) {
  const jogando = v.fase === 'JOGANDO';
  // Na contagem mostra o tempo cheio da rodada; depois dela, o que falta.
  const desde = jogando ? v.passo : v.faseAtePasso;
  const s = Math.max(0, Math.ceil(((v.fechaNoPasso - desde) * TICK_MS) / 1000));
  const fechando = jogando && v.passo >= v.fechaNoPasso;
  const estado = fechando ? 'fechando' : jogando && s <= ALERTA_S ? 'alerta' : v.fase === 'FIM_DA_RODADA' ? 'parado' : 'normal';
  const texto = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  return (
    <div className="p-relogio" data-estado={estado} role="timer" aria-label={fechando ? 'A arena está fechando' : `${texto} até a arena fechar`}>
      <Icone nome={fechando ? 'alerta' : 'relogio'} tamanho={18} />
      <span className="num">{fechando ? 'Fechando!' : v.fase === 'FIM_DA_RODADA' ? '–:––' : texto}</span>
    </div>
  );
}

/** Para quem joga no teclado: as teclas desenhadas, no lugar onde no celular ficam os controles. */
function DicaDeTeclado({ fantasma }: { fantasma: boolean }) {
  return (
    <div className="p-teclas" role="note" aria-label="Teclas: setas ou WASD para andar, espaço para a bomba">
      <span className="p-teclas-grupo" aria-hidden>
        <span className="setas">
          <span className="tecla">↑</span>
          <span className="tecla">←</span>
          <span className="tecla">↓</span>
          <span className="tecla">→</span>
        </span>
        <span className="p-teclas-legenda">{fantasma ? 'andar pela borda' : <>andar <small>ou WASD</small></>}</span>
      </span>
      <span className="p-teclas-grupo" aria-hidden>
        <span className="tecla tecla--larga">espaço</span>
        <span className="p-teclas-legenda">{fantasma ? 'arremessar para dentro' : <>bomba <small>e luva</small></>}</span>
      </span>
    </div>
  );
}
