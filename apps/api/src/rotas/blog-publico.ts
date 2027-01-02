import { Hono } from 'hono';
import { z } from 'zod';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { getPool } from '../db.js';
import { permitir } from '../limite.js';
import { avisarAdmins } from '../notificacoes.js';
import { listaDeReferencias, renderizarMarkdown } from '../blog-puro.js';
import { cfg } from '../config.js';
import { exigeLogin, type Usuario } from '../sessao.js';

export const blogPublico = new Hono<{ Variables: { usuario: Usuario } }>();

/** Imagem de artigo. O nome é o hash do conteúdo, então nunca muda e pode ficar em cache para sempre. */
blogPublico.get('/img/:id{[a-f0-9]{20}}', async (c) => {
  const [r] = await getPool().query<RowDataPacket[]>('SELECT mime, dados FROM blog_images WHERE id = ?', [c.req.param('id')]);
  if (!r[0]) return c.json({ erro: 'Imagem não encontrada.' }, 404);
  return new Response(new Uint8Array(r[0].dados as Buffer), {
    headers: { 'Content-Type': r[0].mime as string, 'Cache-Control': 'public, max-age=31536000, immutable', 'Cross-Origin-Resource-Policy': 'cross-origin' },
  });
});

/** Lista dos artigos publicados, para o blog dentro do app. */
blogPublico.get('/lista/artigos', async (c) => {
  const [r] = await getPool().query<RowDataPacket[]>(
    "SELECT slug, titulo, resumo, cor, autor FROM blog_articles WHERE status = 'publicado' AND published_at IS NOT NULL ORDER BY published_at DESC, id DESC LIMIT 200");
  c.header('Cache-Control', 'public, max-age=30');
  return c.json({ artigos: r.map((a) => ({ slug: a.slug as string, titulo: a.titulo as string, resumo: a.resumo as string, cor: (a.cor as string | null) ?? null, autor: (a.autor as string) ?? '' })) });
});

