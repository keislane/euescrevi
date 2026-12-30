import { Hono } from 'hono';
import { z } from 'zod';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { cfg } from '../config.js';
import { getPool } from '../db.js';
import { notificar } from '../notificacoes.js';
import { chaveObra, lerReferencia } from '../obras-puro.js';
import { exigeAdmin, exigeLogin, type Usuario } from '../sessao.js';

export const adminDescobrir = new Hono<{ Variables: { usuario: Usuario } }>();
adminDescobrir.use('*', exigeLogin, exigeAdmin);

/** Obras e comentários, para moderação posterior (ocultar ou remover). */
adminDescobrir.get('/obras', async (c) => {
  const [r] = await getPool().query<RowDataPacket[]>(
    `SELECT w.id, w.categoria, w.titulo, w.autor, w.oculta, (SELECT display_name FROM users x WHERE x.id = w.created_by) AS quem,
            (SELECT COUNT(*) FROM work_comments k WHERE k.work_id = w.id) AS comentarios
       FROM works w ORDER BY w.id DESC LIMIT 200`);
  return c.json({ obras: r.map((x) => ({ id: Number(x.id), categoria: x.categoria, titulo: x.titulo, autor: x.autor, oculta: Boolean(x.oculta), quem: x.quem, comentarios: Number(x.comentarios) })) });
});

adminDescobrir.put('/obras/:id{[0-9]+}/oculta', async (c) => {
  const corpo = z.object({ oculta: z.boolean() }).safeParse(await c.req.json().catch(() => null));
  if (!corpo.success) return c.json({ erro: 'Dados inválidos.' }, 400);
  await getPool().query('UPDATE works SET oculta = ? WHERE id = ?', [corpo.data.oculta ? 1 : 0, Number(c.req.param('id'))]);
  return c.json({ ok: true });
});

adminDescobrir.delete('/obras/:id{[0-9]+}', async (c) => {
  await getPool().query('DELETE FROM works WHERE id = ?', [Number(c.req.param('id'))]);
  return c.json({ ok: true });
});

adminDescobrir.get('/obras/:id{[0-9]+}/comentarios', async (c) => {
  const [r] = await getPool().query<RowDataPacket[]>(
    'SELECT k.id, k.texto, k.oculto, x.display_name AS nome FROM work_comments k JOIN users x ON x.id = k.user_id WHERE k.work_id = ? ORDER BY k.id', [Number(c.req.param('id'))]);
  return c.json({ comentarios: r.map((k) => ({ id: Number(k.id), texto: k.texto, oculto: Boolean(k.oculto), nome: k.nome })) });
});

adminDescobrir.put('/comentarios/:id{[0-9]+}/oculto', async (c) => {
  const corpo = z.object({ oculto: z.boolean() }).safeParse(await c.req.json().catch(() => null));
  if (!corpo.success) return c.json({ erro: 'Dados inválidos.' }, 400);
  await getPool().query('UPDATE work_comments SET oculto = ? WHERE id = ?', [corpo.data.oculto ? 1 : 0, Number(c.req.param('id'))]);
  return c.json({ ok: true });
});

adminDescobrir.delete('/comentarios/:id{[0-9]+}', async (c) => {
  await getPool().query('DELETE FROM work_comments WHERE id = ?', [Number(c.req.param('id'))]);
  return c.json({ ok: true });
});

/** Pedidos de obras que a pessoa não achou na busca. */
adminDescobrir.get('/pedidos', async (c) => {
  const [r] = await getPool().query<RowDataPacket[]>(
    `SELECT p.id, p.categoria, p.texto, p.status, x.display_name AS nome, x.username FROM work_requests p JOIN users x ON x.id = p.user_id
      WHERE p.status = 'pendente' ORDER BY p.id LIMIT 100`);
  return c.json({ pedidos: r.map((p) => ({ id: Number(p.id), categoria: p.categoria, texto: p.texto, nome: p.nome, username: p.username })) });
});

/** Inclui a obra (escolhida pela busca) em nome de quem pediu e avisa a pessoa. */
adminDescobrir.post('/pedidos/:id{[0-9]+}/incluir', async (c) => {
  const corpo = z.object({ ref: z.string().min(10).max(2000) }).safeParse(await c.req.json().catch(() => null));
  if (!corpo.success) return c.json({ erro: 'Escolha a obra pela busca.' }, 400);
  const o = lerReferencia(corpo.data.ref, cfg.sessionSecret);
  if (!o) return c.json({ erro: 'Obra inválida.' }, 400);
  const pool = getPool();
  const [p] = await pool.query<RowDataPacket[]>("SELECT id, user_id, categoria FROM work_requests WHERE id = ? AND status = 'pendente'", [Number(c.req.param('id'))]);
  if (!p[0]) return c.json({ erro: 'Pedido não encontrado.' }, 404);
  if (p[0].categoria !== o.categoria) return c.json({ erro: 'A obra é de outra categoria.' }, 400);
  await pool.query(
    'INSERT IGNORE INTO works (categoria, fonte, fonte_id, chave, titulo, autor, ano, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [o.categoria, o.fonte, o.fonteId, chaveObra(o.titulo, o.autor), o.titulo, o.autor, o.ano, p[0].user_id],
  );
  await pool.query("UPDATE work_requests SET status = 'atendido' WHERE id = ?", [p[0].id]);
  await notificar(Number(p[0].user_id), 'pedido_obra', 'Sua obra foi incluída', `"${o.titulo}" já está no Descobrir.`, '/descobrir');
  return c.json({ ok: true });
});

adminDescobrir.post('/pedidos/:id{[0-9]+}/recusar', async (c) => {
  const [u] = await getPool().query<ResultSetHeader>("UPDATE work_requests SET status = 'recusado' WHERE id = ? AND status = 'pendente'", [Number(c.req.param('id'))]);
  return u.affectedRows ? c.json({ ok: true }) : c.json({ erro: 'Pedido não encontrado.' }, 404);
});
