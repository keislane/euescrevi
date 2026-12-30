import { Hono } from 'hono';
import { z } from 'zod';
import { sha256 } from '../crypto.js';
import { getPool } from '../db.js';
import { chavePublicaPush, pushConfigurado } from '../push.js';
import { exigeLogin, type Usuario } from '../sessao.js';

export const push = new Hono<{ Variables: { usuario: Usuario } }>();
push.use('*', exigeLogin);

push.get('/chave', (c) => c.json({ disponivel: pushConfigurado, chave: chavePublicaPush }));

const inscricaoSchema = z.object({
  endpoint: z.string().url().max(2000).startsWith('https://'),
  keys: z.object({ p256dh: z.string().max(255), auth: z.string().max(255) }),
});

push.post('/inscrever', async (c) => {
  const u = c.get('usuario');
  if (!pushConfigurado) return c.json({ erro: 'Push ainda não está configurado.' }, 503);
  const r = inscricaoSchema.safeParse(await c.req.json().catch(() => null));
  if (!r.success) return c.json({ erro: 'Inscrição inválida.' }, 400);
  await getPool().query(
    `INSERT INTO push_subscriptions (user_id, endpoint, endpoint_hash, p256dh, auth) VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE user_id = VALUES(user_id), p256dh = VALUES(p256dh), auth = VALUES(auth)`,
    [u.id, r.data.endpoint, sha256(r.data.endpoint), r.data.keys.p256dh, r.data.keys.auth],
  );
  return c.json({ ok: true });
});

push.post('/cancelar', async (c) => {
  const u = c.get('usuario');
  const r = z.object({ endpoint: z.string().max(2000) }).safeParse(await c.req.json().catch(() => null));
  if (!r.success) return c.json({ erro: 'Dados inválidos.' }, 400);
  await getPool().query('DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint_hash = ?', [u.id, sha256(r.data.endpoint)]);
  return c.json({ ok: true });
});
