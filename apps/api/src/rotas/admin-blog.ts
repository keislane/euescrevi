import { Hono } from 'hono';
import { z } from 'zod';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { processarPublicacoes, publicacaoConfigurada, solicitarPublicacao, tentarDeNovo } from '../blog-publicar.js';
import { minutosDeLeitura, renderizarMarkdown, resumoAutomatico, slugificar } from '../blog-puro.js';
import { getPool } from '../db.js';
import { exigeAdmin, exigeLogin, type Usuario } from '../sessao.js';

export const adminBlog = new Hono<{ Variables: { usuario: Usuario } }>();
adminBlog.use('*', exigeLogin, exigeAdmin);

async function slugLivre(tabela: 'blog_articles' | 'blog_categories', base: string, ignorarId?: number): Promise<string> {
  const raiz = slugificar(base) || 'sem-titulo';
  for (let i = 1; i < 200; i++) {
    const slug = i === 1 ? raiz : `${raiz}-${i}`;
    const [r] = await getPool().query<RowDataPacket[]>(`SELECT id FROM ${tabela} WHERE slug = ?`, [slug]);
    if (r.length === 0 || (ignorarId !== undefined && Number(r[0]?.id) === ignorarId)) return slug;
  }
  return `${raiz}-${Date.now()}`;
}

// ---------- Categorias ----------
const categoriaSchema = z.object({ nome: z.string().trim().min(2, 'Dê um nome à categoria.').max(60), descricao: z.string().trim().max(300).default('') });

adminBlog.get('/categorias', async (c) => {
  const [r] = await getPool().query<RowDataPacket[]>(
    `SELECT c.id, c.slug, c.nome, c.descricao, (SELECT COUNT(*) FROM blog_articles a WHERE a.categoria_id = c.id) AS artigos FROM blog_categories c ORDER BY c.nome`,
  );
  return c.json({ categorias: r.map((x) => ({ id: Number(x.id), slug: x.slug, nome: x.nome, descricao: x.descricao, artigos: Number(x.artigos) })) });
});

adminBlog.post('/categorias', async (c) => {
  const r = categoriaSchema.safeParse(await c.req.json().catch(() => null));
  if (!r.success) return c.json({ erro: r.error.issues[0]?.message ?? 'Dados inválidos.' }, 400);
  const slug = await slugLivre('blog_categories', r.data.nome);
  const [ins] = await getPool().query<ResultSetHeader>('INSERT INTO blog_categories (slug, nome, descricao) VALUES (?, ?, ?)', [slug, r.data.nome, r.data.descricao]);
  return c.json({ id: ins.insertId, slug }, 201);
});

adminBlog.put('/categorias/:id{[0-9]+}', async (c) => {
  const id = Number(c.req.param('id'));
  const r = categoriaSchema.safeParse(await c.req.json().catch(() => null));
  if (!r.success) return c.json({ erro: r.error.issues[0]?.message ?? 'Dados inválidos.' }, 400);
  const [u] = await getPool().query<ResultSetHeader>('UPDATE blog_categories SET nome = ?, descricao = ? WHERE id = ?', [r.data.nome, r.data.descricao, id]);
  if (u.affectedRows === 0) return c.json({ erro: 'Categoria não encontrada.' }, 404);
  await solicitarPublicacao();
  return c.json({ ok: true });
});

adminBlog.delete('/categorias/:id{[0-9]+}', async (c) => {
  const id = Number(c.req.param('id'));
  await getPool().query('DELETE FROM blog_categories WHERE id = ?', [id]);
  await solicitarPublicacao();
  return c.json({ ok: true });
});

// ---------- Artigos ----------
const artigoSchema = z.object({
  titulo: z.string().trim().min(3, 'Escreva um título.').max(160, 'O título pode ter até 160 caracteres.'),
  resumo: z.string().trim().max(300, 'O resumo pode ter até 300 caracteres.').default(''),
  corpo: z.string().min(1, 'Escreva o texto do artigo.').max(200_000, 'O texto está longo demais.'),
  categoriaId: z.number().int().positive().nullable().optional(),
});

function paraArtigo(a: RowDataPacket) {
  return {
    id: Number(a.id),
    slug: a.slug as string,
    titulo: a.titulo as string,
    resumo: a.resumo as string,
    corpo: a.corpo_md as string | undefined,
    categoriaId: a.categoria_id === null ? null : Number(a.categoria_id),
    categoria: (a.categoria as string | null) ?? null,
    status: a.status as 'rascunho' | 'publicado',
    publicadoEm: a.published_at ? new Date(a.published_at).toISOString() : null,
    atualizadoEm: new Date(a.updated_at).toISOString(),
  };
}

adminBlog.get('/artigos', async (c) => {
  const [r] = await getPool().query<RowDataPacket[]>(
    `SELECT a.id, a.slug, a.titulo, a.resumo, a.categoria_id, c.nome AS categoria, a.status, a.published_at, a.updated_at
       FROM blog_articles a LEFT JOIN blog_categories c ON c.id = a.categoria_id ORDER BY a.updated_at DESC LIMIT 500`,
  );
  return c.json({ artigos: r.map(paraArtigo) });
});

