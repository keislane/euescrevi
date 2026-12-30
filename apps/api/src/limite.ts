// Limite simples em memória (a API roda em um único processo).
const baldes = new Map<string, { n: number; ate: number }>();

/** Devolve true se a ação ainda é permitida e já a conta. */
export function permitir(chave: string, maximo: number, janelaMs: number): boolean {
  const agora = Date.now();
  if (baldes.size > 5000) {
    for (const [k, v] of baldes) if (v.ate < agora) baldes.delete(k);
  }
  const b = baldes.get(chave);
  if (!b || b.ate < agora) {
    baldes.set(chave, { n: 1, ate: agora + janelaMs });
    return true;
  }
  if (b.n >= maximo) return false;
  b.n += 1;
  return true;
}
