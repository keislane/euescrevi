import { Hono } from 'hono';
import { z } from 'zod';
import type { RowDataPacket } from 'mysql2';
import { getPool } from '../db.js';
import { permitir } from '../limite.js';
import { ipDe } from '../sessao.js';

export const pedidoConvite = new Hono();

const schema = z.object({
  email: z.string().trim().toLowerCase().email('E-mail inválido.').max(190),
  nome: z.string().trim().max(60).optional(),
  mensagem: z.string().trim().max(500).optional(),
});

/** Visitante pede um convite. A resposta é sempre a mesma, para não revelar quem já tem cadastro. */
pedidoConvite.post('/', async (c) => {
  const r = schema.safeParse(await c.req.json().catch(() => null));
  if (!r.success) return c.json({ erro: r.error.issues[0]?.message ?? 'Dados inválidos.' }, 400);
  if (!permitir(`pedido-convite-ip:${ipDe(c)}`, 5, 3600_000) || !permitir(`pedido-convite:${r.data.email}`, 2, 24 * 3600_000)) {
    return c.json({ erro: 'Muitos pedidos. Tente novamente mais tarde.' }, 429);
  }
  const pool = getPool();
  const [cadastrada] = await pool.query<RowDataPacket[]>('SELECT id FROM users WHERE email = ? LIMIT 1', [r.data.email]);
  const [pendente] = await pool.query<RowDataPacket[]>("SELECT id FROM invite_requests WHERE email = ? AND status = 'pendente' LIMIT 1", [r.data.email]);
  if (!cadastrada[0] && !pendente[0]) {
    await pool.query('INSERT INTO invite_requests (email, name, message) VALUES (?, ?, ?)', [r.data.email, r.data.nome || null, r.data.mensagem || null]);
  }
  return c.json({ ok: true, mensagem: 'Pedido recebido! Se for aprovado, você recebe o convite por e-mail.' }, 201);
});
