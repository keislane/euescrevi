import { Hono } from 'hono';
import { z } from 'zod';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { somarDias, diasEntre, sucessor } from '../clube.js';
import { carregarClube, clubesDaPessoa, livrosDoClube, membrosDoClube, rankingDoClube, type Clube } from '../clubes-db.js';
import { cfg } from '../config.js';
import { coresPorUsername } from '../cores.js';
import { sha256, tokenAleatorio } from '../crypto.js';
import { getPool } from '../db.js';
import { dataValida, hojeBrasilia } from '../idade.js';
import { permitir } from '../limite.js';
import { log } from '../log.js';
import { notificar } from '../notificacoes.js';
import { exigeLogin, ipDe, type Usuario } from '../sessao.js';

export const grupos = new Hono<{ Variables: { usuario: Usuario } }>();
grupos.use('*', exigeLogin);

const COTA_CODIGOS_POR_PESSOA = 10;
const MAX_COADMINS = 2;
const MSG_NEUTRA = 'Se o usuário existir, o convite foi enviado.';
const naoEncontrado = { erro: 'Clube não encontrado.' };

async function papelDe(clubId: number, userId: number): Promise<'admin' | 'coadmin' | 'membro' | null> {
  const [r] = await getPool().query<RowDataPacket[]>('SELECT papel FROM club_members WHERE club_id = ? AND user_id = ?', [clubId, userId]);
  return (r[0]?.papel as 'admin' | 'coadmin' | 'membro' | undefined) ?? null;
}

const ehGestor = (p: string | null) => p === 'admin' || p === 'coadmin';

type Conexao = Pick<import('mysql2/promise').PoolConnection, 'query'>;

/** Quando alguém entra no clube por qualquer caminho, pedidos e convites diretos pendentes dessa pessoa deixam de valer. */
async function resolverPendencias(conn: Conexao, clubId: number, userId: number): Promise<void> {
  await conn.query("UPDATE club_requests SET status = 'aceito' WHERE club_id = ? AND user_id = ? AND status = 'pendente'", [clubId, userId]);
  await conn.query("UPDATE club_invites SET status = 'usado', used_by = ? WHERE club_id = ? AND invitee_id = ? AND kind = 'direto' AND status = 'pendente'", [userId, clubId, userId]);
}


// ---------- Criar ----------
const criarSchema = z
  .object({
    nome: z.string().trim().min(2, 'Dê um nome ao clube.').max(60, 'O nome pode ter até 60 caracteres.'),
    descricao: z.string().trim().max(500, 'A descrição pode ter até 500 caracteres.').default(''),
    privacidade: z.enum(['publico', 'privado']),
    tipo: z.enum(['frequencia', 'livros']),
    inicio: z.string().optional(), // frequência
    fim: z.string().optional(), // frequência
    dias: z.number().int().min(1).max(730).optional(), // livros
    livro: z.number().int().positive().optional(),
    livros: z.array(z.number().int().positive()).min(1).max(4).optional(), // até 4 livros (ex.: os Evangelhos)
    lista: z.enum(['protestante', 'catolica']).optional(),
    cor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  })
  .strict();

