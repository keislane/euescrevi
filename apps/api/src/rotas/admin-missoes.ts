import { Hono } from 'hono';
import { z } from 'zod';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { getPool } from '../db.js';
import { CATEGORIAS } from '../missoes-puro.js';
import { exigeAdmin, exigeLogin, type Usuario } from '../sessao.js';

export const adminMissoes = new Hono<{ Variables: { usuario: Usuario } }>();
adminMissoes.use('*', exigeLogin, exigeAdmin);

const schema = z.object({ categoria: z.enum(CATEGORIAS), texto: z.string().trim().min(5, 'Escreva a proposta.').max(300, 'A proposta pode ter até 300 caracteres.'), ativa: z.boolean().default(true) });

adminMissoes.get('/', async (c) => {
  const [r] = await getPool().query<RowDataPacket[]>('SELECT id, categoria, texto, ativa FROM missions ORDER BY categoria, id');
  return c.json({ missoes: r.map((x) => ({ id: Number(x.id), categoria: x.categoria, texto: x.texto, ativa: Boolean(x.ativa) })) });
});

adminMissoes.post('/', async (c) => {
  const r = schema.safeParse(await c.req.json().catch(() => null));
  if (!r.success) return c.json({ erro: r.error.issues[0]?.message ?? 'Dados inválidos.' }, 400);
  const [ins] = await getPool().query<ResultSetHeader>('INSERT INTO missions (categoria, texto, ativa) VALUES (?, ?, ?)', [r.data.categoria, r.data.texto, r.data.ativa ? 1 : 0]);
  return c.json({ id: ins.insertId }, 201);
});

adminMissoes.put('/:id{[0-9]+}', async (c) => {
  const r = schema.safeParse(await c.req.json().catch(() => null));
  if (!r.success) return c.json({ erro: r.error.issues[0]?.message ?? 'Dados inválidos.' }, 400);
  const [u] = await getPool().query<ResultSetHeader>('UPDATE missions SET categoria = ?, texto = ?, ativa = ? WHERE id = ?', [r.data.categoria, r.data.texto, r.data.ativa ? 1 : 0, Number(c.req.param('id'))]);
  return u.affectedRows ? c.json({ ok: true }) : c.json({ erro: 'Proposta não encontrada.' }, 404);
});

/** Remover = esconder: quem já concluiu uma proposta mantém o histórico e as badges. */
adminMissoes.delete('/:id{[0-9]+}', async (c) => {
  await getPool().query('UPDATE missions SET ativa = 0 WHERE id = ?', [Number(c.req.param('id'))]);
  return c.json({ ok: true });
});
