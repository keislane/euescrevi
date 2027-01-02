import { artigos, categorias } from '../lib/blog';

export function GET({ site }: { site: URL }) {
  const u = (p: string, d?: string) => `<url><loc>${new URL(p, site).toString()}</loc>${d ? `<lastmod>${d.slice(0, 10)}</lastmod>` : ''}</url>`;
  const linhas = [
    u('/'),
    u('/artigos/'),
    u('/faq/'),
    u('/sobre/'),
    ...categorias.map((c) => u(`/categorias/${c.slug}/`)),
    ...artigos.map((a) => u(`/artigos/${a.slug}/`, a.atualizadoEm)),
  ];
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${linhas.join('\n')}\n</urlset>\n`, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
}