grupos.post('/', async (c) => {
  const u = c.get('usuario');
  const r = criarSchema.safeParse(await c.req.json().catch(() => null));
  if (!r.success) return c.json({ erro: r.error.issues[0]?.message ?? 'Dados inválidos.' }, 400);
  if (!permitir(`clube-criar:${u.id}`, 10, 60 * 60_000)) return c.json({ erro: 'Muitos clubes criados em pouco tempo.' }, 429);
  const d = r.data;
  const hoje = hojeBrasilia();
  let inicio = hoje;
  let fim = hoje;
  let lista: string | null = null;
  let livro: number | null = null;
  let livrosEscolhidos: number[] = [];

  if (d.tipo === 'frequencia') {
    if (!d.inicio || !d.fim || !dataValida(d.inicio) || !dataValida(d.fim)) return c.json({ erro: 'Informe as datas de início e fim.' }, 400);
    if (d.inicio < hoje) return c.json({ erro: 'O início deve ser hoje ou uma data futura.' }, 400);
    if (d.fim < d.inicio) return c.json({ erro: 'O fim não pode ser antes do início.' }, 400);
    if (diasEntre(d.inicio, d.fim) > 730) return c.json({ erro: 'O período pode ter até 730 dias.' }, 400);
    inicio = d.inicio;
    fim = d.fim;
  } else {
    const escolhidos = [...new Set(d.livros ?? (d.livro ? [d.livro] : []))];
    if (escolhidos.length === 0 || !d.dias) return c.json({ erro: 'Escolha o livro e a duração em dias.' }, 400);
    lista = d.lista ?? u.lista;
    const [ok] = await getPool().query<RowDataPacket[]>('SELECT book_id FROM bible_book_lists WHERE lista = ? AND book_id IN (?)', [lista, escolhidos]);
    if (ok.length !== escolhidos.length) return c.json({ erro: 'Livro inválido para essa lista.' }, 400);
    livro = escolhidos[0]!;
    livrosEscolhidos = escolhidos;
    fim = somarDias(hoje, d.dias - 1);
  }

  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    const [ins] = await conn.query<ResultSetHeader>(
      'INSERT INTO clubs (nome, descricao, tipo, privacidade, lista, book_id, inicio, fim, created_by, cor) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [d.nome, d.descricao, d.tipo, d.privacidade, lista, livro, inicio, fim, u.id, d.cor ?? null],
    );
    for (const [i, b] of livrosEscolhidos.entries()) await conn.query('INSERT INTO club_books (club_id, book_id, ordem) VALUES (?, ?, ?)', [ins.insertId, b, i]);
    await conn.query("INSERT INTO club_members (club_id, user_id, papel, joined_on) VALUES (?, ?, 'admin', ?)", [ins.insertId, u.id, hoje]);
    await conn.commit();
    return c.json({ id: ins.insertId }, 201);
  } catch (e) {
    await conn.rollback().catch(() => undefined);
    log.erro('Falha ao criar clube', e);
    return c.json({ erro: 'Não foi possível criar o clube agora.' }, 500);
  } finally {
    conn.release();
  }
});

// ---------- Listas ----------
grupos.get('/meus', async (c) => {
  const u = c.get('usuario');
  const todos = await clubesDaPessoa(u.id);
  // Quantas pessoas e as iniciais das três primeiras, para o cartão do clube.
  const ids = todos.map((x) => x.id);
  const [ms] = ids.length
    ? await getPool().query<RowDataPacket[]>('SELECT m.club_id, LEFT(us.display_name, 1) AS ini, us.cor_perfil AS cor FROM club_members m JOIN users us ON us.id = m.user_id WHERE m.club_id IN (?) ORDER BY m.joined_at', [ids])
    : [[] as RowDataPacket[]];
  const comResumo = todos.map((x) => {
    const mm = ms.filter((r) => Number(r.club_id) === x.id);
    return { ...x, membros: mm.length, iniciais: mm.slice(0, 3).map((r) => String(r.ini).toUpperCase()), cores: mm.slice(0, 3).map((r) => (r.cor as string | null) ?? null) };
  });
  return c.json({ ativos: comResumo.filter((x) => x.status === 'ativo'), encerrados: comResumo.filter((x) => x.status === 'encerrado') });
});

/** Clubes públicos ativos dos quais a pessoa ainda não participa. Privados nunca aparecem aqui. */
grupos.get('/descobrir', async (c) => {
  const u = c.get('usuario');
  const [r] = await getPool().query<RowDataPacket[]>(
    `SELECT c.id, c.nome, c.descricao, c.tipo, c.cor, DATE_FORMAT(c.inicio, '%Y-%m-%d') AS inicio, DATE_FORMAT(c.fim, '%Y-%m-%d') AS fim,
            (SELECT COUNT(*) FROM club_members m WHERE m.club_id = c.id) AS membros
       FROM clubs c
      WHERE c.status = 'ativo' AND c.privacidade = 'publico'
        AND NOT EXISTS (SELECT 1 FROM club_members m WHERE m.club_id = c.id AND m.user_id = ?)
      ORDER BY c.id DESC LIMIT 100`,
    [u.id],
  );
  const ids = r.map((x) => Number(x.id));
  const [ms] = ids.length
    ? await getPool().query<RowDataPacket[]>('SELECT m.club_id, LEFT(us.display_name, 1) AS ini, us.cor_perfil AS cor FROM club_members m JOIN users us ON us.id = m.user_id WHERE m.club_id IN (?) ORDER BY m.joined_at', [ids])
    : [[] as RowDataPacket[]];
  return c.json({
    clubes: r.map((x) => {
      const mm = ms.filter((y) => Number(y.club_id) === Number(x.id));
      return { id: Number(x.id), nome: x.nome, descricao: x.descricao, tipo: x.tipo, privacidade: 'publico', cor: (x.cor as string | null) ?? null, inicio: x.inicio, fim: x.fim, membros: Number(x.membros), iniciais: mm.slice(0, 3).map((y) => String(y.ini).toUpperCase()), cores: mm.slice(0, 3).map((y) => (y.cor as string | null) ?? null) };
    }),
  });
});

