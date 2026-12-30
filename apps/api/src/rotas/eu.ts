import { Hono } from 'hono';
import { z } from 'zod';
import type { RowDataPacket } from 'mysql2';
import { getPool } from '../db.js';
import { enviarEmail } from '../email.js';
import { recalcularAbertos } from '../ranking.js';
import { exigeAdmin, exigeLogin, type Usuario } from '../sessao.js';

export const eu = new Hono<{ Variables: { usuario: Usuario } }>();
eu.use('*', exigeLogin);

eu.get('/', async (c) => {
  const u = c.get('usuario');
  const [r] = await getPool().query<RowDataPacket[]>('SELECT silenciar_convites_clube AS s FROM users WHERE id = ?', [u.id]);
  return c.json({ usuario: { ...u, silenciarConvitesClube: Boolean(r[0]?.s) } });
});

const perfilSchema = z
  .object({
    nome: z.string().trim().min(1, 'Informe seu nome.').max(60, 'O nome pode ter até 60 caracteres.'),
    lista: z.enum(['protestante', 'catolica'], { message: 'Lista inválida.' }),
    silenciarConvitesClube: z.boolean(),
  })
  .partial()
  .refine((d) => d.nome !== undefined || d.lista !== undefined || d.silenciarConvitesClube !== undefined, 'Nada para alterar.');

eu.patch('/', async (c) => {
  const u = c.get('usuario');
  const r = perfilSchema.safeParse(await c.req.json().catch(() => null));
  if (!r.success) return c.json({ erro: r.error.issues[0]?.message ?? 'Dados inválidos.' }, 400);
  const d = r.data;
  // A lista católica só abre quando o catálogo de 73 livros estiver aprovado.
  if (d.lista === 'catolica') {
    const [n] = await getPool().query<RowDataPacket[]>("SELECT COUNT(*) AS n FROM bible_book_lists WHERE lista = 'catolica'");
    if (Number(n[0]?.n ?? 0) === 0) return c.json({ erro: 'A lista católica ainda não está disponível.' }, 409);
  }
  await getPool().query(
    'UPDATE users SET display_name = COALESCE(?, display_name), bible_list = COALESCE(?, bible_list), silenciar_convites_clube = COALESCE(?, silenciar_convites_clube) WHERE id = ?',
    [d.nome ?? null, d.lista ?? null, d.silenciarConvitesClube === undefined ? null : d.silenciarConvitesClube ? 1 : 0, u.id],
  );
  const lista = d.lista ?? u.lista;
  if (lista !== u.lista) await recalcularAbertos(u.id, lista);
  return c.json({ usuario: { ...u, nome: d.nome ?? u.nome, lista } });
});

// Teste de envio de e-mail, só para admin.
eu.post('/email-teste', exigeAdmin, async (c) => {
  const u = c.get('usuario');
  const ok = await enviarEmail(u.email, 'Teste de e-mail do Eu escrevi', 'Se você está lendo isto, o envio de e-mail está funcionando.');
  return c.json({ enviado: ok }, ok ? 200 : 502);
});
