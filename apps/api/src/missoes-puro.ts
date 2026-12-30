export const CATEGORIAS = ['palavra', 'gentileza', 'gratidao', 'contemplacao', 'servico', 'bem-estar'] as const;
export type CategoriaMissao = (typeof CATEGORIAS)[number];

export const ROTULO_CATEGORIA: Record<CategoriaMissao, string> = {
  palavra: 'Palavra',
  gentileza: 'Gentileza',
  gratidao: 'Gratidão',
  contemplacao: 'Contemplação',
  servico: 'Serviço',
  'bem-estar': 'Bem-estar',
};

/** Marcos: 1ª missão concluída da categoria dá a 1ª badge; a 4ª (quatro no total) dá a 2ª. */
export const MARCOS: Record<number, 1 | 2> = { 1: 1, 4: 2 };

/** Badge conquistada ao chegar a este total de missões concluídas na categoria (ou null). */
export function marcoConquistado(totalConcluidas: number): 1 | 2 | null {
  return MARCOS[totalConcluidas] ?? null;
}

/** Sorteio uniforme entre as propostas, sem peso por categoria; evita repetir a atual quando há outra. */
export function sortear<T extends { id: number }>(propostas: T[], excluirId: number | null, aleatorio: () => number = Math.random): T | null {
  if (propostas.length === 0) return null;
  const candidatas = propostas.length > 1 && excluirId !== null ? propostas.filter((p) => p.id !== excluirId) : propostas;
  return candidatas[Math.floor(aleatorio() * candidatas.length)] ?? null;
}

/** Referência legível: capítulo inteiro (a plataforma não fornece o texto). */
export function referencia(livro: string, capitulo: number): string {
  return `${livro} ${capitulo}`;
}
