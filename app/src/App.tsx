import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { PROTOCOL_VERSION, type ChatMessage, type RoomView } from '@omi-bomba/protocol';
import type { MatchView } from '@omi-bomba/rules';
import { conectar, type Conexao } from './net/socket';
import * as sessao from './net/sessao';
import { frase } from './net/mensagens';
import { avisar, definir, errar, ler, pontuou, useEstado, type Estado } from './state/loja';
import { limparArena, quadroAtual, receberQuadro } from './jogo/arena';
import { somDoQuadro, tocar } from './som';
import { Atmosfera } from './components/Atmosfera';
import { Avisos } from './components/Avisos';
import { Carregando } from './components/Carregando';
import { BloqueioConexao, FaixaConexao } from './components/Conexao';
import { Home } from './screens/Home';
import { Jogo } from './screens/Jogo';
import { Lobby } from './screens/Lobby';
import { Regras } from './screens/Regras';

type Tela = 'home' | 'entrando' | 'sala' | 'jogo';

/** Qual tela um estado mostra. Trocar de tela é o que ganha transição. */
function telaDe(e: Estado): Tela {
  if (e.tela === 'home') return 'home';
  if (!e.sala || !e.eu) return 'entrando';
  return e.sala.match !== null && e.sala.status !== 'LOBBY' ? 'jogo' : 'sala';
}

/**
 * View Transitions: o navegador fotografa a tela que sai e faz a troca
 * cruzada com a que entra. Onde não existe, ou para quem pediu menos
 * movimento, a tela nova só é montada (com a animação de `.tela`, ou nenhuma).
 */
/** Quanto a home espera pela sala antes de dar lugar ao "Entrando na sala…". */
const ESPERA_DA_SALA_MS = 400;

const transiciona = (): boolean =>
  typeof document.startViewTransition === 'function'
  && document.visibilityState === 'visible'
  && !matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * O estado que a tela MOSTRA. É o da loja, a não ser no instante em que a
 * tela muda (home → sala → partida → sala): aí a troca passa por uma View
 * Transition, e o que se vê fica um quadro atrás da loja. A loja nunca espera
 * a animação — rede e som seguem o estado de verdade.
 */
function useEstadoVisto(): Estado {
  const estado = useEstado();
  const [visto, setVisto] = useState(estado);
  const trocando = useRef(false);
  /** Desde quando a home está segurando a tela à espera da sala (ver abaixo). */
  const segurandoDesde = useRef<number | null>(null);

  useLayoutEffect(() => {
    if (visto === estado || trocando.current) return;
    const trocar = () => {
      segurandoDesde.current = null;
      if (telaDe(visto) === telaDe(ler()) || !transiciona()) { setVisto(ler()); return; }
      trocando.current = true;
      const acabar = () => { trocando.current = false; setVisto(ler()); };
      try {
        const t = document.startViewTransition(() => { flushSync(() => setVisto(ler())); });
        // Transição pulada (aba escondida, outra por cima) rejeita estas promessas: não é erro.
        t.ready.catch(() => {});
        t.finished.catch(() => {});
        t.updateCallbackDone.then(acabar, acabar);
      } catch {
        acabar();
      }
    };
    // Da home para a sala o estado passa por "entrando" enquanto o primeiro retrato da sala não
    // chega, o que costuma levar bem menos que a própria transição. Mostrar esse intervalo era
    // apagar a home para uma tela vazia e só então acender a sala: um pisca no primeiro clique
    // do jogo. A home fica no lugar até a sala chegar (uma troca só); o "Entrando na sala…" só
    // aparece se a espera passar de `ESPERA_DA_SALA_MS`.
    if (telaDe(visto) === 'home' && telaDe(estado) === 'entrando') {
      segurandoDesde.current ??= performance.now();
      const falta = ESPERA_DA_SALA_MS - (performance.now() - segurandoDesde.current);
      if (falta > 0) {
        const t = setTimeout(trocar, falta);
        return () => clearTimeout(t);
      }
    }
    trocar();
    return undefined;
  }, [estado, visto]);

  return visto;
}

/**
 * Os sons da sala: o que só se percebe comparando o retrato que chegou com o
 * anterior. Quem entrou, quem saiu, quem ficou pronto.
 */
