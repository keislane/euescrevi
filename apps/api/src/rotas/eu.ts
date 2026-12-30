import { Hono } from 'hono';
import { z } from 'zod';
import type { RowDataPacket } from 'mysql2';
import { getPool } from '../db.js';
import { enviarEmail } from '../email.js';
import { horaValida } from '../lembretes-puro.js';
import { gerarChavesPush } from '../push.js';
import { recalcularAbertos } from '../ranking.js';
import { exigeAdmin, exigeLogin, type Usuario } from '../sessao.js';

export const eu = new Hono<{ Variables: { usuario: Usuario } }>();
eu.use('*', exigeLogin);

eu.get('/', async (c) => {
  const u = c.get('usuario');
  const [r] = await getPool().query<RowDataPacket[]>('SELECT silenciar_convites_clube AS s, first_name, last_name FROM users WHERE id = ?', [u.id]);
  const nomeCompleto = [r[0]?.first_name, r[0]?.last_name].filter(Boolean).join(' ');
  return c.json({ usuario: { ...u, silenciarConvitesClube: Boolean(r[0]?.s), nomeCompleto, faltaSobrenome: !r[0]?.last_name } });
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

// Quem se cadastrou antes da regra do sobrenome completa o nome real uma vez. Depois disso só a administração altera.
eu.put('/nome-completo', async (c) => {
  const u = c.get('usuario');
  const r = z.object({ nome: z.string().trim().min(1).max(30), sobrenome: z.string().trim().min(1, 'Informe seu sobrenome.').max(30) }).safeParse(await c.req.json().catch(() => null));
  if (!r.success) return c.json({ erro: r.error.issues[0]?.message ?? 'Dados inválidos.' }, 400);
  const [x] = await getPool().query<import('mysql2').ResultSetHeader>('UPDATE users SET first_name = ?, last_name = ? WHERE id = ? AND last_name IS NULL', [r.data.nome, r.data.sobrenome, u.id]);
  return x.affectedRows ? c.json({ ok: true }) : c.json({ erro: 'O nome completo já foi informado. Para alterar, fale com a administração.' }, 409);
});

// Teste de envio de e-mail, só para admin.
eu.post('/email-teste', exigeAdmin, async (c) => {
  const u = c.get('usuario');
  const ok = await enviarEmail(u.email, 'Teste de e-mail do Eu escrevi', 'Se você está lendo isto, o envio de e-mail está funcionando.');
  return c.json({ enviado: ok }, ok ? 200 : 502);
});

// ---------- Preferências de aviso ----------
eu.get('/preferencias', async (c) => {
  const u = c.get('usuario');
  const [r] = await getPool().query<RowDataPacket[]>(
    "SELECT lembrete_ativo, DATE_FORMAT(lembrete_hora, '%H:%i') AS hora, aniversario_email, admin_avisos FROM notification_prefs WHERE user_id = ?",
    [u.id],
  );
  const p = r[0];
  return c.json({ lembreteAtivo: Boolean(p?.lembrete_ativo), lembreteHora: (p?.hora as string | null) ?? '20:00', aniversarioEmail: Boolean(p?.aniversario_email), adminAvisos: (p?.admin_avisos as string | undefined) ?? 'cada' });
});

const prefsSchema = z.object({ lembreteAtivo: z.boolean(), lembreteHora: z.string().refine(horaValida, 'Hora inválida.'), aniversarioEmail: z.boolean(), adminAvisos: z.enum(['cada', 'diario', 'nenhum']) }).partial();

eu.put('/preferencias', async (c) => {
  const u = c.get('usuario');
  const r = prefsSchema.safeParse(await c.req.json().catch(() => null));
  if (!r.success) return c.json({ erro: r.error.issues[0]?.message ?? 'Dados inválidos.' }, 400);
  const d = r.data;
  await getPool().query(
    `INSERT INTO notification_prefs (user_id, lembrete_ativo, lembrete_hora, aniversario_email) VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE lembrete_ativo = COALESCE(?, lembrete_ativo), lembrete_hora = COALESCE(?, lembrete_hora), aniversario_email = COALESCE(?, aniversario_email)`,
    [u.id, d.lembreteAtivo ? 1 : 0, d.lembreteHora ?? null, d.aniversarioEmail ? 1 : 0, d.lembreteAtivo === undefined ? null : d.lembreteAtivo ? 1 : 0, d.lembreteHora ?? null, d.aniversarioEmail === undefined ? null : d.aniversarioEmail ? 1 : 0],
  );
  if (d.adminAvisos && u.papel === 'admin') {
    await getPool().query(
      'INSERT INTO notification_prefs (user_id, admin_avisos) VALUES (?, ?) ON DUPLICATE KEY UPDATE admin_avisos = VALUES(admin_avisos)',
      [u.id, d.adminAvisos],
    );
  }
  // Ligar o lembrete sem horário usa 20:00 (Brasília).
  await getPool().query("UPDATE notification_prefs SET lembrete_hora = COALESCE(lembrete_hora, '20:00:00'), lembrete_enviado_em = NULL WHERE user_id = ? AND ? = 1", [u.id, d.lembreteAtivo || d.lembreteHora ? 1 : 0]);
  return c.json({ ok: true });
});

/** Só admin: gera as chaves do push para colocar nas variáveis de ambiente. Aparecem apenas na tela de quem pediu. */
eu.post('/gerar-chaves-push', exigeAdmin, (c) => c.json(gerarChavesPush()));
