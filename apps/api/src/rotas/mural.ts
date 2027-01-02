import { Hono } from 'hono';
import { z } from 'zod';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { cfg } from '../config.js';
import { getPool } from '../db.js';
import { permitir } from '../limite.js';
import { exigeLogin, type Usuario } from '../sessao.js';

/** Mural do clube: só participantes leem e escrevem. */
export const mural = new Hono<{ Variables: { usuario: Usuario } }>();
mural.use('*', exigeLogin);

const EMOJIS = ['❤️', '😢', '🎉'];

interface Acesso {
  clube: number | null; // clube comum
  escopo: string | null; // 'ano' (clube oficial), 'g-frequencia' ou 'g-livros' (rankings globais)
  papel: 'admin' | 'coadmin' | 'membro';
}
const ESCOPOS = ['ano', 'g-frequencia', 'g-livros'];
const idDe = (v: string) => (/^\d{1,18}$/.test(v) ? Number(v) : 0);
const semAcesso = { erro: 'Só quem participa do clube vê o mural.' };

/** Quem pode usar o mural: participantes do clube (ou do clube oficial / do ranking global). A administração do site modera tudo. */
async function acessoDe(id: string, u: Usuario): Promise<Acesso | null> {
  if (ESCOPOS.includes(id)) {
    let participa = false;
    if (id === 'ano') {
      const [r] = await getPool().query<RowDataPacket[]>('SELECT 1 FROM year_club_members WHERE ano = ? AND user_id = ?', [cfg.anoClubeOficial, u.id]);
      participa = r.length > 0;
    } else {
      const col = id === 'g-frequencia' ? 'frequencia' : 'livros';
      const [r] = await getPool().query<RowDataPacket[]>(`SELECT ${col} AS v FROM ranking_optin WHERE user_id = ?`, [u.id]);
      participa = Boolean(r[0]?.v);
    }
    if (!participa && u.papel !== 'admin') return null;
    return { clube: null, escopo: id, papel: u.papel === 'admin' ? 'admin' : 'membro' };
  }
  const clube = idDe(id);
  if (!clube) return null;
  const [r] = await getPool().query<RowDataPacket[]>('SELECT papel FROM club_members WHERE club_id = ? AND user_id = ?', [clube, u.id]);
  return r[0] ? { clube, escopo: null, papel: r[0].papel as Acesso['papel'] } : null;
}
/** Condição SQL e valor que identificam o mural. */
const ondeDe = (a: Acesso, alias = '') => ({ sql: a.clube ? `${alias}club_id = ?` : `${alias}escopo = ?`, val: (a.clube ?? a.escopo) as number | string });

