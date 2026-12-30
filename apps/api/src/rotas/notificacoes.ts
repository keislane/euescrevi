import { Hono } from 'hono';
import { z } from 'zod';
import type { RowDataPacket } from 'mysql2';
import { getPool } from '../db.js';
import { exigeLogin, type Usuario } from '../sessao.js';

export const notificacoes = new Hono<{ Variables: { usuario: Usuario } }>();
notificacoes.use('*', exigeLogin);

notificacoes.get('/', async (c) => {
  const u = c.get('usuario');
  const [linhas] = await getPool().query<RowDataPacket[]>(
    'SELECT id, tipo, titulo, corpo, link, created_at, read_at FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 50',
    [u.id],
  );
  const [n] = await getPool().query<RowDataPacket[]>('SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read_at IS NULL', [u.id]);
  return c.json({
    naoLidas: Number(n[0]?.n ?? 0),
    notificacoes: linhas.map((l) => ({
      id: Number(l.id),
      tipo: l.tipo,
      titulo: l.titulo,
      corpo: l.corpo,
      link: l.link,
      criadaEm: l.created_at,
      lida: l.read_at !== null,
    })),
  });
});

const lidasSchema = z.object({ ids: z.array(z.number().int().positive()).max(100).optional() });

/** Marca como lidas: as indicadas em ids, ou todas se ids não vier. */
notificacoes.post('/lidas', async (c) => {
  const u = c.get('usuario');
  const r = lidasSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!r.success) return c.json({ erro: 'Dados inválidos.' }, 400);
  if (r.data.ids?.length) {
    await getPool().query('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL AND id IN (?)', [new Date(), u.id, r.data.ids]);
  } else {
    await getPool().query('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL', [new Date(), u.id]);
  }
  return c.json({ ok: true });
});

/** Limpar: apaga todas as minhas notificações. */
notificacoes.delete('/', async (c) => {
  await getPool().query('DELETE FROM notifications WHERE user_id = ?', [c.get('usuario').id]);
  return c.json({ ok: true });
});