// ---------- Entrar por código ----------
grupos.post('/entrar', async (c) => {
  const u = c.get('usuario');
  const corpo = z.object({ codigo: z.string().trim().min(8).max(100) }).safeParse(await c.req.json().catch(() => null));
  if (!corpo.success) return c.json({ erro: 'Código inválido.' }, 400);
  if (!permitir(`clube-codigo:${u.id}`, 10, 15 * 60_000) || !permitir(`clube-codigo-ip:${ipDe(c)}`, 30, 15 * 60_000)) {
    return c.json({ erro: 'Muitas tentativas. Tente de novo em alguns minutos.' }, 429);
  }
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    const [linhas] = await conn.query<RowDataPacket[]>(
      "SELECT id, club_id, status, expires_at FROM club_invites WHERE code_hash = ? AND kind = 'codigo' FOR UPDATE",
      [sha256(corpo.data.codigo)],
    );
    const inv = linhas[0];
    const clube = inv ? await carregarClube(Number(inv.club_id)) : null;
    if (!inv || inv.status !== 'pendente' || new Date(inv.expires_at).getTime() < Date.now() || !clube || clube.status !== 'ativo') {
      await conn.rollback();
      return c.json({ erro: 'Código inválido, usado ou expirado.' }, 400);
    }
    if (await papelDe(clube.id, u.id)) {
      await conn.rollback();
      return c.json({ erro: 'Você já participa desse clube.' }, 409);
    }
    await conn.query("INSERT INTO club_members (club_id, user_id, papel, joined_on) VALUES (?, ?, 'membro', ?)", [clube.id, u.id, hojeBrasilia()]);
    await conn.query("UPDATE club_invites SET status = 'usado', used_by = ? WHERE id = ?", [u.id, inv.id]);
    await resolverPendencias(conn, clube.id, u.id);
    await conn.commit();
    return c.json({ id: clube.id, nome: clube.nome });
  } catch (e) {
    await conn.rollback().catch(() => undefined);
    log.erro('Falha ao entrar por código', e);
    return c.json({ erro: 'Não foi possível entrar agora.' }, 500);
  } finally {
    conn.release();
  }
});

// ---------- Convites diretos recebidos ----------
grupos.get('/convites-recebidos', async (c) => {
  const u = c.get('usuario');
  const [r] = await getPool().query<RowDataPacket[]>(
    `SELECT i.id, i.club_id, c.nome, c.tipo FROM club_invites i JOIN clubs c ON c.id = i.club_id
      WHERE i.invitee_id = ? AND i.kind = 'direto' AND i.status = 'pendente' AND i.expires_at > ? AND c.status = 'ativo'`,
    [u.id, new Date()],
  );
  return c.json({ convites: r.map((x) => ({ id: Number(x.id), clube: Number(x.club_id), nome: x.nome, tipo: x.tipo })) });
});

async function responderConvite(userId: number, conviteId: number, aceitar: boolean): Promise<{ status: number; corpo: object }> {
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    const [linhas] = await conn.query<RowDataPacket[]>(
      "SELECT id, club_id, status, expires_at FROM club_invites WHERE id = ? AND invitee_id = ? AND kind = 'direto' FOR UPDATE",
      [conviteId, userId],
    );
    const inv = linhas[0];
    const clube = inv ? await carregarClube(Number(inv.club_id)) : null;
    if (!inv || inv.status !== 'pendente' || new Date(inv.expires_at).getTime() < Date.now() || !clube || clube.status !== 'ativo') {
      await conn.rollback();
      return { status: 404, corpo: { erro: 'Convite não encontrado ou expirado.' } };
    }
    if (aceitar) {
      await conn.query("INSERT IGNORE INTO club_members (club_id, user_id, papel, joined_on) VALUES (?, ?, 'membro', ?)", [clube.id, userId, hojeBrasilia()]);
      await conn.query("UPDATE club_invites SET status = 'usado', used_by = ? WHERE id = ?", [userId, inv.id]);
      await resolverPendencias(conn, clube.id, userId);
    } else {
      await conn.query("UPDATE club_invites SET status = 'recusado' WHERE id = ?", [inv.id]);
    }
    await conn.commit();
    return { status: 200, corpo: { ok: true, clube: clube.id } };
  } catch (e) {
    await conn.rollback().catch(() => undefined);
    log.erro('Falha ao responder convite de clube', e);
    return { status: 500, corpo: { erro: 'Não foi possível responder agora.' } };
  } finally {
    conn.release();
  }
}

