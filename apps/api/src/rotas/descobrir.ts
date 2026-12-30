import { Hono } from 'hono';
import { z } from 'zod';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { cfg } from '../config.js';
import { getPool } from '../db.js';
import { permitir } from '../limite.js';
import { notificar } from '../notificacoes.js';
import { BuscaIndisponivel, buscarObras } from '../obras-busca.js';
import { CATEGORIAS_OBRA, assinarObra, chaveObra, lerReferencia, type CategoriaObra, type Obra } from '../obras-puro.js';
import { exigeLogin, type Usuario } from '../sessao.js';

const segredo = () => cfg.sessionSecret;

/** Rotas públicas: só a prévia (texto, sem capas, sem quem recomendou). */
export const descobrirPublico = new Hono();

descobrirPublico.get('/previa/:categoria', async (c) => {
  const cat = c.req.param('categoria') as CategoriaObra;
  if (!CATEGORIAS_OBRA.includes(cat)) return c.json({ erro: 'Categoria inválida.' }, 404);
  const [r] = await getPool().query<RowDataPacket[]>(
    `SELECT w.titulo, w.autor,
            (SELECT COUNT(*) FROM work_ups u WHERE u.work_id = w.id) AS ups,
            (SELECT COUNT(*) FROM work_comments k WHERE k.work_id = w.id AND k.oculto = 0) AS comentarios
       FROM works w WHERE w.categoria = ? AND w.oculta = 0
      ORDER BY ups DESC, w.id ASC LIMIT 3`,
    [cat],
  );
  c.header('Cache-Control', 'public, max-age=60');
  return c.json({ obras: r.map((x) => ({ titulo: x.titulo, autor: x.autor, ups: Number(x.ups), comentarios: Number(x.comentarios) })) });
});

export const descobrir = new Hono<{ Variables: { usuario: Usuario } }>();
descobrir.use('*', exigeLogin);

const catSchema = z.enum(CATEGORIAS_OBRA);

/** Busca na API gratuita da categoria. Devolve referências assinadas. */
descobrir.get('/buscar', async (c) => {
  const u = c.get('usuario');
  const cat = catSchema.safeParse(c.req.query('categoria'));
  const q = (c.req.query('q') ?? '').trim();
  if (!cat.success) return c.json({ erro: 'Categoria inválida.' }, 400);
  if (q.length < 2) return c.json({ erro: 'Digite pelo menos 2 letras.' }, 400);
  if (!permitir(`busca:${u.id}`, 30, 60_000)) return c.json({ erro: 'Calma, um instante.' }, 429);
  try {
    const obras = await buscarObras(cat.data, q);
    return c.json({ obras: obras.map((o) => ({ ...o, ref: assinarObra(o, segredo()) })) });
  } catch (e) {
    if (e instanceof BuscaIndisponivel) return c.json({ erro: e.message }, 503);
    return c.json({ erro: 'A busca não respondeu agora. Tente de novo em instantes.' }, 502);
  }
});

async function listar(cat: CategoriaObra, userId: number, apenasId?: number) {
  const [r] = await getPool().query<RowDataPacket[]>(
    `SELECT w.id, w.titulo, w.autor, w.ano, w.created_by,
            (SELECT COUNT(*) FROM work_ups u WHERE u.work_id = w.id) AS ups,
            (SELECT COUNT(*) FROM work_comments k WHERE k.work_id = w.id AND k.oculto = 0) AS comentarios,
            EXISTS(SELECT 1 FROM work_ups u WHERE u.work_id = w.id AND u.user_id = ?) AS eu_up,
            (SELECT texto FROM work_endorsements e WHERE e.work_id = w.id AND e.user_id = ?) AS meu_texto,
            EXISTS(SELECT 1 FROM work_endorsements e WHERE e.work_id = w.id AND e.user_id = ?) AS eu_recomendo,
            EXISTS(SELECT 1 FROM shelf_favorites f WHERE f.user_id = ? AND f.categoria = w.categoria AND f.chave = w.chave) AS eu_fav,
            (SELECT colecao FROM shelf_items si WHERE si.user_id = ? AND si.categoria = w.categoria AND si.chave = w.chave) AS minha_colecao,
            (SELECT display_name FROM users x WHERE x.id = w.created_by) AS quem
       FROM works w WHERE w.categoria = ? AND w.oculta = 0 ${apenasId ? 'AND w.id = ?' : ''}
      ORDER BY ups DESC, w.id DESC LIMIT 100`,
    apenasId ? [userId, userId, userId, userId, userId, cat, apenasId] : [userId, userId, userId, userId, userId, cat],
  );
  return r.map((x) => ({
    id: Number(x.id), titulo: x.titulo as string, autor: x.autor as string | null, ano: x.ano as number | null,
    ups: Number(x.ups), comentarios: Number(x.comentarios), euUp: Boolean(x.eu_up), euRecomendo: Boolean(x.eu_recomendo) || x.created_by === userId,
    euFavorito: Boolean(x.eu_fav), minhaColecao: (x.minha_colecao as string | null) ?? null,
    recomendadaPor: (x.quem as string | null) ?? null,
  }));
}

