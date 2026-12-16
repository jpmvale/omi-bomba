/**
 * O que a tela da partida pergunta ao aparelho: que formato de tela é este,
 * tem toque, quer menos movimento, dá para manter a tela acesa, dá para tela
 * cheia. Cada resposta degrada calada onde o navegador não oferece.
 */

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

/**
 * Os três formatos da partida. As MESMAS consultas estão em `estilos/jogo.css`
 * (o CSS faz o layout; daqui sai só o que o React precisa saber para montar a
 * peça certa: tamanho do retrato, conversa em painel ou em gaveta).
 *
 * - `deitado`: celular de lado. Arena no meio com a altura toda, um polegar de cada lado.
 * - `largo`: tablet deitado e desktop. Arena grande e painel lateral.
 * - `pe`: o resto — celular em pé, e tablet em pé (a arena de borda a borda vale mais que um painel).
 */
export type Formato = 'pe' | 'deitado' | 'largo';
export const CONSULTA_DEITADO = '(orientation: landscape) and (max-height: 540px)';
export const CONSULTA_LARGO = '(min-width: 900px) and (min-height: 541px)';

function useConsulta(consulta: string): boolean {
  return useSyncExternalStore(
    (avisar) => {
      const m = matchMedia(consulta);
      m.addEventListener('change', avisar);
      return () => m.removeEventListener('change', avisar);
    },
    () => matchMedia(consulta).matches,
    () => false,
  );
}

export function useFormato(): Formato {
  const deitado = useConsulta(CONSULTA_DEITADO);
  const largo = useConsulta(CONSULTA_LARGO);
  return deitado ? 'deitado' : largo ? 'largo' : 'pe';
}

/** Quem pediu menos movimento: corte seco na interface e arena sem tremor. */
export const useCalmo = (): boolean => useConsulta('(prefers-reduced-motion: reduce)');

/**
 * Mostrar os controles de toque?
 *
 * Sim de saída onde o dedo é o ponteiro principal (celular, tablet) — ou onde
 * há dedo e nada que paire (celular com caneta, que se declara ponteiro fino).
 * Em notebook com tela de toque o principal é o mouse: lá os controles só
 * aparecem depois do primeiro toque de verdade na tela — quem joga no teclado
 * não perde um pedaço da arena para um direcional que nunca vai usar.
 */
export function useToque(): boolean {
  const dedoPrincipal = useConsulta('(pointer: coarse), (any-pointer: coarse) and (hover: none)');
  const [tocou, setTocou] = useState(false);
  useEffect(() => {
    if (dedoPrincipal || tocou) return;
    const aoApontar = (e: PointerEvent) => { if (e.pointerType === 'touch') setTocou(true); };
    window.addEventListener('pointerdown', aoApontar, { passive: true });
    return () => window.removeEventListener('pointerdown', aoApontar);
  }, [dedoPrincipal, tocou]);
  return dedoPrincipal || tocou;
}

interface SentinelaDeTela { release(): Promise<void> }
type NavegadorComTela = Navigator & { wakeLock?: { request(tipo: 'screen'): Promise<SentinelaDeTela> } };

/**
 * Tela acesa enquanto a partida corre: no toque não há tecla sendo apertada
 * que avise o aparelho de que tem gente ali, e ele escurece no meio da rodada.
 * O navegador solta a trava sozinho quando a aba some; ao voltar, pede de novo.
 */
export function useTelaAcesa(ligada: boolean): void {
  useEffect(() => {
    const trava = (navigator as NavegadorComTela).wakeLock;
    if (!ligada || !trava) return;
    let sentinela: SentinelaDeTela | null = null;
    let desligado = false;
    const pedir = () => {
      if (document.visibilityState !== 'visible') return;
      trava.request('screen').then(
        (s) => { if (desligado) void s.release().catch(() => {}); else sentinela = s; },
        () => { /* bateria fraca, política do navegador: segue sem a trava */ },
      );
    };
    pedir();
    document.addEventListener('visibilitychange', pedir);
    return () => {
      desligado = true;
      document.removeEventListener('visibilitychange', pedir);
      void sentinela?.release().catch(() => {});
    };
  }, [ligada]);
}

/** Tela cheia, onde existe (no iPhone não existe: o botão nem aparece). */
export function useTelaCheia(): { pode: boolean; cheia: boolean; alternar: () => void } {
  const pode = typeof document !== 'undefined' && document.fullscreenEnabled === true
    && typeof document.documentElement.requestFullscreen === 'function';
  const cheia = useSyncExternalStore(
    (avisar) => {
      document.addEventListener('fullscreenchange', avisar);
      return () => document.removeEventListener('fullscreenchange', avisar);
    },
    () => document.fullscreenElement !== null,
    () => false,
  );
  const alternar = useCallback(() => {
    const feito = document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    // Recusado (sem gesto, política): fica como está.
    feito.catch(() => {});
  }, []);
  return { pode, cheia, alternar };
}

const CHAVE_DO_LADO = 'omibomba.canhoto';

/** Canhoto troca os lados: bomba na esquerda, direcional na direita. Lembrado no aparelho. */
export function useCanhoto(): [boolean, (canhoto: boolean) => void] {
  const [canhoto, setCanhoto] = useState(() => {
    try { return localStorage.getItem(CHAVE_DO_LADO) === '1'; } catch { return false; }
  });
  const definir = useCallback((v: boolean) => {
    setCanhoto(v);
    try { localStorage.setItem(CHAVE_DO_LADO, v ? '1' : '0'); } catch { /* modo privado: vale só nesta visita */ }
  }, []);
  return [canhoto, definir];
}
