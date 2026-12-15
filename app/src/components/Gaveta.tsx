import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

const FOCAVEIS = 'button:not(:disabled), input:not(:disabled), [href], [tabindex]:not([tabindex="-1"])';
/** Igual à duração de `gaveta-desce` em `componentes.css` (`--d-2`). */
const SAIDA_MS = 200;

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
  const aoFecharRef = useRef(aoFechar);
  aoFecharRef.current = aoFechar;

  const fechar = useCallback(() => {
    if (!aoFecharRef.current) return;
    const semMovimento = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (semMovimento) { aoFecharRef.current(); return; }
    setSaindo(true);
    setTimeout(() => aoFecharRef.current?.(), SAIDA_MS);
  }, []);

  useEffect(() => {
    const el = caixa.current;
    const antes = document.activeElement as HTMLElement | null;
    // O foco vai para a gaveta em si, e não para o primeiro botão: quem lê a
    // tela ouve o nome do diálogo, e o primeiro `Tab` cai no primeiro controle.
    el?.focus({ preventScroll: true });

    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); fechar(); return; }
      if (e.key !== 'Tab' || !el) return;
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

    const raiz = document.documentElement;
    const rolagem = raiz.style.overflow;
    raiz.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', aoTeclar, true);
      raiz.style.overflow = rolagem;
      if (antes && document.contains(antes)) antes.focus({ preventScroll: true });
    };
  }, [fechar]);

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
