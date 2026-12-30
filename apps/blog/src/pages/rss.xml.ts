import { artigos } from '../lib/blog';

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function GET({ site }: { site: URL }) {
  const itens = artigos.slice(0, 30).map((a) => {
    const url = new URL(`/artigos/${a.slug}/`, site).toString();
    return `<item><title>${esc(a.titulo)}</title><link>${url}</link><guid>${url}</guid><pubDate>${new Date(a.publicadoEm).toUTCString()}</pubDate><description>${esc(a.resumo)}</description></item>`;
  });
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>Eu escrevi</title><link>${site}</link><description>Leitura bíblica, constância e comunidade.</description><language>pt-BR</language>${itens.join('')}</channel></rss>\n`,
    { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } },
  );
}