descobrir.get('/categoria/:categoria', async (c) => {
  const cat = catSchema.safeParse(c.req.param('categoria'));
  if (!cat.success) return c.json({ erro: 'Categoria inválida.' }, 404);
  return c.json({ obras: await listar(cat.data, c.get('usuario').id) });
});

/** Recomendar. Uma recomendação por obra: se já existe, devolve a existente. */
descobrir.post('/recomendar', async (c) => {
  const u = c.get('usuario');
  const corpo = z.object({ ref: z.string().min(10).max(2000) }).safeParse(await c.req.json().catch(() => null));
  if (!corpo.success) return c.json({ erro: 'Obra inválida.' }, 400);
  const o = lerReferencia(corpo.data.ref, segredo());
  if (!o) return c.json({ erro: 'Escolha a obra pela busca.' }, 400);
  if (!permitir(`recomendar:${u.id}`, 20, 3600_000)) return c.json({ erro: 'Muitas recomendações em pouco tempo. Tente mais tarde.' }, 429);
  const pool = getPool();
  const [ex] = await pool.query<RowDataPacket[]>('SELECT id, oculta FROM works WHERE categoria = ? AND (chave = ? OR (fonte = ? AND fonte_id = ?)) LIMIT 1', [o.categoria, chaveObra(o.titulo, o.autor), o.fonte, o.fonteId]);
  if (ex[0]) {
    if (ex[0].oculta) return c.json({ erro: 'Esta obra não está disponível para recomendação.' }, 409);
    return c.json({ existente: true, id: Number(ex[0].id) });
  }
  try {
    const [ins] = await pool.query<ResultSetHeader>(
      'INSERT INTO works (categoria, fonte, fonte_id, chave, titulo, autor, ano, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [o.categoria, o.fonte, o.fonteId, chaveObra(o.titulo, o.autor), o.titulo, o.autor, o.ano, u.id],
    );
    return c.json({ existente: false, id: ins.insertId }, 201);
  } catch (e: any) {
    if (e?.code === 'ER_DUP_ENTRY') {
      const [d] = await pool.query<RowDataPacket[]>('SELECT id FROM works WHERE categoria = ? AND chave = ?', [o.categoria, chaveObra(o.titulo, o.autor)]);
      return c.json({ existente: true, id: Number(d[0]?.id) });
    }
    throw e;
  }
});

async function obraVisivel(id: number) {
  const [r] = await getPool().query<RowDataPacket[]>('SELECT id, titulo, created_by FROM works WHERE id = ? AND oculta = 0', [id]);
  return r[0] ?? null;
}

descobrir.post('/obras/:id{[0-9]+}/up', async (c) => {
  const u = c.get('usuario');
  const id = Number(c.req.param('id'));
  if (!(await obraVisivel(id))) return c.json({ erro: 'Obra não encontrada.' }, 404);
  const pool = getPool();
  const [ins] = await pool.query<ResultSetHeader>('INSERT IGNORE INTO work_ups (work_id, user_id) VALUES (?, ?)', [id, u.id]);
  if (ins.affectedRows === 0) await pool.query('DELETE FROM work_ups WHERE work_id = ? AND user_id = ?', [id, u.id]); // alterna
  const [n] = await pool.query<RowDataPacket[]>('SELECT COUNT(*) AS n FROM work_ups WHERE work_id = ?', [id]);
  return c.json({ euUp: ins.affectedRows > 0, ups: Number(n[0]?.n ?? 0) });
});

/** "Eu também recomendo porque…" (texto opcional). */
descobrir.put('/obras/:id{[0-9]+}/recomendo', async (c) => {
  const u = c.get('usuario');
  const id = Number(c.req.param('id'));
  const corpo = z.object({ texto: z.string().trim().max(500).optional() }).safeParse(await c.req.json().catch(() => ({})));
  if (!corpo.success) return c.json({ erro: 'Texto muito longo (máx. 500).' }, 400);
  if (!(await obraVisivel(id))) return c.json({ erro: 'Obra não encontrada.' }, 404);
  await getPool().query(
    'INSERT INTO work_endorsements (work_id, user_id, texto) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE texto = VALUES(texto)',
    [id, u.id, corpo.data.texto || null],
  );
  return c.json({ ok: true });
});

