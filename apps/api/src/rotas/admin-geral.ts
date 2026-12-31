import { Hono } from 'hono';
import { z } from 'zod';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { cfg } from '../config.js';
import { sha256, tokenAleatorio } from '../crypto.js';
import { getPool } from '../db.js';
import { enviarEmail } from '../email.js';
import { excluirConta } from '../exclusao.js';
import { notificar } from '../notificacoes.js';
import { exigeAdmin, exigeLogin, type Usuario } from '../sessao.js';

export const adminGeral = new Hono<{ Variables: { usuario: Usuario } }>();
adminGeral.use('*', exigeLogin, exigeAdmin);

async function auditar(ator: number, acao: string, tipo: string, alvo: string | number, motivo?: string) {
  await getPool().query('INSERT INTO audit_log (actor_id, action, target_type, target_id, reason) VALUES (?, ?, ?, ?, ?)', [ator, acao, tipo, String(alvo), motivo?.slice(0, 255) ?? null]);
}

/** Pedidos de convite feitos por visitantes. */
adminGeral.get('/pedidos-convite', async (c) => {
  const [r] = await getPool().query<RowDataPacket[]>(
    "SELECT id, email, name, message, created_at, adult_confirmed_at FROM invite_requests WHERE status = 'pendente' ORDER BY id LIMIT 200");
  return c.json({ pedidos: r.map((x) => ({ id: Number(x.id), email: x.email, nome: x.name, mensagem: x.message, em: new Date(x.created_at).toISOString(), maiorDeIdadeEm: x.adult_confirmed_at ? new Date(x.adult_confirmed_at).toISOString() : null })) });
});

/** Aprova: cria um convite em nome da administração e envia o link por e-mail. */
adminGeral.post('/pedidos-convite/:id{[0-9]+}/aprovar', async (c) => {
  const u = c.get('usuario');
  const pool = getPool();
  const [p] = await pool.query<RowDataPacket[]>("SELECT id, email, name FROM invite_requests WHERE id = ? AND status = 'pendente'", [Number(c.req.param('id'))]);
  if (!p[0]) return c.json({ erro: 'Pedido não encontrado.' }, 404);
  const codigo = tokenAleatorio(16);
  const expira = new Date(Date.now() + cfg.conviteDias * 86_400_000);
  const [ins] = await pool.query<ResultSetHeader>("INSERT INTO invites (code_hash, kind, inviter_id, expires_at) VALUES (?, 'plataforma', ?, ?)", [sha256(codigo), u.id, expira]);
  await pool.query("UPDATE invite_requests SET status = 'aprovado', decided_by = ?, decided_at = ?, invite_id = ? WHERE id = ?", [u.id, new Date(), ins.insertId, p[0].id]);
  const link = `${cfg.appUrl}/?convite=${codigo}`;
  const enviado = await enviarEmail(
    p[0].email as string,
    'Seu convite para o Eu escrevi',
    `${p[0].name ? `Oi, ${p[0].name}!` : 'Oi!'}\n\nSeu pedido foi aprovado. Que bom ter você por aqui.\n\nCrie sua conta por este link (vale por ${cfg.conviteDias} dias):\n${link}\n\nSe o e-mail cair no spam, marque como "não é spam" para não perder as próximas mensagens.`,
  );
  await auditar(u.id, 'convite_pedido_aprovado', 'invite_request', p[0].id);
  // O link também volta para a tela da administração, caso o e-mail não chegue.
  return c.json({ ok: true, emailEnviado: enviado, link });
});

adminGeral.post('/pedidos-convite/:id{[0-9]+}/recusar', async (c) => {
  const u = c.get('usuario');
  const [r] = await getPool().query<ResultSetHeader>("UPDATE invite_requests SET status = 'recusado', decided_by = ?, decided_at = ? WHERE id = ? AND status = 'pendente'", [u.id, new Date(), Number(c.req.param('id'))]);
  if (!r.affectedRows) return c.json({ erro: 'Pedido não encontrado.' }, 404);
  await auditar(u.id, 'convite_pedido_recusado', 'invite_request', c.req.param('id'));
  return c.json({ ok: true });
});

/** Pessoas cadastradas. */
adminGeral.get('/usuarios', async (c) => {
  const [r] = await getPool().query<RowDataPacket[]>(
    "SELECT id, username, display_name, CONCAT_WS(' ', first_name, last_name) AS completo, email, role, status, created_at FROM users ORDER BY id DESC LIMIT 500");
  return c.json({ usuarios: r.map((x) => ({ id: Number(x.id), username: x.username, nome: x.display_name, nomeCompleto: x.completo, email: x.email, papel: x.role, status: x.status, criadoEm: new Date(x.created_at).toISOString() })) });
});

/** Pedidos de exclusão de conta feitos pelas próprias pessoas. */
adminGeral.get('/exclusoes', async (c) => {
  const [r] = await getPool().query<RowDataPacket[]>(
    "SELECT d.user_id, d.requested_at, u.username, u.display_name, u.email FROM deletion_requests d JOIN users u ON u.id = d.user_id ORDER BY d.requested_at LIMIT 200");
  return c.json({ pedidos: r.map((x) => ({ id: Number(x.user_id), username: x.username, nome: x.display_name, email: x.email, em: new Date(x.requested_at).toISOString() })) });
});