adminBlog.get('/artigos/:id{[0-9]+}', async (c) => {
  const [r] = await getPool().query<RowDataPacket[]>(
    `SELECT a.*, c.nome AS categoria FROM blog_articles a LEFT JOIN blog_categories c ON c.id = a.categoria_id WHERE a.id = ?`,
    [Number(c.req.param('id'))],
  );
  if (!r[0]) return c.json({ erro: 'Artigo não encontrado.' }, 404);
  return c.json({ artigo: paraArtigo(r[0]) });
});

adminBlog.post('/artigos', async (c) => {
  const u = c.get('usuario');
  const r = artigoSchema.safeParse(await c.req.json().catch(() => null));
  if (!r.success) return c.json({ erro: r.error.issues[0]?.message ?? 'Dados inválidos.' }, 400);
  const d = r.data;
  const slug = await slugLivre('blog_articles', d.titulo);
  const [ins] = await getPool().query<ResultSetHeader>(
    "INSERT INTO blog_articles (slug, titulo, resumo, corpo_md, categoria_id, status, author_id) VALUES (?, ?, ?, ?, ?, 'rascunho', ?)",
    [slug, d.titulo, d.resumo || resumoAutomatico(d.corpo), d.corpo, d.categoriaId ?? null, u.id],
  );
  return c.json({ id: ins.insertId, slug }, 201);
});

adminBlog.put('/artigos/:id{[0-9]+}', async (c) => {
  const id = Number(c.req.param('id'));
  const r = artigoSchema.safeParse(await c.req.json().catch(() => null));
  if (!r.success) return c.json({ erro: r.error.issues[0]?.message ?? 'Dados inválidos.' }, 400);
  const d = r.data;
  const [antes] = await getPool().query<RowDataPacket[]>('SELECT status FROM blog_articles WHERE id = ?', [id]);
  if (!antes[0]) return c.json({ erro: 'Artigo não encontrado.' }, 404);
  await getPool().query('UPDATE blog_articles SET titulo = ?, resumo = ?, corpo_md = ?, categoria_id = ? WHERE id = ?', [
    d.titulo,
    d.resumo || resumoAutomatico(d.corpo),
    d.corpo,
    d.categoriaId ?? null,
    id,
  ]);
  // A URL (slug) nunca muda depois de criada: links e Google continuam valendo.
  if (antes[0].status === 'publicado') await solicitarPublicacao();
  return c.json({ ok: true });
});

adminBlog.post('/artigos/:id{[0-9]+}/publicar', async (c) => {
  const id = Number(c.req.param('id'));
  const [u] = await getPool().query<ResultSetHeader>(
    "UPDATE blog_articles SET status = 'publicado', published_at = COALESCE(published_at, ?) WHERE id = ?",
    [new Date(), id],
  );
  if (u.affectedRows === 0) return c.json({ erro: 'Artigo não encontrado.' }, 404);
  await solicitarPublicacao();
  return c.json({ ok: true });
});

adminBlog.post('/artigos/:id{[0-9]+}/despublicar', async (c) => {
  const id = Number(c.req.param('id'));
  const [u] = await getPool().query<ResultSetHeader>("UPDATE blog_articles SET status = 'rascunho' WHERE id = ?", [id]);
  if (u.affectedRows === 0) return c.json({ erro: 'Artigo não encontrado.' }, 404);
  await solicitarPublicacao();
  return c.json({ ok: true });
});

adminBlog.delete('/artigos/:id{[0-9]+}', async (c) => {
  const id = Number(c.req.param('id'));
  const [antes] = await getPool().query<RowDataPacket[]>('SELECT status FROM blog_articles WHERE id = ?', [id]);
  await getPool().query('DELETE FROM blog_articles WHERE id = ?', [id]);
  if (antes[0]?.status === 'publicado') await solicitarPublicacao();
  return c.json({ ok: true });
});

/** Prévia: o mesmo HTML que vai para o site, sem publicar nada. */
adminBlog.post('/previa', async (c) => {
  const r = z.object({ corpo: z.string().max(200_000) }).safeParse(await c.req.json().catch(() => null));
  if (!r.success) return c.json({ erro: 'Texto inválido.' }, 400);
  return c.json({ html: renderizarMarkdown(r.data.corpo), minutos: minutosDeLeitura(r.data.corpo) });
});

// ---------- Estado da publicação ----------
adminBlog.get('/status', async (c) => {
  const [ult] = await getPool().query<RowDataPacket[]>('SELECT id, status, created_at, concluido_em, mudou, erro FROM blog_publishes ORDER BY id DESC LIMIT 1');
  const u = ult[0];
  const rotulo =
    !u ? 'Nada publicado ainda' : u.status === 'enviado' ? 'Publicado' : u.status === 'erro' ? 'Erro ao atualizar' : 'Atualizando o site…';
  return c.json({
    configurado: publicacaoConfigurada(),
    rotulo,
    status: u?.status ?? null,
    erro: u?.erro ?? null,
    concluidoEm: u?.concluido_em ? new Date(u.concluido_em).toISOString() : null,
  });
});

adminBlog.post('/tentar-de-novo', async (c) => {
  await tentarDeNovo();
  return c.json({ ok: true });
});

/** Envia agora, sem esperar o agrupamento (botão "Atualizar o site agora"). */
adminBlog.post('/enviar-agora', async (c) => {
  await solicitarPublicacao();
  await processarPublicacoes(true);
  return c.json({ ok: true });
});