descobrir.delete('/obras/:id{[0-9]+}/recomendo', async (c) => {
  await getPool().query('DELETE FROM work_endorsements WHERE work_id = ? AND user_id = ?', [Number(c.req.param('id')), c.get('usuario').id]);
  return c.json({ ok: true });
});

/** Detalhe: quem recomenda (para membros) e comentários. */
descobrir.get('/obras/:id{[0-9]+}', async (c) => {
  const u = c.get('usuario');
  const id = Number(c.req.param('id'));
  const w = await obraVisivel(id);
  if (!w) return c.json({ erro: 'Obra não encontrada.' }, 404);
  const [cat] = await getPool().query<RowDataPacket[]>('SELECT categoria FROM works WHERE id = ?', [id]);
  const [obra] = await listar(cat[0]!.categoria as CategoriaObra, u.id, id);
  const [end] = await getPool().query<RowDataPacket[]>(
    'SELECT x.display_name AS nome, e.texto FROM work_endorsements e JOIN users x ON x.id = e.user_id WHERE e.work_id = ? ORDER BY e.created_at', [id]);
  const [com] = await getPool().query<RowDataPacket[]>(
    'SELECT k.id, k.texto, k.created_at, k.user_id, x.display_name AS nome FROM work_comments k JOIN users x ON x.id = k.user_id WHERE k.work_id = ? AND k.oculto = 0 ORDER BY k.id', [id]);
  return c.json({
    obra,
    recomendacoes: end.map((e) => ({ nome: e.nome, texto: e.texto })),
    comentarios: com.map((k) => ({ id: Number(k.id), nome: k.nome, texto: k.texto, em: new Date(k.created_at).toISOString(), meu: Number(k.user_id) === u.id })),
  });
});

descobrir.post('/obras/:id{[0-9]+}/comentarios', async (c) => {
  const u = c.get('usuario');
  const id = Number(c.req.param('id'));
  const corpo = z.object({ texto: z.string().trim().min(1, 'Escreva algo.').max(600, 'Máximo de 600 caracteres.') }).safeParse(await c.req.json().catch(() => null));
  if (!corpo.success) return c.json({ erro: corpo.error.issues[0]?.message ?? 'Comentário inválido.' }, 400);
  const w = await obraVisivel(id);
  if (!w) return c.json({ erro: 'Obra não encontrada.' }, 404);
  if (!permitir(`comentar:${u.id}`, 20, 600_000)) return c.json({ erro: 'Calma, um instante.' }, 429);
  const [ins] = await getPool().query<ResultSetHeader>('INSERT INTO work_comments (work_id, user_id, texto) VALUES (?, ?, ?)', [id, u.id, corpo.data.texto]);
  if (w.created_by && Number(w.created_by) !== u.id) await notificar(Number(w.created_by), 'comentario_obra', 'Comentaram na sua recomendação', `${u.nome} comentou em "${w.titulo}".`, '/descobrir');
  return c.json({ id: ins.insertId }, 201);
});

descobrir.delete('/comentarios/:id{[0-9]+}', async (c) => {
  const u = c.get('usuario');
  const [d] = await getPool().query<ResultSetHeader>('DELETE FROM work_comments WHERE id = ? AND user_id = ?', [Number(c.req.param('id')), u.id]);
  return d.affectedRows ? c.json({ ok: true }) : c.json({ erro: 'Comentário não encontrado.' }, 404);
});

/** "Não encontrou o que procurava?" */
descobrir.post('/pedidos', async (c) => {
  const u = c.get('usuario');
  const corpo = z.object({ categoria: catSchema, texto: z.string().trim().min(3, 'Descreva a obra.').max(300) }).safeParse(await c.req.json().catch(() => null));
  if (!corpo.success) return c.json({ erro: corpo.error.issues[0]?.message ?? 'Pedido inválido.' }, 400);
  if (!permitir(`pedido-obra:${u.id}`, 10, 3600_000)) return c.json({ erro: 'Muitos pedidos em pouco tempo.' }, 429);
  await getPool().query('INSERT INTO work_requests (user_id, categoria, texto) VALUES (?, ?, ?)', [u.id, corpo.data.categoria, corpo.data.texto]);
  return c.json({ ok: true }, 201);
});
