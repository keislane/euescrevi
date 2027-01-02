import dados from '../data/blog.json';

export interface Categoria {
  slug: string;
  nome: string;
  descricao: string;
}

export interface Artigo {
  slug: string;
  titulo: string;
  resumo: string;
  html: string;
  categoria: string | null;
  publicadoEm: string;
  atualizadoEm: string;
  minutos: number;
  autor?: string;
  cor?: string | null;
  referencias?: string[];
}

export const categorias = dados.categorias as Categoria[];
export const artigos = (dados.artigos as Artigo[]).slice().sort((a, b) => b.publicadoEm.localeCompare(a.publicadoEm));

export const categoriaDe = (slug: string | null): Categoria | undefined => categorias.find((c) => c.slug === slug);

export function dataBr(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso));
}
