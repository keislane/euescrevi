import { Hono } from 'hono';
import { z } from 'zod';
import type { RowDataPacket } from 'mysql2';
import { getPool } from '../db.js';
import { CATEGORIAS, ROTULO_CATEGORIA, marcoConquistado, sortear, type CategoriaMissao } from '../missoes-puro.js';
import { permitir } from '../limite.js';
import { exigeLogin, type Usuario } from '../sessao.js';

export const missoes = new Hono<{ Variables: { usuario: Usuario } }>();
missoes.use('*', exigeLogin);

async function atual(userId: number) {
  const [r] = await getPool().query<RowDataPacket[]>(
    "SELECT id, categoria, texto, accepted_at FROM user_missions WHERE user_id = ? AND status = 'em_andamento' ORDER BY id DESC LIMIT 1",
    [userId],
  );
  const m = r[0];
  return m ? { id: Number(m.id), categoria: m.categoria as CategoriaMissao, rotuloCategoria: ROTULO_CATEGORIA[m.categoria as CategoriaMissao], texto: m.texto as string, aceitaEm: new Date(m.accepted_at).toISOString() } : null;
}

/** A missão em andamento (ou null). */
missoes.get('/atual', async (c) => c.json({ missao: await atual(c.get('usuario').id) }));

/** Sorteia uma proposta: totalmente aleatória, sem peso por categoria. "Ignorar" não guarda nada, e a ignorada pode voltar. */
missoes.post('/sortear', async (c) => {
  const u = c.get('usuario');
  if (!permitir(`missao-sortear:${u.id}`, 60, 60_000)) return c.json({ erro: 'Calma, um instante.' }, 429);
  const corpo = z.object({ excluir: z.number().int().positive().nullable().optional() }).safeParse(await c.req.json().catch(() => ({})));
  const [r] = await getPool().query<RowDataPacket[]>('SELECT id, texto, categoria FROM missions WHERE ativa = 1');
  const escolhida = sortear(r.map((x) => ({ id: Number(x.id), texto: x.texto as string, categoria: x.categoria as CategoriaMissao })), corpo.success ? (corpo.data.excluir ?? null) : null);
  if (!escolhida) return c.json({ erro: 'Ainda não há propostas.' }, 404);
  // A categoria aparece, bem discreta, no canto da proposta.
  return c.json({ proposta: { ...escolhida, rotuloCategoria: ROTULO_CATEGORIA[(escolhida as { categoria: CategoriaMissao }).categoria] } });
});

missoes.post('/aceitar', async (c) => {
  const u = c.get('usuario');
  const corpo = z.object({ id: z.number().int().positive() }).safeParse(await c.req.json().catch(() => null));
  if (!corpo.success) return c.json({ erro: 'Proposta inválida.' }, 400);
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    await conn.query('SELECT id FROM users WHERE id = ? FOR UPDATE', [u.id]); // duas abas não aceitam duas missões
    const [em] = await conn.query<RowDataPacket[]>("SELECT id FROM user_missions WHERE user_id = ? AND status = 'em_andamento'", [u.id]);
    if (em.length > 0) {
      await conn.rollback();
      return c.json({ erro: 'Você já tem uma missão em andamento.' }, 409);
    }
    const [m] = await conn.query<RowDataPacket[]>('SELECT id, categoria, texto FROM missions WHERE id = ? AND ativa = 1', [corpo.data.id]);
    if (!m[0]) {
      await conn.rollback();
      return c.json({ erro: 'Proposta não encontrada.' }, 404);
    }
    await conn.query('INSERT INTO user_missions (user_id, mission_id, categoria, texto) VALUES (?, ?, ?, ?)', [u.id, m[0].id, m[0].categoria, m[0].texto]);
    await conn.commit();
    return c.json({ missao: await atual(u.id) }, 201);
  } catch {
    await conn.rollback().catch(() => undefined);
    return c.json({ erro: 'Não foi possível aceitar agora.' }, 500);
  } finally {
    conn.release();
  }
});

/** Concluir: a pessoa confirma, sem provas. Repetir uma missão conta de novo. */
missoes.post('/concluir', async (c) => {
  const u = c.get('usuario');
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    await conn.query('SELECT id FROM users WHERE id = ? FOR UPDATE', [u.id]);
    const [em] = await conn.query<RowDataPacket[]>("SELECT id, categoria FROM user_missions WHERE user_id = ? AND status = 'em_andamento' FOR UPDATE", [u.id]);
    const m = em[0];
    if (!m) {
      await conn.rollback();
      return c.json({ erro: 'Você não tem missão em andamento.' }, 404);
    }
    await conn.query("UPDATE user_missions SET status = 'concluida', finished_at = ? WHERE id = ?", [new Date(), m.id]);
    const [n] = await conn.query<RowDataPacket[]>("SELECT COUNT(*) AS n FROM user_missions WHERE user_id = ? AND categoria = ? AND status = 'concluida'", [u.id, m.categoria]);
    const marco = marcoConquistado(Number(n[0]?.n ?? 0));
    let badge: { categoria: CategoriaMissao; rotuloCategoria: string; marco: number } | null = null;
    if (marco) {
      const [ins] = await conn.query<import('mysql2').ResultSetHeader>('INSERT IGNORE INTO user_badges (user_id, categoria, marco) VALUES (?, ?, ?)', [u.id, m.categoria, marco]);
      if (ins.affectedRows > 0) badge = { categoria: m.categoria, rotuloCategoria: ROTULO_CATEGORIA[m.categoria as CategoriaMissao], marco };
    }
    await conn.commit();
    // Mensagem discreta: só a categoria, sem número.
    return c.json({ ok: true, categoria: m.categoria, rotuloCategoria: ROTULO_CATEGORIA[m.categoria as CategoriaMissao], badge });
  } catch {
    await conn.rollback().catch(() => undefined);
    return c.json({ erro: 'Não foi possível concluir agora.' }, 500);
  } finally {
    conn.release();
  }
});

missoes.post('/desistir', async (c) => {
  const u = c.get('usuario');
  await getPool().query("UPDATE user_missions SET status = 'desistiu', finished_at = ? WHERE user_id = ? AND status = 'em_andamento'", [new Date(), u.id]);
  return c.json({ ok: true });
});

/** "Minhas conquistas": as 12 badges possíveis, com as que a pessoa já tem. */
missoes.get('/conquistas', async (c) => {
  const u = c.get('usuario');
  const [r] = await getPool().query<RowDataPacket[]>('SELECT categoria, marco, earned_at FROM user_badges WHERE user_id = ?', [u.id]);
  const tem = new Map(r.map((x) => [`${x.categoria}:${x.marco}`, new Date(x.earned_at).toISOString()]));
  const badges = CATEGORIAS.flatMap((cat) =>
    [1, 2].map((marco) => ({ categoria: cat, rotuloCategoria: ROTULO_CATEGORIA[cat], marco, conquistada: tem.has(`${cat}:${marco}`), em: tem.get(`${cat}:${marco}`) ?? null })),
  );
  return c.json({ total: tem.size, possiveis: badges.length, badges });
});