grupos.post('/convites-recebidos/:id{[0-9]+}/aceitar', async (c) => {
  const r = await responderConvite(c.get('usuario').id, Number(c.req.param('id')), true);
  return c.json(r.corpo, r.status as 200);
});
grupos.post('/convites-recebidos/:id{[0-9]+}/recusar', async (c) => {
  const r = await responderConvite(c.get('usuario').id, Number(c.req.param('id')), false);
  return c.json(r.corpo, r.status as 200);
});

// ---------- Um clube ----------
grupos.get('/:id{[0-9]+}', async (c) => {
  const u = c.get('usuario');
  const clube = await carregarClube(Number(c.req.param('id')));
  if (!clube) return c.json(naoEncontrado, 404);
  const papel = await papelDe(clube.id, u.id);
  // Clube privado não existe para quem não é membro (nem convidado diretamente).
  if (clube.privacidade === 'privado' && !papel) return c.json(naoEncontrado, 404);

  let ranking: Array<{ posicao: number; nome: string; username: string; valor: number; concluiuEm: string | null; eu: boolean; cor?: string | null }>;
  if (clube.status === 'encerrado') {
    const [r] = await getPool().query<RowDataPacket[]>(
      `SELECT x.user_id, x.posicao, x.valor, DATE_FORMAT(x.concluiu_em, '%Y-%m-%d') AS concluiu, u.display_name, u.username
         FROM club_results x JOIN users u ON u.id = x.user_id WHERE x.club_id = ? ORDER BY x.posicao, u.display_name`,
      [clube.id],
    );
    ranking = r.map((x) => ({ posicao: Number(x.posicao), nome: x.display_name, username: x.username, valor: Number(x.valor), concluiuEm: x.concluiu, eu: Number(x.user_id) === u.id }));
  } else {
    ranking = (await rankingDoClube(clube)).map((x) => ({ posicao: x.posicao, nome: x.item.nome, username: x.item.username, valor: x.item.valor, concluiuEm: x.item.concluiuEm, eu: x.item.id === u.id }));
  }

  const coresR = await coresPorUsername(ranking.map((x) => x.username));
  ranking = ranking.map((x) => ({ ...x, cor: coresR.get(x.username) ?? null }));

  let pendencias = 0;
  if (ehGestor(papel)) {
    const [p] = await getPool().query<RowDataPacket[]>("SELECT COUNT(*) AS n FROM club_requests q WHERE q.club_id = ? AND q.status = 'pendente' AND NOT EXISTS (SELECT 1 FROM club_members m WHERE m.club_id = q.club_id AND m.user_id = q.user_id)", [clube.id]);
    pendencias = Number(p[0]?.n ?? 0);
  }
  const [pedido] = papel
    ? [[] as RowDataPacket[]]
    : await getPool().query<RowDataPacket[]>("SELECT 1 FROM club_requests WHERE club_id = ? AND user_id = ? AND status = 'pendente'", [clube.id, u.id]);
  const livros = clube.tipo === 'livros' ? await livrosDoClube(clube) : [];
  const hoje = hojeBrasilia();
  return c.json({
    clube: { ...clube, livros, livroNome: livros.length ? livros.map((l) => l.nome).join(', ') : null, capitulos: livros.length ? livros.reduce((s, l) => s + l.capitulos, 0) : null, comecou: clube.inicio <= hoje },
    meuPapel: papel,
    pedidoPendente: pedido.length > 0,
    pendencias,
    participantes: ranking.length,
    ranking: ranking.slice(0, 200),
  });
});

grupos.get('/:id{[0-9]+}/membros', async (c) => {
  const u = c.get('usuario');
  const id = Number(c.req.param('id'));
  const papel = await papelDe(id, u.id);
  if (!papel) return c.json(naoEncontrado, 404);
  return c.json({ membros: (await membrosDoClube(id)).map(({ id: uid, nome, username, papel: p }) => ({ id: uid, nome, username, papel: p })) });
});

