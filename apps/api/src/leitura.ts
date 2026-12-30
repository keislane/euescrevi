// Cálculos puros sobre o registro de leitura (sem banco), para poderem ser testados.

export interface LivroDaLista {
  id: number;
  capitulos: number;
  peso: number;
}

/** Primeira data de leitura de um capítulo dentro de um ano (temporada). */
export interface CapituloNaTemporada {
  livro: number;
  capitulo: number;
  ano: number;
  primeira: string; // AAAA-MM-DD
}

export interface LivroConcluido {
  livro: number;
  em: string; // data de leitura do último capítulo que completou o livro
}

/**
 * Livros concluídos em uma temporada (ano civil): todos os capítulos da lista lidos ao menos
 * uma vez no ano. A data de conclusão é a do último capítulo que completou o livro.
 */
export function livrosConcluidos(lidos: CapituloNaTemporada[], lista: LivroDaLista[], ano: number): LivroConcluido[] {
  const porLivro = new Map<number, Map<number, string>>();
  for (const l of lidos) {
    if (l.ano !== ano) continue;
    let caps = porLivro.get(l.livro);
    if (!caps) porLivro.set(l.livro, (caps = new Map()));
    const atual = caps.get(l.capitulo);
    if (!atual || l.primeira < atual) caps.set(l.capitulo, l.primeira);
  }
  const saida: LivroConcluido[] = [];
  for (const livro of lista) {
    const caps = porLivro.get(livro.id);
    if (!caps) continue;
    let completo = true;
    let ultima = '';
    for (let n = 1; n <= livro.capitulos; n++) {
      const d = caps.get(n);
      if (!d) {
        completo = false;
        break;
      }
      if (d > ultima) ultima = d;
    }
    if (completo) saida.push({ livro: livro.id, em: ultima });
  }
  return saida;
}

/** Quantos capítulos distintos da lista foram lidos em cada livro. */
export function progressoPorLivro(lidos: Array<{ livro: number; capitulo: number }>, lista: LivroDaLista[]) {
  const vistos = new Map<number, Set<number>>();
  for (const l of lidos) {
    let s = vistos.get(l.livro);
    if (!s) vistos.set(l.livro, (s = new Set()));
    s.add(l.capitulo);
  }
  return lista.map((livro) => {
    let lidosNoLivro = 0;
    for (const c of vistos.get(livro.id) ?? []) if (c >= 1 && c <= livro.capitulos) lidosNoLivro++;
    return { livro: livro.id, lidos: lidosNoLivro, total: livro.capitulos };
  });
}

/** Percentual da Bíblia lido, ponderado pelo peso de cada livro (1 casa decimal). */
export function percentualBiblia(
  progresso: Array<{ livro: number; lidos: number; total: number }>,
  lista: LivroDaLista[],
): number {
  const peso = new Map(lista.map((l) => [l.id, l.peso]));
  let feito = 0;
  let total = 0;
  for (const p of progresso) {
    const w = peso.get(p.livro) ?? 1;
    feito += p.lidos * w;
    total += p.total * w;
  }
  return total === 0 ? 0 : Math.round((feito / total) * 1000) / 10;
}
