import { Hono } from 'hono';
import { z } from 'zod';
import type { RowDataPacket } from 'mysql2';
import { cfg } from '../config.js';
import { getPool } from '../db.js';
import { COLECOES, CATEGORIAS_OBRA, chaveObra, lerReferencia, type CategoriaObra } from '../obras-puro.js';
import { exigeLogin, type Usuario } from '../sessao.js';

export const estante = new Hono<{ Variables: { usuario: Usuario } }>();
estante.use('*', exigeLogin);

const catSchema = z.enum(CATEGORIAS_OBRA);
const colSchema = z.enum(['feito', 'quero']);

/** Sua estante, por aba (livros, filmes, músicas) e coleção. */
estante.get('/:categoria', async (c) => {
  const cat = catSchema.safeParse(c.req.param('categoria'));
  if (!cat.success) return c.json({ erro: 'Categoria inválida.' }, 404);
  const [r] = await getPool().query<RowDataPacket[]>(
    'SELECT id, colecao, titulo, autor, ano FROM shelf_items WHERE user_id = ? AND categoria = ? ORDER BY id DESC LIMIT 500',
    [c.get('usuario').id, cat.data],
  );
  const rotulos = COLECOES[cat.data as CategoriaObra];
  const [f] = await getPool().query<RowDataPacket[]>(
    'SELECT id, titulo, autor, ano FROM shelf_favorites WHERE user_id = ? AND categoria = ? ORDER BY id DESC LIMIT 500',
    [c.get('usuario').id, cat.data],
  );
  return c.json({
    favoritos: f.map((x) => ({ id: Number(x.id), titulo: x.titulo, autor: x.autor, ano: x.ano })),
    colecoes: (['feito', 'quero'] as const).map((k) => ({
      chave: k, nome: rotulos[k],
      itens: r.filter((x) => x.colecao === k).map((x) => ({ id: Number(x.id), titulo: x.titulo, autor: x.autor, ano: x.ano })),
    })),
  });
});

/** Adiciona (ou muda de coleção) uma obra vinda da busca. */
estante.post('/', async (c) => {
  const u = c.get('usuario');
  const corpo = z.object({ ref: z.string().min(10).max(2000), colecao: colSchema }).safeParse(await c.req.json().catch(() => null));
  if (!corpo.success) return c.json({ erro: 'Dados inválidos.' }, 400);
  const o = lerReferencia(corpo.data.ref, cfg.sessionSecret);
  if (!o) return c.json({ erro: 'Escolha a obra pela busca.' }, 400);
  await getPool().query(
    `INSERT INTO shelf_items (user_id, categoria, colecao, fonte, fonte_id, chave, titulo, autor, ano) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE colecao = VALUES(colecao)`,
    [u.id, o.categoria, corpo.data.colecao, o.fonte, o.fonteId, chaveObra(o.titulo, o.autor), o.titulo, o.autor, o.ano],
  );
  return c.json({ ok: true }, 201);
});

/** Guarda na estante uma obra que já está no Descobrir. */
estante.post('/de-obra/:id{[0-9]+}', async (c) => {
  const u = c.get('usuario');
  const corpo = z.object({ colecao: colSchema }).safeParse(await c.req.json().catch(() => null));
  if (!corpo.success) return c.json({ erro: 'Dados inválidos.' }, 400);
  const [w] = await getPool().query<RowDataPacket[]>('SELECT * FROM works WHERE id = ? AND oculta = 0', [Number(c.req.param('id'))]);
  if (!w[0]) return c.json({ erro: 'Obra não encontrada.' }, 404);
  await getPool().query(
    `INSERT INTO shelf_items (user_id, categoria, colecao, fonte, fonte_id, chave, titulo, autor, ano) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE colecao = VALUES(colecao)`,
    [u.id, w[0].categoria, corpo.data.colecao, w[0].fonte, w[0].fonte_id, w[0].chave, w[0].titulo, w[0].autor, w[0].ano],
  );
  return c.json({ ok: true }, 201);
});

estante.put('/item/:id{[0-9]+}', async (c) => {
  const corpo = z.object({ colecao: colSchema }).safeParse(await c.req.json().catch(() => null));
  if (!corpo.success) return c.json({ erro: 'Dados inválidos.' }, 400);
  await getPool().query('UPDATE shelf_items SET colecao = ? WHERE id = ? AND user_id = ?', [corpo.data.colecao, Number(c.req.param('id')), c.get('usuario').id]);
  return c.json({ ok: true });
});

estante.delete('/item/:id{[0-9]+}', async (c) => {
  await getPool().query('DELETE FROM shelf_items WHERE id = ? AND user_id = ?', [Number(c.req.param('id')), c.get('usuario').id]);
  return c.json({ ok: true });
});

/** Favoritar / desfavoritar uma obra do Descobrir (alterna). Favoritos são pessoais. */
estante.post('/favorito/de-obra/:id{[0-9]+}', async (c) => {
  const u = c.get('usuario');
  const [w] = await getPool().query<RowDataPacket[]>('SELECT * FROM works WHERE id = ? AND oculta = 0', [Number(c.req.param('id'))]);
  if (!w[0]) return c.json({ erro: 'Obra não encontrada.' }, 404);
  const [ja] = await getPool().query<RowDataPacket[]>('SELECT id FROM shelf_favorites WHERE user_id = ? AND categoria = ? AND chave = ?', [u.id, w[0].categoria, w[0].chave]);
  if (ja[0]) {
    await getPool().query('DELETE FROM shelf_favorites WHERE id = ?', [ja[0].id]);
    return c.json({ favorito: false });
  }
  await getPool().query(
    'INSERT IGNORE INTO shelf_favorites (user_id, categoria, fonte, fonte_id, chave, titulo, autor, ano) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [u.id, w[0].categoria, w[0].fonte, w[0].fonte_id, w[0].chave, w[0].titulo, w[0].autor, w[0].ano],
  );
  return c.json({ favorito: true });
});

/** Favoritar uma obra direto da busca (aba Na sua estante). */
estante.post('/favorito', async (c) => {
  const u = c.get('usuario');
  const corpo = z.object({ ref: z.string().min(10).max(2000) }).safeParse(await c.req.json().catch(() => null));
  if (!corpo.success) return c.json({ erro: 'Dados inválidos.' }, 400);
  const o = lerReferencia(corpo.data.ref, cfg.sessionSecret);
  if (!o) return c.json({ erro: 'Escolha a obra pela busca.' }, 400);
  await getPool().query(
    'INSERT IGNORE INTO shelf_favorites (user_id, categoria, fonte, fonte_id, chave, titulo, autor, ano) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [u.id, o.categoria, o.fonte, o.fonteId, chaveObra(o.titulo, o.autor), o.titulo, o.autor, o.ano],
  );
  return c.json({ ok: true }, 201);
});

estante.delete('/favorito/:id{[0-9]+}', async (c) => {
  await getPool().query('DELETE FROM shelf_favorites WHERE id = ? AND user_id = ?', [Number(c.req.param('id')), c.get('usuario').id]);
  return c.json({ ok: true });
});