function somDaSala(antes: RoomView | null, depois: RoomView): void {
  if (!antes || antes.code !== depois.code) return;
  const idsAntes = new Set(antes.players.map((p) => p.id));
  const idsDepois = new Set(depois.players.map((p) => p.id));
  if (depois.players.some((p) => !idsAntes.has(p.id))) tocar('entrou');
  else if (antes.players.some((p) => !idsDepois.has(p.id))) tocar('saiu');
  // "Pronto" só soa na sala de espera, e só para quem já estava nela: bot que
  // chega pronto já fez o som de quem entra.
  if (antes.status !== 'LOBBY' || depois.status !== 'LOBBY') return;
  const prontoAntes = new Map(antes.players.map((p) => [p.id, p.pronto]));
  if (depois.players.some((p) => p.pronto && prontoAntes.get(p.id) === false)) tocar('pronto');
}

export function App() {
  const estado = useEstadoVisto();
  const conexao = useRef<Conexao | null>(null);
  const chatVisivel = useRef(false);
  /** Saída pedida por quem joga: o "você saiu" do servidor é a confirmação, não um erro. */
  const saindo = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [regras, setRegras] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [convite, setConvite] = useState<string | null>(() => sessao.codigoDoConvite());

  const nomeDe = (sala: RoomView | null, id: string | null): string => {
    if (id === null) return 'Alguém';
    if (id === ler().eu) return 'Você';
    return sala?.players.find((p) => p.id === id)?.nickname ?? 'Alguém';
  };

  /** Avisos do que aconteceu no quadro: só o que vale um balão (o resto a arena mostra). */
  const narrar = (v: MatchView) => {
    const sala = ler().sala;
    const eu = ler().eu;
    for (const e of v.eventos) {
      if (e.tipo === 'MORTE' && e.playerId === eu) {
        if (e.autor === null) errar('A arena fechou em cima de você!');
        else if (e.autor === eu) errar('Você caiu na própria bomba!');
        else errar(`${nomeDe(sala, e.autor)} te pegou!`);
      }
      if (e.tipo === 'MALDICAO' && e.playerId === eu) {
        const efeito = { INVERTIDO: 'direcional invertido', SEM_BOMBA: 'sem bomba', LENTO: 'lento' }[e.maldicao];
        errar(e.de ? `${nomeDe(sala, e.de)} te passou a caveira: ${efeito}!` : `Caveira: ${efeito}!`);
      }
      if (e.tipo === 'MALDICAO' && e.de === eu) avisar(`Você passou a caveira para ${nomeDe(sala, e.playerId)}`);
      if (e.tipo === 'VOLTOU') {
        if (e.playerId === eu) pontuou('Você voltou para a arena!');
        else avisar(`${nomeDe(sala, e.playerId)} voltou da borda`);
      }
    }
    // O que fazer como fantasma e quem venceu a rodada não viram balão: a tela
    // da partida já mostra os dois no lugar certo (a faixa do jogador e a
    // faixa do fim da rodada, em `screens/jogo/`).
  };

  const voltarAoInicio = useCallback(() => {
    if (saindo.current !== null) { clearTimeout(saindo.current); saindo.current = null; }
    const codigo = ler().codigo;
    if (codigo) sessao.esquecer(codigo);
    sessao.esquecerUltima();
    conexao.current?.fechar();
    conexao.current = null;
    history.replaceState(null, '', '/');
    setConvite(null);
    limparArena();
    definir({ tela: 'home', sala: null, chat: [], codigo: null, eu: null, conexao: 'CONECTADO', naoLidas: 0 });
  }, []);

  const receber = (msg: { type: string; payload: unknown; stateVersion?: number }) => {
    switch (msg.type) {
      case 'room:snapshot': {
        const { chat, ...sala } = msg.payload as RoomView & { chat: ChatMessage[] };
        if (sala.match) receberQuadro(sala.match); else limparArena();
        somDaSala(ler().sala, sala);
        definir({ sala, chat });
        break;
      }
      case 'room:state': {
        const sala = msg.payload as RoomView;
        const atual = ler().sala;
        if (atual && sala.stateVersion < atual.stateVersion) break;
        // Partida encerrada pelo anfitrião só chega por aqui: sem isto o fim ficaria mudo.
        // O som lembra o que já tocou, então o `game:frame` do mesmo passo não repete.
        if (sala.match) { somDoQuadro(sala.match, quadroAtual()?.view ?? null, ler().eu); receberQuadro(sala.match); } else limparArena();
        somDaSala(atual, sala);
        definir({ sala });
        break;
      }
      case 'game:frame': {
        const v = msg.payload as MatchView;
        narrar(v);
        somDoQuadro(v, quadroAtual()?.view ?? null, ler().eu);
        receberQuadro(v);
        break;
      }
      case 'chat:message': {
        const { message } = msg.payload as { message: ChatMessage };
        const atual = ler();
        const alheia = message.playerId !== atual.eu;
        // Na sala de espera a conversa está sempre na tela: nada fica "não lido".
        const aVista = chatVisivel.current || atual.sala?.status === 'LOBBY';
        if (alheia && !chatVisivel.current) tocar('chat');
        definir({
          chat: [...atual.chat, message].slice(-200),
          naoLidas: aVista || !alheia ? atual.naoLidas : atual.naoLidas + 1,
        });
        break;
      }
      case 'system:notice': {
        const { code, params } = msg.payload as { code: string; params?: Record<string, unknown> };
        const sala = ler().sala;
        if (code === 'BOT_ASSUMIU' || code === 'EXPULSO' || code === 'NOVO_HOST') tocar('aviso');
        if (code === 'BOT_ASSUMIU') avisar(`Um bot assumiu o personagem de ${String(params?.apelido)}`);
        else if (code === 'EXPULSO') avisar(`${String(params?.apelido)} foi expulso`);
        else if (code === 'NOVO_HOST') avisar(`${nomeDe(sala, String(params?.hostId))} agora é o anfitrião`);
        break;
      }
      case 'error': {
        const { code, params } = msg.payload as { code: string; params?: { motivo?: string } };
        if (code === 'INVALID_TOKEN' || code === 'ROOM_NOT_FOUND') {
          // Quem saiu de propósito ouve a confirmação, sem o som nem a cor de erro.
          if (params?.motivo === 'FORA_DA_SALA' && saindo.current !== null) avisar('Você saiu da sala.');
          else if (params?.motivo === 'FORA_DA_SALA') { tocar('erro'); errar('Você saiu da sala.'); }
          else if (code === 'ROOM_NOT_FOUND') { tocar('erro'); errar('Essa sala não existe mais.'); }
          voltarAoInicio();
          return;
        }
        if (code === 'SESSION_TAKEN') return;
        tocar('erro');
        errar(frase(params?.motivo ?? code));
        break;
      }
      default:
        break;
    }
  };

  const entrar = (s: sessao.Sessao) => {
    sessao.guardar(s.roomCode, s.sessionToken);
    sessao.lembrarSala(s.roomCode);
    history.replaceState(null, '', `/j/${s.roomCode}`);
    limparArena();
    definir({ tela: 'sala', eu: s.playerId, codigo: s.roomCode, sala: null, chat: [], naoLidas: 0 });
    conexao.current?.fechar();
    conexao.current = conectar(s.wsUrl, s.sessionToken, {
      aoReceber: (m) => receber(m as never),
      aoMudarEstado: (c) => definir({ conexao: c }),
    });
  };

  useEffect(() => {
    void sessao.retomar(convite).then((s) => { if (s) entrar(s); });
    return () => conexao.current?.fechar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Versão nova no ar: o cliente velho pede para recarregar em vez de errar calado.
  useEffect(() => {
    const conferir = async () => {
      try {
        const r = await fetch('/api/health');
        const d = (await r.json()) as { protocolVersion?: number };
        if (typeof d.protocolVersion === 'number' && d.protocolVersion !== PROTOCOL_VERSION) definir({ conexao: 'DESATUALIZADO' });
      } catch { /* offline: a faixa de conexão já avisa */ }
    };
    void conferir();
    const aoVoltar = () => { if (document.visibilityState === 'visible') void conferir(); };
    document.addEventListener('visibilitychange', aoVoltar);
    return () => document.removeEventListener('visibilitychange', aoVoltar);
  }, []);

  const enviar = (tipo: string, payload?: unknown) => conexao.current?.enviar(tipo as never, payload ?? {});

  const criar = async (i: sessao.Identidade) => {
    setOcupado(true);
    sessao.guardarIdentidade(i);
    try {
      entrar(await sessao.criarSala(i));
    } catch (e) {
      tocar('erro');
      errar(frase(e instanceof sessao.ErroApi ? e.codigo : 'ERRO'));
    } finally {
      setOcupado(false);
    }
  };

  const juntar = async (codigo: string, i: sessao.Identidade) => {
    setOcupado(true);
    sessao.guardarIdentidade(i);
    try {
      const token = sessao.guardado(codigo);
      const retomada = token ? await sessao.retomarSessao(codigo, token).catch(() => null) : null;
      entrar(retomada ?? await sessao.entrarNaSala(codigo, i));
    } catch (e) {
      tocar('erro');
      errar(frase(e instanceof sessao.ErroApi ? e.codigo : 'ERRO'));
      if (e instanceof sessao.ErroApi && e.codigo === 'ROOM_NOT_FOUND') { setConvite(null); history.replaceState(null, '', '/'); }
    } finally {
      setOcupado(false);
    }
  };

  const sair = () => {
    if (saindo.current !== null) return;
    enviar('player:leave');
    // O servidor costuma responder antes disto (e `voltarAoInicio` cancela a espera);
    // sem resposta (conexão caída), a tela volta sozinha.
    saindo.current = setTimeout(voltarAoInicio, 150);
  };

  const jogarAqui = () => {
    const codigo = ler().codigo;
    const token = codigo ? sessao.guardado(codigo) : null;
    if (!codigo || !token) return voltarAoInicio();
    void sessao.retomarSessao(codigo, token).then(entrar).catch(voltarAoInicio);
  };

  // A tela da partida diz se a conversa está à vista (painel lateral ou gaveta aberta).
  const verChat = useCallback((aVista: boolean) => {
    chatVisivel.current = aVista;
    if (aVista && ler().naoLidas > 0) definir({ naoLidas: 0 });
  }, []);

  const sala = estado.sala;
  const tela = telaDe(estado);
  const naArena = tela === 'jogo' && sala !== null;
  const conexaoDaSala = estado.tela === 'sala' ? estado.conexao : 'CONECTADO';

  return (
    <div className={`casca ${naArena ? 'casca--mesa' : ''}`} data-tela={tela}>
      <Atmosfera />
      <FaixaConexao estado={conexaoDaSala} />
      <Avisos avisos={estado.avisos} />

      {tela === 'home' && (
        <Home
          codigoDoConvite={convite}
          identidade={sessao.identidadeGuardada()}
          // A tela pode estar um passo atrás da loja (a home esperando a sala chegar): nesse
          // intervalo ela continua à vista, mas não aceita um segundo "Criar sala".
          ocupado={ocupado || ler().tela !== 'home'}
          aoCriar={(i) => void criar(i)}
          aoEntrar={(c, i) => void juntar(c, i)}
          aoAbrirRegras={() => setRegras(true)}
        />
      )}

      {tela === 'entrando' && <Carregando texto="Entrando na sala…" />}

      {tela === 'sala' && sala && estado.eu && (
        <Lobby
          sala={sala}
          eu={estado.eu}
          chat={estado.chat}
          enviar={enviar}
          aoSair={sair}
          aoAbrirRegras={() => setRegras(true)}
        />
      )}

      {naArena && estado.eu && (
        <div className="tela">
          <Jogo
            sala={sala}
            eu={estado.eu}
            chat={estado.chat}
            naoLidas={estado.naoLidas}
            enviar={enviar}
            aoAbrirRegras={() => setRegras(true)}
            aoSair={sair}
            aoVerChat={verChat}
          />
        </div>
      )}

      {regras && <Regras aoFechar={() => setRegras(false)} />}

      <BloqueioConexao estado={conexaoDaSala} aoJogarAqui={jogarAqui} aoVoltar={voltarAoInicio} />
    </div>
  );
}
