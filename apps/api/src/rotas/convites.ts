import { Hono } from 'hono';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { cfg } from '../config.js';
import { sha256, tokenAleatorio } from '../crypto.js';
import { getPool } from '../db.js';
import { log } from '../log.js';
import { exigeLogin } from '../sessao.js';

export const convites = new Hono<{ Variables: { usuario: import('../sessao.js').Usuario } }>();
convites.use('*', exigeLogin);

/** Convites pendentes vencidos viram "expirado" e devolvem a vaga da cota. */
async function expirarVencidos(inviterId: number): Promise<void> {
  await getPool().query(
    "UPDATE invites SET status = 'expirado' WHERE inviter_id = ? AND status = 'pendente' AND expires_at < ?",
    [inviterId, new Date()],
  );
}

convites.get('/', async (c) => {
  const u = c.get('usuario');
  await expirarVencidos(u.id);
  const [linhas] = await getPool().query<RowDataPacket[]>(
    `SELECT i.id, i.status, i.created_at, i.expires_at, i.used_at, x.username AS usado_por
       FROM invites i LEFT JOIN users x ON x.id = i.used_by
      WHERE i.inviter_id = ? ORDER BY i.id DESC LIMIT 100`,
    [u.id],
  );
  const ocupadas = linhas.filter((l) => l.status === 'pendente' || l.status === 'usado').length;
  return c.json({
    cota: u.papel === 'admin' ? null : { total: cfg.cotaConvites, ocupadas, livres: Math.max(0, cfg.cotaConvites - ocupadas) },
    convites: linhas.map((l) => ({
      id: Number(l.id),
      status: l.status,
      criadoEm: l.created_at,
      expiraEm: l.expires_at,
      usadoEm: l.used_at,
      usadoPor: l.usado_por,
    })),
  });
});

convites.post('/', async (c) => {
  const u = c.get('usuario');
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    // Trava a linha da pessoa para dois cliques seguidos não furarem a cota.
    await conn.query('SELECT id FROM users WHERE id = ? FOR UPDATE', [u.id]);
    await conn.query(
      "UPDATE invites SET status = 'expirado' WHERE inviter_id = ? AND status = 'pendente' AND expires_at < ?",
      [u.id, new Date()],
    );
    if (u.papel !== 'admin') {
      const [n] = await conn.query<RowDataPacket[]>(
        "SELECT COUNT(*) AS n FROM invites WHERE inviter_id = ? AND status IN ('pendente','usado')",
        [u.id],
      );
      if (Number(n[0]?.n ?? 0) >= cfg.cotaConvites) {
        await conn.rollback();
        return c.json({ erro: 'Você já usou todos os seus convites.' }, 409);
      }
    }
    const codigo = tokenAleatorio(16);
    const expira = new Date(Date.now() + cfg.conviteDias * 86_400_000);
    const [ins] = await conn.query<ResultSetHeader>(
      "INSERT INTO invites (code_hash, kind, inviter_id, expires_at) VALUES (?, 'plataforma', ?, ?)",
      [sha256(codigo), u.id, expira],
    );
    await conn.commit();
    return c.json({ id: ins.insertId, codigo, link: `${cfg.appUrl}/?convite=${codigo}`, expiraEm: expira }, 201);
  } catch (e) {
    await conn.rollback().catch(() => undefined);
    log.erro('Falha ao criar convite', e);
    return c.json({ erro: 'Não foi possível criar o convite agora.' }, 500);
  } finally {
    conn.release();
  }
});

convites.post('/:id/revogar', async (c) => {
  const u = c.get('usuario');
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id)) return c.json({ erro: 'Convite não encontrado.' }, 404);
  const [r] = await getPool().query<ResultSetHeader>(
    "UPDATE invites SET status = 'revogado', revoked_at = ? WHERE id = ? AND inviter_id = ? AND status = 'pendente'",
    [new Date(), id, u.id],
  );
  if (r.affectedRows === 0) return c.json({ erro: 'Convite não encontrado ou já usado.' }, 404);
  return c.json({ ok: true });
});