mural.get('/:id/mural', async (c) => {
  const u = c.get('usuario');
  const a = await acessoDe(c.req.param('id'), u);
  if (!a) return c.json(semAcesso, 403);
  const onde = ondeDe(a, 'p.');
  const [posts] = await getPool().query<RowDataPacket[]>(
    `SELECT p.id, p.user_id, p.texto, p.created_at, us.display_name AS nome, us.username
       FROM club_posts p JOIN users us ON us.id = p.user_id WHERE ${onde.sql} ORDER BY p.id DESC LIMIT 50`,
    [onde.val],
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
  const a = await acessoDe(c.req.param('id'), u);
  if (!a) return c.json(semAcesso, 403);
  const corpo = z.object({ texto: z.string().trim().min(1).max(500) }).safeParse(await c.req.json().catch(() => null));
  if (!corpo.success) return c.json({ erro: 'Escreva de 1 a 500 caracteres.' }, 400);
  if (!permitir(`mural:${u.id}`, 20, 60 * 60_000)) return c.json({ erro: 'Muitas publicações seguidas. Tente de novo mais tarde.' }, 429);
  const [r] = await getPool().query<ResultSetHeader>('INSERT INTO club_posts (club_id, escopo, user_id, texto) VALUES (?, ?, ?, ?)', [a.clube, a.escopo, u.id, corpo.data.texto]);
  return c.json({ id: r.insertId }, 201);
});

async function postDe(a: Acesso, post: number): Promise<{ user_id: number } | null> {
  const onde = ondeDe(a);
  const [r] = await getPool().query<RowDataPacket[]>(`SELECT user_id FROM club_posts WHERE id = ? AND ${onde.sql}`, [post, onde.val]);
  return r[0] ? { user_id: Number(r[0].user_id) } : null;
}

mural.delete('/:id/mural/:post', async (c) => {
  const u = c.get('usuario');
  const a = await acessoDe(c.req.param('id'), u);
  if (!a) return c.json(semAcesso, 403);
  const post = idDe(c.req.param('post'));
  const p = await postDe(a, post);
  if (!p) return c.json({ erro: 'Publicação não encontrada.' }, 404);
  if (p.user_id !== u.id && a.papel === 'membro') return c.json({ erro: 'Sem permissão.' }, 403);
  await getPool().query('DELETE FROM club_posts WHERE id = ?', [post]);
  return c.json({ ok: true });
});

mural.put('/:id/mural/:post/reacao', async (c) => {
  const u = c.get('usuario');
  const a = await acessoDe(c.req.param('id'), u);
  if (!a) return c.json(semAcesso, 403);
  const post = idDe(c.req.param('post'));
  if (!(await postDe(a, post))) return c.json({ erro: 'Publicação não encontrada.' }, 404);
  const corpo = z.object({ emoji: z.enum(['❤️', '😢', '🎉']) }).safeParse(await c.req.json().catch(() => null));
  if (!corpo.success) return c.json({ erro: 'Reação inválida.' }, 400);
  const [ja] = await getPool().query<RowDataPacket[]>('SELECT 1 FROM club_post_reactions WHERE post_id = ? AND user_id = ? AND emoji = ?', [post, u.id, corpo.data.emoji]);
  if (ja.length) await getPool().query('DELETE FROM club_post_reactions WHERE post_id = ? AND user_id = ? AND emoji = ?', [post, u.id, corpo.data.emoji]);
  else await getPool().query('INSERT INTO club_post_reactions (post_id, user_id, emoji) VALUES (?, ?, ?)', [post, u.id, corpo.data.emoji]);
  return c.json({ ok: true, ativa: !ja.length });
});

mural.post('/:id/mural/:post/comentarios', async (c) => {
  const u = c.get('usuario');
  const a = await acessoDe(c.req.param('id'), u);
  if (!a) return c.json(semAcesso, 403);
  const post = idDe(c.req.param('post'));
  if (!(await postDe(a, post))) return c.json({ erro: 'Publicação não encontrada.' }, 404);
  const corpo = z.object({ texto: z.string().trim().min(1).max(300) }).safeParse(await c.req.json().catch(() => null));
  if (!corpo.success) return c.json({ erro: 'Escreva de 1 a 300 caracteres.' }, 400);
  if (!permitir(`mural-com:${u.id}`, 40, 60 * 60_000)) return c.json({ erro: 'Muitos comentários seguidos. Tente de novo mais tarde.' }, 429);
  const [r] = await getPool().query<ResultSetHeader>('INSERT INTO club_post_comments (post_id, user_id, texto) VALUES (?, ?, ?)', [post, u.id, corpo.data.texto]);
  return c.json({ id: r.insertId }, 201);
});

mural.delete('/:id/mural/:post/comentarios/:cid', async (c) => {
  const u = c.get('usuario');
  const a = await acessoDe(c.req.param('id'), u);
  if (!a) return c.json(semAcesso, 403);
  const post = idDe(c.req.param('post'));
  const cid = idDe(c.req.param('cid'));
  if (!(await postDe(a, post))) return c.json({ erro: 'Comentário não encontrado.' }, 404);
  const [r] = await getPool().query<RowDataPacket[]>('SELECT user_id FROM club_post_comments WHERE id = ? AND post_id = ?', [cid, post]);
  if (!r[0]) return c.json({ erro: 'Comentário não encontrado.' }, 404);
  if (Number(r[0].user_id) !== u.id && a.papel === 'membro') return c.json({ erro: 'Sem permissão.' }, 403);
  await getPool().query('DELETE FROM club_post_comments WHERE id = ?', [cid]);
  return c.json({ ok: true });
});
