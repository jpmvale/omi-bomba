import type { Abate, Maldicao } from '@omi-bomba/rules';

export type NomeDe = (id: string | null) => string;

/** Uma linha do registro: quem pegou quem. */
export function frase(a: Abate, nomeDe: NomeDe): string {
  if (a.causa === 'FECHAMENTO') return `A arena esmagou ${nomeDe(a.vitima)}`;
  if (a.autor === a.vitima) return `${nomeDe(a.vitima)} caiu na própria bomba`;
  const ajuda = a.ajudantes.length > 0 ? ` (com ${a.ajudantes.map(nomeDe).join(', ')})` : '';
  if (a.voltou) return `${nomeDe(a.autor)} pegou ${nomeDe(a.vitima)} da borda e voltou${ajuda}`;
  return `${nomeDe(a.autor)} pegou ${nomeDe(a.vitima)}${ajuda}`;
}

/** A caveira, pelo nome do que ela faz. */
export const NOME_DA_MALDICAO: Record<Maldicao, string> = {
  INVERTIDO: 'Invertido',
  SEM_BOMBA: 'Sem bomba',
  LENTO: 'Lento',
};

/** "1 vitória", "3 vitórias". */
export const vitorias = (n: number): string => `${n} ${n === 1 ? 'vitória' : 'vitórias'}`;
