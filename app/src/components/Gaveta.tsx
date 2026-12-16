import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

const FOCAVEIS = 'button:not(:disabled), input:not(:disabled), [href], [tabindex]:not([tabindex="-1"])';
/** Igual à duração de `gaveta-desce` em `componentes.css` (`--d-2`). */
const SAIDA_MS = 200;

/**
 * As gavetas abertas, da de baixo para a de cima. Quase sempre é uma só, mas
 * duas convivem: o menu saindo enquanto a conversa entra (200 ms), ou o
 * bloqueio de conexão por cima do que estivesse aberto. Só a de cima manda no
 * teclado, e a página só volta a rolar quando a última fecha.
 */
interface Aberta {
  el: HTMLElement;
  /** Para quem o foco volta quando ela fechar. */
  devolver: HTMLElement | null;
}
const abertas: Aberta[] = [];
let rolagemDaPagina = '';
const deCima = (el: HTMLElement | null): boolean => el !== null && abertas[abertas.length - 1]?.el === el;

/**
 * Gaveta no celular, modal em tela larga: sobe de baixo num, aparece no
 * centro no outro. Uma peça só para regras, troca de personagem, menus e
 * bloqueios.
 *
 * Cuida do que todo diálogo precisa e ninguém deveria reescrever:
 * - `Esc` e toque fora fecham (menos quando `aoFechar` não vem: aí é um
 *   bloqueio, e a única saída são os botões de dentro);
 * - o foco entra na gaveta ao abrir, fica preso nela no `Tab`, e volta para
 *   quem a abriu ao fechar;
 * - a página de trás não rola enquanto ela está aberta;
 * - a saída é animada: `fechar()` toca a animação e só depois chama `aoFechar`.
 *
 * `children` pode ser uma função que recebe `fechar`, para o botão "Entendi"
 * de dentro fechar com a mesma animação do `Esc`.
 */
export function Gaveta({
  rotulo, aoFechar, children, className = '', alerta = false,
}: {
  /** O nome do diálogo para quem não vê. */
  rotulo: string;
  aoFechar?: () => void;
  children: ReactNode | ((fechar: () => void) => ReactNode);
  className?: string;
  /** Diálogo que interrompe (queda de sessão, versão nova): lido na hora. */
  alerta?: boolean;
}) {
  const caixa = useRef<HTMLDivElement>(null);
  const [saindo, setSaindo] = useState(false);
  const jaSaindo = useRef(false);
  const aoFecharRef = useRef(aoFechar);
  aoFecharRef.current = aoFechar;

  const fechar = useCallback(() => {
    // Segundo `Esc` (ou segundo toque fora) durante a saída não agenda outro
    // fechamento: o segundo cairia depois, em cima de uma gaveta reaberta.
    if (!aoFecharRef.current || jaSaindo.current) return;
    jaSaindo.current = true;
    const semMovimento = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (semMovimento) { aoFecharRef.current(); return; }
    setSaindo(true);
    setTimeout(() => aoFecharRef.current?.(), SAIDA_MS);
  }, []);

  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const antes = document.activeElement as HTMLElement | null;
    // Aberta de dentro de outra gaveta (menu → conversa): quem a abriu some
    // junto com o menu, então o foco volta para quem abriu o menu.
    const dona = abertas.find((a) => antes !== null && a.el.contains(antes));
    const eu: Aberta = { el, devolver: antes };
    const reserva = dona?.devolver ?? null;
    if (abertas.length === 0) {
      rolagemDaPagina = document.documentElement.style.overflow;
      document.documentElement.style.overflow = 'hidden';
    }
    abertas.push(eu);
    // O foco vai para a gaveta em si, e não para o primeiro botão: quem lê a
    // tela ouve o nome do diálogo, e o primeiro `Tab` cai no primeiro controle.
    el.focus({ preventScroll: true });

    const aoTeclar = (e: KeyboardEvent) => {
      // Com duas abertas, o teclado é só da de cima.
      if (!deCima(el)) return;
      if (e.key === 'Escape') { e.stopPropagation(); fechar(); return; }
      if (e.key !== 'Tab') return;
      const itens = [...el.querySelectorAll<HTMLElement>(FOCAVEIS)].filter((x) => x.offsetParent !== null);
      if (itens.length === 0) { e.preventDefault(); return; }
      const primeiro = itens[0]!;
      const ultimo = itens[itens.length - 1]!;
      const atual = document.activeElement;
      if (e.shiftKey && (atual === primeiro || atual === el)) { e.preventDefault(); ultimo.focus(); }
      else if (!e.shiftKey && atual === ultimo) { e.preventDefault(); primeiro.focus(); }
      else if (!el.contains(atual)) { e.preventDefault(); primeiro.focus(); }
    };
    document.addEventListener('keydown', aoTeclar, true);

    return () => {
      document.removeEventListener('keydown', aoTeclar, true);
      const i = abertas.indexOf(eu);
      if (i >= 0) abertas.splice(i, 1);
      if (abertas.length === 0) document.documentElement.style.overflow = rolagemDaPagina;
      // O foco só volta se ainda era desta gaveta (o nó focado saiu com ela, e
      // o foco caiu no `body`): se outra gaveta já o pegou, é dela.
      const atual = document.activeElement;
      if (atual !== null && atual !== document.body && !el.contains(atual)) return;
      const alvo = [eu.devolver, reserva].find((x) => x !== null && document.contains(x));
      alvo?.focus({ preventScroll: true });
    };
  }, [fechar]);

  // O conteúdo trocou e levou embora o botão focado (o menu virando a
  // confirmação de sair): o foco cairia no `body`, fora do diálogo — e as
  // teclas voltariam a ser do jogo, com Enter soltando bomba atrás dele.
  useEffect(() => {
    const el = caixa.current;
    if (el && deCima(el) && !el.contains(document.activeElement)) el.focus({ preventScroll: true });
  });

  return (
    <div className={`gaveta-fundo ${saindo ? 'gaveta-fundo--saindo' : ''}`} onClick={fechar}>
      <div
        ref={caixa}
        className={`gaveta ${aoFechar ? '' : 'gaveta--presa'} ${className}`}
        role={alerta ? 'alertdialog' : 'dialog'}
        aria-modal="true"
        aria-label={rotulo}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        {typeof children === 'function' ? children(fechar) : children}
      </div>
    </div>
  );
}
