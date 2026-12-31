import { Hono } from 'hono';
import { z } from 'zod';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { getPool } from '../db.js';
import { permitir } from '../limite.js';
import { exigeLogin, type Usuario } from '../sessao.js';

/** Mural do clube: só participantes leem e escrevem. */
export const mural = new Hono<{ Variables: { usuario: Usuario } }>();
mural.use('*', exigeLogin);

const EMOJIS = ['❤️', '😢', '🎉'];

async function papelDe(clubId: number, userId: number): Promise<string | null> {
  const [r] = await getPool().query<RowDataPacket[]>('SELECT papel FROM club_members WHERE club_id = ? AND user_id = ?', [clubId, userId]);
  return (r[0]?.papel as string | undefined) ?? null;
}
const idDe = (v: string) => (/^\d{1,18}$/.test(v) ? Number(v) : 0);
const semAcesso = { erro: 'Só quem participa do clube vê o mural.' };

mural.get('/:id/mural', async (c) => {
  const u = c.get('usuario');
  const clube = idDe(c.req.param('id'));
  if (!clube || !(await papelDe(clube, u.id))) return c.json(semAcesso, 403);
  const [posts] = await getPool().query<RowDataPacket[]>(
    `SELECT p.id, p.user_id, p.texto, p.created_at, us.display_name AS nome, us.username
       FROM club_posts p JOIN users us ON us.id = p.user_id WHERE p.club_id = ? ORDER BY p.id DESC LIMIT 50`,
    [clube],
  );
  const ids = posts.map((p) => Number(p.id));
  const [reacoes] = ids.length ? await getPool().query<RowDataPacket[]>('SELECT post_id, user_id, emoji FROM club_post_reactions WHERE post_id IN (?)', [ids]) : [[]];
  const [coments] = ids.length
    ? await getPool().query<RowDataPacket[]>(
        `SELECT k.id, k.post_id, k.user_id, k.texto, us.display_name AS nome FROM club_post_comments k JOIN users us ON us.id = k.user_id WHERE k.post_id IN (?) ORDER BY k.id`,
        [ids],
      )
    : [[]];
  return c.json({
    posts: posts.map((p) => {
      const id = Number(p.id);
      const rs = (reacoes as RowDataPacket[]).filter((r) => Number(r.post_id) === id);
      return {
        id,
        nome: p.nome as string,
        username: p.username as string,
        texto: p.texto as string,
        quando: new Date(p.created_at).toISOString(),
        meu: Number(p.user_id) === u.id,
        reacoes: Object.fromEntries(EMOJIS.map((e) => [e, rs.filter((r) => r.emoji === e).length])),
        minhas: rs.filter((r) => Number(r.user_id) === u.id).map((r) => r.emoji as string),
        comentarios: (coments as RowDataPacket[])
          .filter((k) => Number(k.post_id) === id)
          .map((k) => ({ id: Number(k.id), nome: k.nome as string, texto: k.texto as string, meu: Number(k.user_id) === u.id })),
      };
    }),
  });
});

mural.post('/:id/mural', async (c) => {
  const u = c.get('usuario');
  const clube = idDe(c.req.param('id'));
  if (!clube || !(await papelDe(clube, u.id))) return c.json(semAcesso, 403);
  const corpo = z.object({ texto: z.string().trim().min(1).max(500) }).safeParse(await c.req.json().catch(() => null));
  if (!corpo.success) return c.json({ erro: 'Escreva de 1 a 500 caracteres.' }, 400);
  if (!permitir(`mural:${u.id}`, 20, 60 * 60_000)) return c.json({ erro: 'Muitas publicações seguidas. Tente de novo mais tarde.' }, 429);
  const [r] = await getPool().query<ResultSetHeader>('INSERT INTO club_posts (club_id, user_id, texto) VALUES (?, ?, ?)', [clube, u.id, corpo.data.texto]);
  return c.json({ id: r.insertId }, 201);
});

async function postDe(clube: number, post: number): Promise<{ user_id: number } | null> {
  const [r] = await getPool().query<RowDataPacket[]>('SELECT user_id FROM club_posts WHERE id = ? AND club_id = ?', [post, clube]);
  return r[0] ? { user_id: Number(r[0].user_id) } : null;
}

