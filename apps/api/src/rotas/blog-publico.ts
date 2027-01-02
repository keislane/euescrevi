import { Hono } from 'hono';
import { z } from 'zod';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { getPool } from '../db.js';
import { permitir } from '../limite.js';
import { avisarAdmins } from '../notificacoes.js';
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