// ---------- Pedido de participação (clube público) ----------
grupos.post('/:id{[0-9]+}/solicitar', async (c) => {
  const u = c.get('usuario');
  const clube = await carregarClube(Number(c.req.param('id')));
  if (!clube || clube.privacidade !== 'publico' || clube.status !== 'ativo') return c.json(naoEncontrado, 404);
  if (await papelDe(clube.id, u.id)) return c.json({ erro: 'Você já participa desse clube.' }, 409);
  const [antes] = await getPool().query<RowDataPacket[]>("SELECT status FROM club_requests WHERE club_id = ? AND user_id = ?", [clube.id, u.id]);
  if (antes[0]?.status === 'pendente') return c.json({ ok: true });
  await getPool().query(
    `INSERT INTO club_requests (club_id, user_id, status) VALUES (?, ?, 'pendente')
     ON DUPLICATE KEY UPDATE status = 'pendente', created_at = CURRENT_TIMESTAMP(3)`,
    [clube.id, u.id],
  );
  const gestores = (await membrosDoClube(clube.id)).filter((m) => ehGestor(m.papel));
  for (const g of gestores) await notificar(g.id, 'clube_pedido', `Alguém quer entrar no clube "${clube.nome}"`, `${u.nome} pediu para participar.`, `/clubes/${clube.id}`);
  return c.json({ ok: true });
});

grupos.get('/:id{[0-9]+}/pedidos', async (c) => {
  const u = c.get('usuario');
  const id = Number(c.req.param('id'));
  if (!ehGestor(await papelDe(id, u.id))) return c.json({ erro: 'Sem permissão.' }, 403);
  const [r] = await getPool().query<RowDataPacket[]>(
    `SELECT u.id, u.username, u.display_name FROM club_requests q JOIN users u ON u.id = q.user_id AND u.status = 'ativo'
      WHERE q.club_id = ? AND q.status = 'pendente'
        AND NOT EXISTS (SELECT 1 FROM club_members m WHERE m.club_id = q.club_id AND m.user_id = q.user_id)
      ORDER BY q.created_at`,
    [id],
  );
  return c.json({ pedidos: r.map((x) => ({ id: Number(x.id), nome: x.display_name, username: x.username })) });
});

async function decidirPedido(clubId: number, gestor: Usuario, userId: number, aceitar: boolean) {
  const clube = await carregarClube(clubId);
  if (!clube || clube.status !== 'ativo') return { status: 404, corpo: naoEncontrado };
  if (!ehGestor(await papelDe(clubId, gestor.id))) return { status: 403, corpo: { erro: 'Sem permissão.' } };
  const [r] = await getPool().query<ResultSetHeader>("UPDATE club_requests SET status = ? WHERE club_id = ? AND user_id = ? AND status = 'pendente'", [aceitar ? 'aceito' : 'recusado', clubId, userId]);
  if (r.affectedRows === 0) return { status: 404, corpo: { erro: 'Pedido não encontrado.' } };
  if (aceitar) {
    await getPool().query("INSERT IGNORE INTO club_members (club_id, user_id, papel, joined_on) VALUES (?, ?, 'membro', ?)", [clubId, userId, hojeBrasilia()]);
    await resolverPendencias(getPool(), clubId, userId);
    await notificar(userId, 'clube_aceito', `Você entrou no clube "${clube.nome}"`, 'Seja bem-vinda! Boas leituras.', `/clubes/${clubId}`);
  } else {
    await notificar(userId, 'clube_recusado', `Sobre o clube "${clube.nome}"`, 'Desta vez o seu pedido não foi aceito.', null);
  }
  return { status: 200, corpo: { ok: true } };
}

grupos.post('/:id{[0-9]+}/pedidos/:uid{[0-9]+}/aceitar', async (c) => {
  const r = await decidirPedido(Number(c.req.param('id')), c.get('usuario'), Number(c.req.param('uid')), true);
  return c.json(r.corpo, r.status as 200);
});
grupos.post('/:id{[0-9]+}/pedidos/:uid{[0-9]+}/recusar', async (c) => {
  const r = await decidirPedido(Number(c.req.param('id')), c.get('usuario'), Number(c.req.param('uid')), false);
  return c.json(r.corpo, r.status as 200);
});

