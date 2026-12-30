import { classificar } from './periodos.js';

export interface Membro {
  id: number;
  nome: string;
  username: string;
}

export interface Desempenho {
  valor: number;
  concluiuEm?: string | null;
}

/** Soma dias a uma data AAAA-MM-DD. */
export function somarDias(iso: string, dias: number): string {
  const [a, m, d] = iso.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(a, m - 1, d + dias)).toISOString().slice(0, 10);
}

/** Dias de um período, contando início e fim. */
export function diasEntre(inicio: string, fim: string): number {
  const t = (s: string) => Date.parse(`${s}T00:00:00Z`);
  return Math.round((t(fim) - t(inicio)) / 86_400_000) + 1;
}

export interface LeituraLivro {
  user: number;
  capitulo: number;
  primeira: string; // primeira data do capítulo dentro do período válido da pessoa
}

/** Clube de livros: capítulos distintos do livro lidos por pessoa; conclui quando todos foram lidos. */
export function desempenhoLivros(linhas: LeituraLivro[], totalCapitulos: number): Map<number, Desempenho> {
  const por = new Map<number, Map<number, string>>();
  for (const l of linhas) {
    if (l.capitulo < 1 || l.capitulo > totalCapitulos) continue;
    let m = por.get(l.user);
    if (!m) por.set(l.user, (m = new Map()));
    const atual = m.get(l.capitulo);
    if (!atual || l.primeira < atual) m.set(l.capitulo, l.primeira);
  }
  const saida = new Map<number, Desempenho>();
  for (const [user, caps] of por) {
    let concluiuEm: string | null = null;
    if (caps.size === totalCapitulos) concluiuEm = [...caps.values()].sort().at(-1) ?? null;
    saida.set(user, { valor: caps.size, concluiuEm });
  }
  return saida;
}

/** Ranking de clube: valor desc; empates na mesma posição, sem desempate (nome só ordena a exibição). */
export function rankingClube(membros: Membro[], desempenho: Map<number, Desempenho>) {
  const linhas = membros
    .map((m) => ({ ...m, valor: desempenho.get(m.id)?.valor ?? 0, concluiuEm: desempenho.get(m.id)?.concluiuEm ?? null }))
    .sort((a, b) => b.valor - a.valor || a.nome.localeCompare(b.nome, 'pt-BR'));
  return classificar(linhas);
}

export interface MembroPapel extends Membro {
  papel: 'admin' | 'coadmin' | 'membro';
  entrou: string; // data/hora de entrada, para "mais antigo"
}

/** Quem assume quando o administrador sai: co-admin (ordem alfabética), senão o membro mais antigo, senão ninguém. */
export function sucessor(membros: MembroPapel[]): MembroPapel | null {
  const outros = membros.filter((m) => m.papel !== 'admin');
  const co = outros.filter((m) => m.papel === 'coadmin').sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  if (co[0]) return co[0];
  const antigos = outros.sort((a, b) => a.entrou.localeCompare(b.entrou) || a.id - b.id);
  return antigos[0] ?? null;
}