mural.delete('/:id/mural/:post', async (c) => {
  const u = c.get('usuario');
  const clube = idDe(c.req.param('id'));
  const papel = clube ? await papelDe(clube, u.id) : null;
  if (!papel) return c.json(semAcesso, 403);
  const post = idDe(c.req.param('post'));
  const p = await postDe(clube, post);
  if (!p) return c.json({ erro: 'Publicação não encontrada.' }, 404);
  if (p.user_id !== u.id && papel === 'membro') return c.json({ erro: 'Sem permissão.' }, 403);
  await getPool().query('DELETE FROM club_posts WHERE id = ?', [post]);
  return c.json({ ok: true });
});

mural.put('/:id/mural/:post/reacao', async (c) => {
  const u = c.get('usuario');
  const clube = idDe(c.req.param('id'));
  if (!clube || !(await papelDe(clube, u.id))) return c.json(semAcesso, 403);
  const post = idDe(c.req.param('post'));
  if (!(await postDe(clube, post))) return c.json({ erro: 'Publicação não encontrada.' }, 404);
  const corpo = z.object({ emoji: z.enum(['❤️', '😢', '🎉']) }).safeParse(await c.req.json().catch(() => null));
  if (!corpo.success) return c.json({ erro: 'Reação inválida.' }, 400);
  const [ja] = await getPool().query<RowDataPacket[]>('SELECT 1 FROM club_post_reactions WHERE post_id = ? AND user_id = ? AND emoji = ?', [post, u.id, corpo.data.emoji]);
  if (ja.length) await getPool().query('DELETE FROM club_post_reactions WHERE post_id = ? AND user_id = ? AND emoji = ?', [post, u.id, corpo.data.emoji]);
  else await getPool().query('INSERT INTO club_post_reactions (post_id, user_id, emoji) VALUES (?, ?, ?)', [post, u.id, corpo.data.emoji]);
  return c.json({ ok: true, ativa: !ja.length });
});

mural.post('/:id/mural/:post/comentarios', async (c) => {
  const u = c.get('usuario');
  const clube = idDe(c.req.param('id'));
  if (!clube || !(await papelDe(clube, u.id))) return c.json(semAcesso, 403);
  const post = idDe(c.req.param('post'));
  if (!(await postDe(clube, post))) return c.json({ erro: 'Publicação não encontrada.' }, 404);
  const corpo = z.object({ texto: z.string().trim().min(1).max(300) }).safeParse(await c.req.json().catch(() => null));
  if (!corpo.success) return c.json({ erro: 'Escreva de 1 a 300 caracteres.' }, 400);
  if (!permitir(`mural-com:${u.id}`, 40, 60 * 60_000)) return c.json({ erro: 'Muitos comentários seguidos. Tente de novo mais tarde.' }, 429);
  const [r] = await getPool().query<ResultSetHeader>('INSERT INTO club_post_comments (post_id, user_id, texto) VALUES (?, ?, ?)', [post, u.id, corpo.data.texto]);
  return c.json({ id: r.insertId }, 201);
});

mural.delete('/:id/mural/:post/comentarios/:cid', async (c) => {
  const u = c.get('usuario');
  const clube = idDe(c.req.param('id'));
  const papel = clube ? await papelDe(clube, u.id) : null;
  if (!papel) return c.json(semAcesso, 403);
  const post = idDe(c.req.param('post'));
  const cid = idDe(c.req.param('cid'));
  const [r] = await getPool().query<RowDataPacket[]>(
    'SELECT k.user_id FROM club_post_comments k JOIN club_posts p ON p.id = k.post_id WHERE k.id = ? AND k.post_id = ? AND p.club_id = ?',
    [cid, post, clube],
  );
  if (!r[0]) return c.json({ erro: 'Comentário não encontrado.' }, 404);
  if (Number(r[0].user_id) !== u.id && papel === 'membro') return c.json({ erro: 'Sem permissão.' }, 403);
  await getPool().query('DELETE FROM club_post_comments WHERE id = ?', [cid]);
  return c.json({ ok: true });
});