// ---------- Códigos de convite ----------
grupos.post('/:id{[0-9]+}/codigos', async (c) => {
  const u = c.get('usuario');
  const clube = await carregarClube(Number(c.req.param('id')));
  if (!clube || clube.status !== 'ativo') return c.json(naoEncontrado, 404);
  if (!(await papelDe(clube.id, u.id))) return c.json(naoEncontrado, 404);
  const [n] = await getPool().query<RowDataPacket[]>(
    "SELECT COUNT(*) AS n FROM club_invites WHERE club_id = ? AND created_by = ? AND kind = 'codigo' AND status = 'pendente' AND expires_at > ?",
    [clube.id, u.id, new Date()],
  );
  if (Number(n[0]?.n ?? 0) >= COTA_CODIGOS_POR_PESSOA) return c.json({ erro: 'Você já tem muitos códigos pendentes. Revogue algum ou espere vencerem.' }, 409);
  const codigo = tokenAleatorio(12);
  const expira = new Date(Date.now() + cfg.conviteDias * 86_400_000);
  const [ins] = await getPool().query<ResultSetHeader>(
    "INSERT INTO club_invites (club_id, kind, code_hash, created_by, expires_at) VALUES (?, 'codigo', ?, ?, ?)",
    [clube.id, sha256(codigo), u.id, expira],
  );
  return c.json({ id: ins.insertId, codigo, link: `${cfg.appUrl}/?clube=${codigo}`, expiraEm: expira }, 201);
});

grupos.post('/:id{[0-9]+}/codigos/:cid{[0-9]+}/revogar', async (c) => {
  const u = c.get('usuario');
  const clubId = Number(c.req.param('id'));
  const papel = await papelDe(clubId, u.id);
  if (!papel) return c.json(naoEncontrado, 404);
  const [r] = await getPool().query<ResultSetHeader>(
    `UPDATE club_invites SET status = 'revogado' WHERE id = ? AND club_id = ? AND kind = 'codigo' AND status = 'pendente' AND (created_by = ? OR ?)`,
    [Number(c.req.param('cid')), clubId, u.id, ehGestor(papel) ? 1 : 0],
  );
  return r.affectedRows ? c.json({ ok: true }) : c.json({ erro: 'Código não encontrado ou já usado.' }, 404);
});

// ---------- Convite direto (@usuário ou e-mail exato) ----------
grupos.post('/:id{[0-9]+}/convidar', async (c) => {
  const u = c.get('usuario');
  const clube = await carregarClube(Number(c.req.param('id')));
  if (!clube || clube.status !== 'ativo') return c.json(naoEncontrado, 404);
  if (!ehGestor(await papelDe(clube.id, u.id))) return c.json({ erro: 'Sem permissão.' }, 403);
  const corpo = z.object({ alvo: z.string().trim().min(2).max(190) }).safeParse(await c.req.json().catch(() => null));
  if (!corpo.success) return c.json({ erro: 'Informe o @usuário ou o e-mail.' }, 400);
  if (!permitir(`clube-convidar:${u.id}`, 30, 60 * 60_000)) return c.json({ erro: 'Muitos convites em pouco tempo.' }, 429);

  const alvo = corpo.data.alvo.toLowerCase();
  const [achou] = await getPool().query<RowDataPacket[]>(
    alvo.includes('@') && !alvo.startsWith('@')
      ? "SELECT id, silenciar_convites_clube AS sil FROM users WHERE email = ? AND status = 'ativo'"
      : "SELECT id, silenciar_convites_clube AS sil FROM users WHERE username = ? AND status = 'ativo'",
    [alvo.replace(/^@/, '')],
  );
  const pessoa = achou[0];
  // A resposta é sempre a mesma, exista a pessoa ou não.
  if (pessoa && !pessoa.sil && Number(pessoa.id) !== u.id && !(await papelDe(clube.id, Number(pessoa.id)))) {
    const [ja] = await getPool().query<RowDataPacket[]>(
      "SELECT 1 FROM club_invites WHERE club_id = ? AND invitee_id = ? AND kind = 'direto' AND status = 'pendente' AND expires_at > ?",
      [clube.id, Number(pessoa.id), new Date()],
    );
    if (ja.length === 0) {
      await getPool().query("INSERT INTO club_invites (club_id, kind, invitee_id, created_by, expires_at) VALUES (?, 'direto', ?, ?, ?)", [
        clube.id,
        Number(pessoa.id),
        u.id,
        new Date(Date.now() + cfg.conviteDias * 86_400_000),
      ]);
      await notificar(Number(pessoa.id), 'clube_convite', `Você foi convidado para o clube "${clube.nome}"`, `${u.nome} quer ler com você.`, '/clubes/convites-recebidos');
    }
  }
  return c.json({ mensagem: MSG_NEUTRA });
});