/** Busca por palavras no título e no texto dos artigos publicados. */
blogPublico.get('/lista/busca', async (c) => {
  const q = (c.req.query('q') ?? '').trim().slice(0, 60);
  if (q.length < 2) return c.json({ artigos: [] });
  if (!permitir(`blog-busca:${c.req.header('x-forwarded-for') ?? 'local'}`, 60, 60_000)) return c.json({ erro: 'Calma, um instante.' }, 429);
  const like = `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
  const [r] = await getPool().query<RowDataPacket[]>(
    "SELECT slug, titulo, resumo, cor FROM blog_articles WHERE status = 'publicado' AND published_at IS NOT NULL AND (titulo LIKE ? OR resumo LIKE ? OR corpo_md LIKE ?) ORDER BY published_at DESC LIMIT 20", [like, like, like]);
  return c.json({ artigos: r.map((a) => ({ slug: a.slug as string, titulo: a.titulo as string, resumo: a.resumo as string, cor: (a.cor as string | null) ?? null })) });
});

blogPublico.get('/lista/artigos/:slug', async (c) => {
  const [r] = await getPool().query<RowDataPacket[]>(
    "SELECT slug, titulo, resumo, corpo_md, cor, autor, referencias FROM blog_articles WHERE slug = ? AND status = 'publicado' AND published_at IS NOT NULL", [c.req.param('slug')]);
  const a = r[0];
  if (!a) return c.json({ erro: 'Artigo não encontrado.' }, 404);
  c.header('Cache-Control', 'public, max-age=30');
  return c.json({ slug: a.slug as string, titulo: a.titulo as string, resumo: a.resumo as string, html: renderizarMarkdown(a.corpo_md as string, cfg.apiUrl), cor: (a.cor as string | null) ?? null, autor: (a.autor as string) ?? '', referencias: listaDeReferencias((a.referencias as string) ?? '') });
});

/** Sino do blog: quem está logado escolhe receber aviso quando sair texto novo. */
blogPublico.get('/aviso', exigeLogin, async (c) => {
  const [r] = await getPool().query<RowDataPacket[]>('SELECT blog_novo FROM notification_prefs WHERE user_id = ?', [c.get('usuario').id]);
  return c.json({ ativo: Boolean(r[0]?.blog_novo) });
});

blogPublico.put('/aviso', exigeLogin, async (c) => {
  const corpo = z.object({ ativo: z.boolean() }).safeParse(await c.req.json().catch(() => null));
  if (!corpo.success) return c.json({ erro: 'Pedido inválido.' }, 400);
  await getPool().query('INSERT INTO notification_prefs (user_id, blog_novo) VALUES (?, ?) ON DUPLICATE KEY UPDATE blog_novo = VALUES(blog_novo)', [c.get('usuario').id, corpo.data.ativo ? 1 : 0]);
  return c.json({ ativo: corpo.data.ativo });
});

async function artigoPublicado(slug: string) {
  const [r] = await getPool().query<RowDataPacket[]>("SELECT id, titulo FROM blog_articles WHERE slug = ? AND status = 'publicado'", [slug]);
  return r[0] ? { id: Number(r[0].id), titulo: r[0].titulo as string } : null;
}

/** Visitantes veem só quantos comentários existem. */
blogPublico.get('/:slug/contagem', async (c) => {
  const a = await artigoPublicado(c.req.param('slug'));
  if (!a) return c.json({ total: 0 });
  const [n] = await getPool().query<RowDataPacket[]>('SELECT COUNT(*) AS n FROM blog_comments WHERE article_id = ? AND oculto = 0', [a.id]);
  const [l] = await getPool().query<RowDataPacket[]>('SELECT COUNT(*) AS n FROM blog_likes WHERE article_id = ?', [a.id]);
  c.header('Cache-Control', 'public, max-age=30');
  return c.json({ total: Number(n[0]?.n ?? 0), curtidas: Number(l[0]?.n ?? 0) });
});

/** Quem está logado curte ou descurte o artigo. */
blogPublico.get('/:slug/curtida', exigeLogin, async (c) => {
  const a = await artigoPublicado(c.req.param('slug'));
  if (!a) return c.json({ curti: false });
  const [r] = await getPool().query<RowDataPacket[]>('SELECT 1 FROM blog_likes WHERE article_id = ? AND user_id = ?', [a.id, c.get('usuario').id]);
  return c.json({ curti: r.length > 0 });
});

blogPublico.put('/:slug/curtida', exigeLogin, async (c) => {
  const u = c.get('usuario');
  const a = await artigoPublicado(c.req.param('slug'));
  if (!a) return c.json({ erro: 'Artigo não encontrado.' }, 404);
  const [d] = await getPool().query<ResultSetHeader>('DELETE FROM blog_likes WHERE article_id = ? AND user_id = ?', [a.id, u.id]);
  if (d.affectedRows === 0) await getPool().query('INSERT INTO blog_likes (article_id, user_id) VALUES (?, ?)', [a.id, u.id]);
  const [l] = await getPool().query<RowDataPacket[]>('SELECT COUNT(*) AS n FROM blog_likes WHERE article_id = ?', [a.id]);
  return c.json({ curti: d.affectedRows === 0, curtidas: Number(l[0]?.n ?? 0) });
});

/** Quem está logado lê os comentários. */
blogPublico.get('/:slug/comentarios', exigeLogin, async (c) => {
  const u = c.get('usuario');
  const a = await artigoPublicado(c.req.param('slug'));
  if (!a) return c.json({ erro: 'Artigo não encontrado.' }, 404);
  const [r] = await getPool().query<RowDataPacket[]>(
    `SELECT k.id, k.texto, k.created_at, k.user_id, x.display_name AS nome
       FROM blog_comments k JOIN users x ON x.id = k.user_id WHERE k.article_id = ? AND k.oculto = 0 ORDER BY k.id LIMIT 500`, [a.id]);
  return c.json({ total: r.length, comentarios: r.map((k) => ({ id: Number(k.id), nome: k.nome, texto: k.texto, em: new Date(k.created_at).toISOString(), meu: Number(k.user_id) === u.id })) });
});

blogPublico.post('/:slug/comentarios', exigeLogin, async (c) => {
  const u = c.get('usuario');
  const corpo = z.object({ texto: z.string().trim().min(1, 'Escreva algo.').max(1000, 'Máximo de 1000 caracteres.') }).safeParse(await c.req.json().catch(() => null));
  if (!corpo.success) return c.json({ erro: corpo.error.issues[0]?.message ?? 'Comentário inválido.' }, 400);
  const a = await artigoPublicado(c.req.param('slug'));
  if (!a) return c.json({ erro: 'Artigo não encontrado.' }, 404);
  if (!permitir(`blog-comentar:${u.id}`, 10, 600_000)) return c.json({ erro: 'Calma, um instante.' }, 429);
  const [ins] = await getPool().query<ResultSetHeader>('INSERT INTO blog_comments (article_id, user_id, texto) VALUES (?, ?, ?)', [a.id, u.id, corpo.data.texto]);
  if (u.papel !== 'admin') await avisarAdmins('comentario_blog', 'Novo comentário no blog', `${u.nome} comentou em "${a.titulo}".`, '/admin/blog');
  return c.json({ id: ins.insertId }, 201);
});

blogPublico.delete('/comentarios/:id{[0-9]+}', exigeLogin, async (c) => {
  const [d] = await getPool().query<ResultSetHeader>('DELETE FROM blog_comments WHERE id = ? AND user_id = ?', [Number(c.req.param('id')), c.get('usuario').id]);
  return d.affectedRows ? c.json({ ok: true }) : c.json({ erro: 'Comentário não encontrado.' }, 404);
});
