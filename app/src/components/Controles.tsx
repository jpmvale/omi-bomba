import { useEffect, useRef } from 'react';
import type { Dir } from '@omi-bomba/rules';
import { direcaoDoToque, manipuloEm } from '../jogo/direcional';
import { vibrar } from '../som';
import { Bomba } from './Marca';

/**
 * Controle de toque: um direcional e o botão da bomba, um para cada polegar.
 *
 * O direcional é uma área só, e não quatro botões: o dedo arrasta de uma
 * direção para outra sem levantar. Com quatro botões separados, deslizar do ←
 * para o ↑ soltava o primeiro sem apertar o segundo.
 *
 * - A ÁREA de toque (`.direcional`) é bem maior que o DESENHO (`.dir-prato`):
 *   o polegar que erra o prato por um dedo ainda anda. A direção é sempre em
 *   relação ao centro do prato.
 * - Zona morta e histerese moram em `jogo/direcional.ts` (com teste).
 * - O manípulo segue o dedo e a seta da direção acende — mexendo direto no
 *   DOM, sem passar pelo React: são dezenas de eventos por segundo.
 * - Cada polegar é um ponteiro: o direcional guarda o SEU (`pointerId`) e
 *   ignora os outros, então andar segurando e soltar bomba com a outra mão
 *   não se atrapalham.
 *
 * O contrato com `ligarControles` não muda: `aoDirecionar` só é chamado
 * quando a direção MUDA, `aoBomba` uma vez por aperto.
 */
export function Controles({
  aoDirecionar, aoBomba, canhoto = false, validas = null, rotuloDaBomba = 'Soltar bomba', semBomba = false,
}: {
  aoDirecionar: (d: Dir | null) => void;
  aoBomba: () => void;
  /** Troca os lados: bomba à esquerda. */
  canhoto?: boolean;
  /** As direções que fazem algo agora (fantasma na borda de cima/baixo só anda para os lados). `null` = todas. */
  validas?: readonly Dir[] | null;
  rotuloDaBomba?: string;
  /** A maldição "sem bomba": o botão fica apagado (o aperto ainda vai ao servidor, que é quem decide). */
  semBomba?: boolean;
}) {
  const area = useRef<HTMLDivElement>(null);
  const prato = useRef<HTMLDivElement>(null);
  const manipulo = useRef<HTMLSpanElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const dedo = useRef<number | null>(null);
  const ultima = useRef<Dir | null>(null);
  const centro = useRef({ x: 0, y: 0, raio: 60 });
  const avisar = useRef(aoDirecionar);
  avisar.current = aoDirecionar;

  const mudar = (d: Dir | null) => {
    if (d === ultima.current) return;
    ultima.current = d;
    if (prato.current) prato.current.dataset.dir = d ?? '';
    avisar.current(d);
  };

  const acompanhar = (e: React.PointerEvent) => {
    const c = centro.current;
    const dx = e.clientX - c.x;
    const dy = e.clientY - c.y;
    const [mx, my] = manipuloEm(dx, dy, c.raio);
    if (manipulo.current) manipulo.current.style.transform = `translate3d(${mx.toFixed(1)}px, ${my.toFixed(1)}px, 0)`;
    mudar(direcaoDoToque(dx, dy, c.raio, ultima.current));
  };

  const soltar = (e: React.PointerEvent) => {
    if (e.pointerId !== dedo.current) return;
    dedo.current = null;
    if (prato.current) delete prato.current.dataset.tocando;
    if (manipulo.current) manipulo.current.style.transform = '';
    mudar(null);
  };

  // A tela trocou com o dedo em cima (fim da rodada, menu): o boneco não fica andando sozinho.
  useEffect(() => () => { if (ultima.current !== null) avisar.current(null); }, []);

  const apertarBomba = () => {
    aoBomba();
    vibrar(8);
    const b = botao.current;
    if (!b) return;
    // Reinicia a onda do aperto mesmo em rajada: tira a classe, força o estilo, põe de novo.
    b.classList.remove('botao-bomba--onda');
    void b.offsetWidth;
    b.classList.add('botao-bomba--onda');
  };

  return (
    <div className="controles" data-lado={canhoto ? 'canhoto' : 'destro'}>
      <div
        ref={area}
        className="direcional"
        role="group"
        aria-label="Direcional: encoste e arraste para andar"
        data-som="nenhum"
        onPointerDown={(e) => {
          if (dedo.current !== null) return;
          const r = prato.current!.getBoundingClientRect();
          centro.current = { x: r.left + r.width / 2, y: r.top + r.height / 2, raio: r.width / 2 };
          dedo.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          prato.current!.dataset.tocando = '';
          acompanhar(e);
        }}
        onPointerMove={(e) => { if (e.pointerId === dedo.current) acompanhar(e); }}
        onPointerUp={soltar}
        onPointerCancel={soltar}
        onLostPointerCapture={soltar}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div ref={prato} className="dir-prato" data-dir="" data-validas={validas ? validas.join(' ') : undefined} aria-hidden>
          <svg className="dir-setas" viewBox="0 0 100 100" focusable="false">
            <path className="dir-seta" data-d="CIMA" d="M50 6l11 12H39z" />
            <path className="dir-seta" data-d="BAIXO" d="M50 94L39 82h22z" />
            <path className="dir-seta" data-d="ESQUERDA" d="M6 50l12-11v22z" />
            <path className="dir-seta" data-d="DIREITA" d="M94 50L82 61V39z" />
          </svg>
          <span ref={manipulo} className="dir-manipulo" />
        </div>
      </div>
      <div className="bomba-zona">
        <button
          ref={botao}
          type="button"
          className="botao-bomba"
          aria-label={rotuloDaBomba}
          data-som="nenhum"
          data-sem-bomba={semBomba ? '' : undefined}
          onPointerDown={(e) => {
            // O aperto vale na descida do dedo, não no clique: são 100 ms a menos de pavio.
            e.preventDefault();
            e.currentTarget.dataset.apertado = '';
            apertarBomba();
          }}
          onPointerUp={(e) => { delete e.currentTarget.dataset.apertado; }}
          onPointerCancel={(e) => { delete e.currentTarget.dataset.apertado; }}
          onPointerLeave={(e) => { delete e.currentTarget.dataset.apertado; }}
          // Clique sem ponteiro (leitor de tela, controle por chave) também solta a bomba.
          onClick={(e) => { if (e.detail === 0) apertarBomba(); }}
          onContextMenu={(e) => e.preventDefault()}
        >
          <Bomba className="botao-bomba-desenho" />
        </button>
      </div>
    </div>
  );
}