// ---------- Sair, remover, co-admins ----------
async function retirarMembro(clube: Clube, userId: number): Promise<void> {
  const membros = await membrosDoClube(clube.id);
  const alvo = membros.find((m) => m.id === userId);
  await getPool().query('DELETE FROM club_members WHERE club_id = ? AND user_id = ?', [clube.id, userId]);
  if (alvo?.papel !== 'admin') return;
  const prox = sucessor(membros);
  if (!prox) {
    await getPool().query("UPDATE clubs SET status = 'encerrado', encerrado_em = ? WHERE id = ?", [new Date(), clube.id]);
    return;
  }
  await getPool().query("UPDATE club_members SET papel = 'admin' WHERE club_id = ? AND user_id = ?", [clube.id, prox.id]);
  await notificar(prox.id, 'clube_admin', `Você agora cuida do clube "${clube.nome}"`, 'Você passou a ser a administração do clube.', `/clubes/${clube.id}`);
}

grupos.delete('/:id{[0-9]+}/sair', async (c) => {
  const u = c.get('usuario');
  const clube = await carregarClube(Number(c.req.param('id')));
  if (!clube || !(await papelDe(clube.id, u.id))) return c.json(naoEncontrado, 404);
  await retirarMembro(clube, u.id);
  return c.json({ ok: true });
});

grupos.delete('/:id{[0-9]+}/membros/:uid{[0-9]+}', async (c) => {
  const u = c.get('usuario');
  const clube = await carregarClube(Number(c.req.param('id')));
  if (!clube) return c.json(naoEncontrado, 404);
  const meu = await papelDe(clube.id, u.id);
  const uid = Number(c.req.param('uid'));
  const dele = await papelDe(clube.id, uid);
  if (!dele) return c.json({ erro: 'Participante não encontrado.' }, 404);
  const plataforma = u.papel === 'admin';
  const pode = plataforma || meu === 'admin' ? dele !== 'admin' || plataforma : meu === 'coadmin' && dele === 'membro';
  if (!pode || uid === u.id) return c.json({ erro: 'Sem permissão.' }, 403);
  await retirarMembro(clube, uid);
  await notificar(uid, 'clube_removido', `Você não faz mais parte do clube "${clube.nome}"`, 'A administração do clube removeu você da lista.', null);
  return c.json({ ok: true });
});

grupos.post('/:id{[0-9]+}/coadmins/:uid{[0-9]+}', async (c) => {
  const u = c.get('usuario');
  const clube = await carregarClube(Number(c.req.param('id')));
  if (!clube || (await papelDe(clube.id, u.id)) !== 'admin') return c.json({ erro: 'Sem permissão.' }, 403);
  const uid = Number(c.req.param('uid'));
  if ((await papelDe(clube.id, uid)) !== 'membro') return c.json({ erro: 'Escolha um participante comum.' }, 400);
  const [n] = await getPool().query<RowDataPacket[]>("SELECT COUNT(*) AS n FROM club_members WHERE club_id = ? AND papel = 'coadmin'", [clube.id]);
  if (Number(n[0]?.n ?? 0) >= MAX_COADMINS) return c.json({ erro: `O clube pode ter até ${MAX_COADMINS} co-administradores.` }, 409);
  await getPool().query("UPDATE club_members SET papel = 'coadmin' WHERE club_id = ? AND user_id = ?", [clube.id, uid]);
  await notificar(uid, 'clube_coadmin', `Você agora ajuda a cuidar do clube "${clube.nome}"`, 'Você foi nomeado co-administrador.', `/clubes/${clube.id}`);
  return c.json({ ok: true });
});

grupos.delete('/:id{[0-9]+}/coadmins/:uid{[0-9]+}', async (c) => {
  const u = c.get('usuario');
  const clubId = Number(c.req.param('id'));
  if ((await papelDe(clubId, u.id)) !== 'admin') return c.json({ erro: 'Sem permissão.' }, 403);
  await getPool().query("UPDATE club_members SET papel = 'membro' WHERE club_id = ? AND user_id = ? AND papel = 'coadmin'", [clubId, Number(c.req.param('uid'))]);
  return c.json({ ok: true });
});