adminGeral.post('/exclusoes/:id{[0-9]+}/aprovar', async (c) => {
  const id = Number(c.req.param('id'));
  const [p] = await getPool().query<RowDataPacket[]>('SELECT user_id FROM deletion_requests WHERE user_id = ?', [id]);
  if (!p[0]) return c.json({ erro: 'Pedido não encontrado.' }, 404);
  const r = await excluirConta(id, c.get('usuario').id);
  return r.ok ? c.json({ ok: true }) : c.json({ erro: r.erro }, 400);
});

adminGeral.post('/exclusoes/:id{[0-9]+}/recusar', async (c) => {
  const id = Number(c.req.param('id'));
  const [x] = await getPool().query<import('mysql2').ResultSetHeader>('DELETE FROM deletion_requests WHERE user_id = ?', [id]);
  if (x.affectedRows === 0) return c.json({ erro: 'Pedido não encontrado.' }, 404);
  await notificar(id, 'conta', 'Pedido de exclusão não concluído', 'Seu pedido de exclusão não foi concluído. Se precisar, escreva para contato@euescrevi.com.');
  await auditar(c.get('usuario').id, 'exclusao_recusada', 'user', id);
  return c.json({ ok: true });
});

/** Exclui uma conta de verdade (para limpar contas de teste ou atender um pedido por e-mail). */
adminGeral.delete('/usuarios/:id{[0-9]+}', async (c) => {
  const u = c.get('usuario');
  const id = Number(c.req.param('id'));
  if (id === u.id) return c.json({ erro: 'Você não pode excluir a si mesma.' }, 400);
  const r = await excluirConta(id, u.id);
  return r.ok ? c.json({ ok: true }) : c.json({ erro: r.erro }, 400);
});

/** Clubes de pessoas (o clube oficial não entra aqui). */
adminGeral.get('/clubes', async (c) => {
  const [r] = await getPool().query<RowDataPacket[]>(
    `SELECT c.id, c.nome, c.status, c.privacidade, c.created_at, u.username AS criador,
            (SELECT COUNT(*) FROM club_members m WHERE m.club_id = c.id) AS membros
       FROM clubs c JOIN users u ON u.id = c.created_by ORDER BY c.id DESC LIMIT 300`);
  return c.json({ clubes: r.map((x) => ({ id: Number(x.id), nome: x.nome, status: x.status, privacidade: x.privacidade, criador: x.criador, membros: Number(x.membros), criadoEm: new Date(x.created_at).toISOString() })) });
});

adminGeral.delete('/clubes/:id{[0-9]+}', async (c) => {
  const id = Number(c.req.param('id'));
  const [x] = await getPool().query<import('mysql2').ResultSetHeader>('DELETE FROM clubs WHERE id = ?', [id]);
  if (x.affectedRows === 0) return c.json({ erro: 'Clube não encontrado.' }, 404);
  await auditar(c.get('usuario').id, 'clube_excluido', 'club', id);
  return c.json({ ok: true });
});

/** Suspender ou reativar. A pessoa suspensa perde o acesso na hora. */
adminGeral.put('/usuarios/:id{[0-9]+}/status', async (c) => {
  const u = c.get('usuario');
  const id = Number(c.req.param('id'));
  const corpo = z.object({ status: z.enum(['ativo', 'suspenso']), motivo: z.string().trim().max(200).optional() }).safeParse(await c.req.json().catch(() => null));
  if (!corpo.success) return c.json({ erro: 'Dados inválidos.' }, 400);
  if (id === u.id) return c.json({ erro: 'Você não pode suspender a si mesma.' }, 400);
  const [alvo] = await getPool().query<RowDataPacket[]>('SELECT role, status, email, display_name FROM users WHERE id = ?', [id]);
  if (!alvo[0] || alvo[0].status === 'excluido') return c.json({ erro: 'Pessoa não encontrada.' }, 404);
  if (alvo[0].role === 'admin') return c.json({ erro: 'Uma administradora não pode ser suspensa por aqui.' }, 400);
  await getPool().query('UPDATE users SET status = ? WHERE id = ?', [corpo.data.status, id]);
  if (corpo.data.status === 'suspenso') await getPool().query('DELETE FROM sessions WHERE user_id = ?', [id]);
  if (corpo.data.status === 'suspenso' && alvo[0].status !== 'suspenso') {
    await enviarEmail(
      alvo[0].email as string,
      'Sua conta no Eu escrevi foi suspensa',
      `Olá, ${alvo[0].display_name}.\n\nSua conta foi suspensa por não seguir as regras da comunidade (https://euescrevi.com/faq/#regras).${corpo.data.motivo ? `\n\nMotivo informado: ${corpo.data.motivo}` : ''}\n\nSe você acredita que houve um engano, você tem 7 dias para contestar escrevendo para contato@euescrevi.com. Vamos analisar com carinho.`,
    );
  }
  await auditar(u.id, corpo.data.status === 'suspenso' ? 'usuario_suspenso' : 'usuario_reativado', 'user', id, corpo.data.motivo);
  return c.json({ ok: true });
});
