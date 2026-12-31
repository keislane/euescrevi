import { Hono } from 'hono';
import { z } from 'zod';
import type { RowDataPacket } from 'mysql2';
import { conferirEmail, emailSchema } from '../email-valido.js';
import { cfg } from '../config.js';
import { getPool } from '../db.js';
import { avisarAdmins } from '../notificacoes.js';
import { permitir } from '../limite.js';
import { ipDe } from '../sessao.js';

export const pedidoConvite = new Hono();

const schema = z.object({
  email: emailSchema,
  nome: z.string().trim().min(1, 'Informe seu nome.').max(30, 'O nome pode ter até 30 caracteres.'),
  sobrenome: z.string().trim().min(1, 'Informe seu sobrenome.').max(30, 'O sobrenome pode ter até 30 caracteres.'),
  maiorDeIdade: z.literal(true, { message: 'Confirme que você tem 18 anos ou mais.' }),
  mensagem: z.string().trim().max(500).optional(),
  emailConfirmado: z.boolean().optional(),
});

/** Visitante pede um convite. A resposta é sempre a mesma, para não revelar quem já tem cadastro. */
pedidoConvite.post('/', async (c) => {
  const r = schema.safeParse(await c.req.json().catch(() => null));
  if (!r.success) return c.json({ erro: r.error.issues[0]?.message ?? 'Dados inválidos.' }, 400);
  if (!permitir(`pedido-convite-ip:${ipDe(c)}`, Number(process.env.LIMITE_PEDIDOS_IP) || 5, 3600_000) || !permitir(`pedido-convite:${r.data.email}`, 2, 24 * 3600_000)) {
    return c.json({ erro: 'Muitos pedidos. Tente novamente mais tarde.' }, 429);
  }
  const problema = await conferirEmail(r.data.email, r.data.emailConfirmado);
  if (problema) return c.json(problema, 400);
  const pool = getPool();
  const [cadastrada] = await pool.query<RowDataPacket[]>('SELECT id FROM users WHERE email = ? LIMIT 1', [r.data.email]);
  const [pendente] = await pool.query<RowDataPacket[]>("SELECT id FROM invite_requests WHERE email = ? AND status = 'pendente' LIMIT 1", [r.data.email]);
  if (!cadastrada[0] && !pendente[0]) {
    await pool.query('INSERT INTO invite_requests (email, name, message, adult_confirmed_at, terms_version) VALUES (?, ?, ?, ?, ?)', [r.data.email, `${r.data.nome} ${r.data.sobrenome}`, r.data.mensagem || null, new Date(), cfg.versaoTermos]);
    await avisarAdmins('pedido_convite', 'Novo pedido de convite', `${r.data.nome} ${r.data.sobrenome} pediu um convite.`, '/admin/geral');
  }
  return c.json({ ok: true, mensagem: 'Pedido recebido! Se for aprovado, você recebe o convite por e-mail.' }, 201);
});