// ---------- Administração do clube ----------
const editarSchema = z.object({ descricao: z.string().trim().max(500).optional(), privacidade: z.enum(['publico', 'privado']).optional(), nome: z.string().trim().min(2).max(60).optional() }).strict();

grupos.patch('/:id{[0-9]+}', async (c) => {
  const u = c.get('usuario');
  const clube = await carregarClube(Number(c.req.param('id')));
  if (!clube || (await papelDe(clube.id, u.id)) !== 'admin') return c.json({ erro: 'Sem permissão.' }, 403);
  const r = editarSchema.safeParse(await c.req.json().catch(() => null));
  if (!r.success) return c.json({ erro: 'Dados inválidos.' }, 400);
  // Depois que o clube começa, só descrição e privacidade mudam; o nome fica travado.
  if (r.data.nome !== undefined && clube.inicio <= hojeBrasilia()) return c.json({ erro: 'O nome não pode mudar depois que o clube começa.' }, 409);
  await getPool().query('UPDATE clubs SET nome = COALESCE(?, nome), descricao = COALESCE(?, descricao), privacidade = COALESCE(?, privacidade) WHERE id = ?', [
    r.data.nome ?? null,
    r.data.descricao ?? null,
    r.data.privacidade ?? null,
    clube.id,
  ]);
  return c.json({ ok: true });
});

/** Só o administrador prorroga, +1 semana por vez, sem limite. Vale para os dois tipos. */
grupos.post('/:id{[0-9]+}/prorrogar', async (c) => {
  const u = c.get('usuario');
  const clube = await carregarClube(Number(c.req.param('id')));
  if (!clube || (await papelDe(clube.id, u.id)) !== 'admin') return c.json({ erro: 'Sem permissão.' }, 403);
  if (clube.status !== 'ativo' || clube.fim < hojeBrasilia()) return c.json({ erro: 'Clube já encerrado.' }, 409);
  const novoFim = somarDias(clube.fim, 7);
  await getPool().query('UPDATE clubs SET fim = ? WHERE id = ?', [novoFim, clube.id]);
  for (const m of await membrosDoClube(clube.id)) {
    if (m.id !== u.id) await notificar(m.id, 'clube_prorrogado', `O clube "${clube.nome}" ganhou mais uma semana`, `Novo fim: ${novoFim.split('-').reverse().join('/')}.`, `/clubes/${clube.id}`);
  }
  return c.json({ fim: novoFim });
});

grupos.delete('/:id{[0-9]+}', async (c) => {
  const u = c.get('usuario');
  const clube = await carregarClube(Number(c.req.param('id')));
  if (!clube || ((await papelDe(clube.id, u.id)) !== 'admin' && u.papel !== 'admin')) return c.json({ erro: 'Sem permissão.' }, 403);
  await getPool().query('DELETE FROM clubs WHERE id = ?', [clube.id]);
  return c.json({ ok: true });
});

// ---------- Bastidores: administração geral da plataforma ----------
grupos.post('/:id{[0-9]+}/adicionar-pessoa', async (c) => {
  const u = c.get('usuario');
  if (u.papel !== 'admin') return c.json({ erro: 'Sem permissão.' }, 403);
  const clube = await carregarClube(Number(c.req.param('id')));
  const corpo = z.object({ username: z.string().trim().min(2).max(30) }).safeParse(await c.req.json().catch(() => null));
  if (!clube || !corpo.success) return c.json({ erro: 'Dados inválidos.' }, 400);
  const [p] = await getPool().query<RowDataPacket[]>("SELECT id FROM users WHERE username = ? AND status = 'ativo'", [corpo.data.username.replace(/^@/, '').toLowerCase()]);
  if (!p[0]) return c.json({ erro: 'Pessoa não encontrada.' }, 404);
  await getPool().query("INSERT IGNORE INTO club_members (club_id, user_id, papel, joined_on) VALUES (?, ?, 'membro', ?)", [clube.id, Number(p[0].id), hojeBrasilia()]);
  await resolverPendencias(getPool(), clube.id, Number(p[0].id));
  await notificar(Number(p[0].id), 'clube_adicionado', `Você foi adicionado ao clube "${clube.nome}"`, 'Boas leituras!', `/clubes/${clube.id}`);
  await getPool().query('INSERT INTO audit_log (actor_id, action, target_type, target_id) VALUES (?, ?, ?, ?)', [u.id, 'clube_adicionar_pessoa', 'club', String(clube.id)]);
  return c.json({ ok: true });
});
