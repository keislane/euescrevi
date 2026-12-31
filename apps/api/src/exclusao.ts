import type { RowDataPacket } from 'mysql2';
import { getPool } from './db.js';
import { enviarEmail } from './email.js';
import { log } from './log.js';
import { notificar } from './notificacoes.js';

/**
 * Exclui a conta de verdade (LGPD): remove a pessoa e tudo o que está ligado a ela (leituras, estante, notificações etc.).
 * Antes, passa os clubes que ela administra para outra pessoa do clube; se não houver ninguém, o clube é apagado.
 * Administradoras da plataforma não são excluídas por aqui.
 */
export async function excluirConta(userId: number, porAdminId: number): Promise<{ ok: boolean; erro?: string }> {
  const pool = getPool();
  const [u] = await pool.query<RowDataPacket[]>('SELECT email, display_name, role FROM users WHERE id = ?', [userId]);
  if (!u[0]) return { ok: false, erro: 'Pessoa não encontrada.' };
  if (u[0].role === 'admin') return { ok: false, erro: 'A conta de administração não pode ser excluída por aqui.' };
  const email = u[0].email as string;
  const nome = u[0].display_name as string;
  const herdeiros: Array<{ clube: number; heredeiro: number }> = [];
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [clubes] = await conn.query<RowDataPacket[]>(
      "SELECT DISTINCT c.id FROM clubs c LEFT JOIN club_members m ON m.club_id = c.id AND m.user_id = ? WHERE c.created_by = ? OR m.papel = 'admin'",
      [userId, userId],
    );
    for (const c of clubes) {
      const [h] = await conn.query<RowDataPacket[]>(
        `SELECT user_id FROM club_members WHERE club_id = ? AND user_id <> ?
          ORDER BY FIELD(papel, 'admin', 'coadmin', 'membro'), joined_at LIMIT 1`,
        [c.id, userId],
      );
      if (!h[0]) {
        await conn.query('DELETE FROM clubs WHERE id = ?', [c.id]);
        continue;
      }
      await conn.query("UPDATE club_members SET papel = 'admin' WHERE club_id = ? AND user_id = ?", [c.id, h[0].user_id]);
      await conn.query('UPDATE clubs SET created_by = ? WHERE id = ? AND created_by = ?', [h[0].user_id, c.id, userId]);
      herdeiros.push({ clube: Number(c.id), heredeiro: Number(h[0].user_id) });
    }
    await conn.query('DELETE FROM invite_requests WHERE email = ?', [email]);
    await conn.query('DELETE FROM users WHERE id = ?', [userId]);
    await conn.query('INSERT INTO audit_log (actor_id, action, target_type, target_id) VALUES (?, ?, ?, ?)', [porAdminId, 'conta_excluida', 'user', String(userId)]);
    await conn.commit();
  } catch (e) {
    await conn.rollback().catch(() => undefined);
    log.erro('Falha ao excluir conta', e);
    return { ok: false, erro: 'Não foi possível excluir agora.' };
  } finally {
    conn.release();
  }
  for (const h of herdeiros) {
    await notificar(h.heredeiro, 'clube', 'Você agora administra um clube', `${nome} saiu do Eu escrevi e você passou a administrar o clube.`, `/clubes/${h.clube}`);
  }
  await enviarEmail(email, 'Sua conta no Eu escrevi foi excluída', `Olá, ${nome}.\n\nSua conta e os dados associados a ela foram excluídos, como você pediu. Foi uma alegria caminhar com você. A porta continua aberta: se um dia quiser voltar, é só pedir um novo convite.\n\nQue Deus te abençoe!`);
  return { ok: true };
}
