import { cfg } from './config.js';
import { consultaMusica, lerDeezer, lerMusicBrainz, lerOpenLibrary, lerTmdb, precisaTraduzir, tituloBrasileiro, type CategoriaObra, type Obra } from './obras-puro.js';

const UA = 'EuEscrevi/1.0 (https://euescrevi.com)';
const cache = new Map<string, { ate: number; dados: Obra[] }>();

// MusicBrainz aceita no máximo 1 chamada por segundo: fila única.
let fila: Promise<unknown> = Promise.resolve();
function naFilaMusic<T>(fn: () => Promise<T>): Promise<T> {
  const p = fila.then(fn, fn);
  fila = p.then(() => new Promise((r) => setTimeout(r, 1100)), () => new Promise((r) => setTimeout(r, 1100)));
  return p;
}

async function buscarJson(url: string, cabecalhos: Record<string, string> = {}): Promise<any> {
  const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json', ...cabecalhos }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`Fonte respondeu ${r.status}`);
  return r.json();
}

export class BuscaIndisponivel extends Error {}

export async function buscarObras(categoria: CategoriaObra, q: string): Promise<Obra[]> {
  const termo = q.trim().slice(0, 100);
  const k = `${categoria}:${termo.toLowerCase()}`;
  const hit = cache.get(k);
  if (hit && hit.ate > Date.now()) return hit.dados;

  let dados: Obra[];
  if (process.env.BUSCA_FAKE) {
    // Só para testes locais: nenhuma chamada externa.
    const base = { categoria, fonte: categoria === 'livros' ? 'openlibrary' : categoria === 'filmes' ? 'tmdb' : 'musicbrainz' };
    dados = [1, 2].map((n) => ({ ...base, fonteId: `fake-${termo}-${n}`, titulo: `${termo} ${n}`, autor: categoria === 'filmes' ? null : 'Autor Teste', ano: 2000 + n }));
  } else if (categoria === 'livros') {
    const u = new URL('https://openlibrary.org/search.json');
    u.searchParams.set('q', termo);
    u.searchParams.set('limit', '10');
    u.searchParams.set('fields', 'key,title,author_name,first_publish_year,editions,editions.title,editions.language');
    u.searchParams.set('lang', 'pt');
    dados = lerOpenLibrary(await buscarJson(u.toString()));
  } else if (categoria === 'filmes') {
    if (!cfg.tmdbToken) throw new BuscaIndisponivel('A busca de filmes e séries ainda não está configurada.');
    const u = new URL('https://api.themoviedb.org/3/search/multi');
    u.searchParams.set('query', termo);
    u.searchParams.set('language', 'pt-BR');
    u.searchParams.set('include_adult', 'false');
    const auth = { Authorization: `Bearer ${cfg.tmdbToken}` };
    const bruto = await buscarJson(u.toString(), auth);
    // Se o TMDB devolveu o título original (comum em filmes conhecidos no Brasil com outro nome), tentamos a tradução brasileira.
    if (Array.isArray(bruto?.results)) {
      bruto.results = bruto.results.slice(0, 10);
      await Promise.all(
        bruto.results.filter(precisaTraduzir).map(async (d: any) => {
          try {
            const t = tituloBrasileiro(await buscarJson(`https://api.themoviedb.org/3/${d.media_type}/${d.id}/translations`, auth));
            if (t) d.media_type === 'tv' ? (d.name = t) : (d.title = t);
          } catch {
            /* mantém o título original */
          }
        }),
      );
    }
    dados = lerTmdb(bruto).slice(0, 10);
  } else {
    // Músicas: Deezer primeiro (catálogo grande, inclui música brasileira e gospel); MusicBrainz como reserva.
    dados = [];
    try {
      const d = new URL('https://api.deezer.com/search/track');
      d.searchParams.set('q', termo);
      d.searchParams.set('limit', '25');
      dados = lerDeezer(await buscarJson(d.toString())).slice(0, 10);
    } catch {
      /* usa o MusicBrainz */
    }
    if (dados.length === 0) {
      const u = new URL('https://musicbrainz.org/ws/2/recording');
      u.searchParams.set('query', consultaMusica(termo) || termo);
      u.searchParams.set('fmt', 'json');
      u.searchParams.set('limit', '30');
      dados = lerMusicBrainz(await naFilaMusic(() => buscarJson(u.toString()))).slice(0, 10);
    }
  }
  if (cache.size > 500) cache.clear();
  cache.set(k, { ate: Date.now() + 10 * 60_000, dados });
  return dados;
}
