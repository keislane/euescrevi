import { createHmac, timingSafeEqual } from 'node:crypto';

export const CATEGORIAS_OBRA = ['livros', 'musicas', 'filmes'] as const;
export type CategoriaObra = (typeof CATEGORIAS_OBRA)[number];

export const FONTE_DA_CATEGORIA: Record<CategoriaObra, 'openlibrary' | 'musicbrainz' | 'tmdb'> = {
  livros: 'openlibrary',
  musicas: 'musicbrainz',
  filmes: 'tmdb',
};

/** Coleções fixas da Estante, por categoria. */
export const COLECOES: Record<CategoriaObra, Record<'feito' | 'quero', string>> = {
  livros: { feito: 'Livros que li', quero: 'Quero ler' },
  filmes: { feito: 'Já assisti', quero: 'Quero assistir' },
  musicas: { feito: 'Já ouvi', quero: 'Quero ouvir' },
};

export interface Obra {
  categoria: CategoriaObra;
  fonte: string;
  fonteId: string;
  titulo: string;
  autor: string | null;
  ano: number | null;
}

/** Chave para evitar duplicatas mesmo quando a API devolve códigos diferentes para a mesma obra. */
export function chaveObra(titulo: string, autor: string | null): string {
  const n = (s: string) =>
    s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  return `${n(titulo)}|${n(autor ?? '')}`.slice(0, 250);
}

function limpar(s: unknown, max: number): string | null {
  if (typeof s !== 'string') return null;
  const t = s.replace(/\s+/g, ' ').trim();
  return t ? t.slice(0, max) : null;
}
function anoDe(s: unknown): number | null {
  const m = typeof s === 'string' || typeof s === 'number' ? /^(\d{4})/.exec(String(s)) : null;
  const n = m ? Number(m[1]) : NaN;
  return n >= 1000 && n <= 2100 ? n : null;
}

/** Chave de duplicata: filmes e séries usam título + ano (há refilmagens com o mesmo nome); o resto, título + autor/artista. */
export function chaveDe(o: { categoria: CategoriaObra; titulo: string; autor: string | null; ano: number | null }): string {
  return o.categoria === 'filmes' ? chaveObra(o.titulo, o.ano ? String(o.ano) : null) : chaveObra(o.titulo, o.autor);
}

/** Consulta do MusicBrainz: cada palavra deve aparecer no título da música OU no nome do artista (ex.: "oceanos djavan"). */
export function consultaMusica(q: string): string {
  const palavras = q
    .replace(/[+\-&|!(){}\[\]^"~*?:\\/]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 6);
  return palavras.map((t) => `(recording:${t} OR artist:${t})`).join(' AND ');
}

export function lerOpenLibrary(json: any): Obra[] {
  const docs: any[] = Array.isArray(json?.docs) ? json.docs : [];
  const r: Obra[] = [];
  for (const d of docs) {
    const id = limpar(d?.key, 60);
    if (!id) continue;
    // O título do "work" costuma estar em inglês. Se houver edição em português, usamos o título dela.
    const edicoes: any[] = Array.isArray(d?.editions?.docs) ? d.editions.docs : [];
    const emPt = edicoes.find((e) => Array.isArray(e?.language) && e.language.includes('por') && limpar(e?.title, 250));
    const titulo = limpar(emPt?.title, 250) ?? limpar(d?.title, 250);
    if (!titulo) continue;
    const autor = Array.isArray(d.author_name) ? limpar(d.author_name.slice(0, 3).join(', '), 250) : null;
    r.push({ categoria: 'livros', fonte: 'openlibrary', fonteId: id, titulo, autor, ano: anoDe(d.first_publish_year) });
  }
  return r;
}

/** Título brasileiro a partir de /movie|tv/{id}/translations (ou null se não houver). */
export function tituloBrasileiro(json: any): string | null {
  const lista: any[] = Array.isArray(json?.translations) ? json.translations : [];
  const br = lista.find((t) => t?.iso_3166_1 === 'BR' && t?.iso_639_1 === 'pt');
  return limpar(br?.data?.title ?? br?.data?.name, 250);
}

/** Resultado do TMDB que ainda está com o título original e pode ter tradução brasileira. */
export function precisaTraduzir(d: any): boolean {
  return (d?.media_type === 'movie' || d?.media_type === 'tv') && d.original_language !== 'pt' && (d.title ?? d.name) === (d.original_title ?? d.original_name);
}

export function lerTmdb(json: any): Obra[] {
  const res: any[] = Array.isArray(json?.results) ? json.results : [];
  const r: Obra[] = [];
  for (const d of res) {
    if (d?.media_type !== 'movie' && d?.media_type !== 'tv') continue;
    const titulo = limpar(d.title ?? d.name, 250);
    if (!titulo || typeof d.id !== 'number') continue;
    r.push({
      categoria: 'filmes',
      fonte: 'tmdb',
      fonteId: `${d.media_type}-${d.id}`,
      titulo,
      autor: null,
      ano: anoDe(d.release_date ?? d.first_air_date),
    });
  }
  return r;
}

export function lerDeezer(json: any): Obra[] {
  const lista: any[] = Array.isArray(json?.data) ? json.data : [];
  const r: Obra[] = [];
  for (const d of lista) {
    const titulo = limpar(d?.title_short ?? d?.title, 250);
    const id = d?.id != null ? limpar(String(d.id), 60) : null;
    if (!titulo || !id) continue;
    r.push({ categoria: 'musicas', fonte: 'deezer', fonteId: id, titulo, autor: limpar(d?.artist?.name, 250), ano: null });
  }
  const vistos = new Set<string>();
  return r.filter((o) => {
    const k = chaveObra(o.titulo, o.autor);
    if (vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
}

export function lerMusicBrainz(json: any): Obra[] {
  const rec: any[] = Array.isArray(json?.recordings) ? json.recordings : [];
  const r: Obra[] = [];
  for (const d of rec) {
    const titulo = limpar(d?.title, 250);
    const id = limpar(d?.id, 60);
    if (!titulo || !id) continue;
    const autor = Array.isArray(d['artist-credit']) ? limpar(d['artist-credit'].map((a: any) => (a?.name ?? '') + (a?.joinphrase ?? '')).join(''), 250) : null;
    r.push({ categoria: 'musicas', fonte: 'musicbrainz', fonteId: id, titulo, autor, ano: anoDe(d['first-release-date']) });
  }
  const vistos = new Set<string>();
  return r.filter((o) => {
    const k = chaveObra(o.titulo, o.autor);
    if (vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
}

/** Referência assinada: o cliente só pode recomendar obras que a nossa busca devolveu (sem dados forjados). */
export function assinarObra(o: Obra, segredo: string): string {
  const corpo = Buffer.from(JSON.stringify(o)).toString('base64url');
  const sig = createHmac('sha256', segredo).update(corpo).digest('base64url');
  return `${corpo}.${sig}`;
}
export function lerReferencia(ref: string, segredo: string): Obra | null {
  const [corpo, sig] = ref.split('.');
  if (!corpo || !sig) return null;
  const esperado = createHmac('sha256', segredo).update(corpo).digest();
  let dado: Buffer;
  try {
    dado = Buffer.from(sig, 'base64url');
  } catch {
    return null;
  }
  if (dado.length !== esperado.length || !timingSafeEqual(dado, esperado)) return null;
  try {
    const o = JSON.parse(Buffer.from(corpo, 'base64url').toString()) as Obra;
    return CATEGORIAS_OBRA.includes(o.categoria) && o.titulo && o.fonteId ? o : null;
  } catch {
    return null;
  }
}
