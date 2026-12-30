import { artigos } from '../lib/blog';

export function GET() {
  const indice = artigos.map((a) => ({
    slug: a.slug,
    titulo: a.titulo,
    resumo: a.resumo,
    texto: a.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 4000),
  }));
  return new Response(JSON.stringify(indice), { headers: { 'Content-Type': 'application/json' } });
}
