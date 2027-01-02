import type { Context } from 'hono';
import { createMiddleware } from 'hono/factory';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { RowDataPacket } from 'mysql2';
import { cfg } from './config.js';
import { sha256, tokenAleatorio } from './crypto.js';
import { getPool } from './db.js';

export interface Usuario {
  id: number;
  username: string;
  nome: string;
  email: string;
  lista: 'protestante' | 'catolica';
  papel: 'membro' | 'admin';
  cor: string | null;
}

type Env = { Variables: { usuario: Usuario } };

const COOKIE = 'sessao';

export function ipDe(c: Context): string {
  return c.req.header('x-forwarded-for')?.split(',')[0]?.trim() || 'sem-ip';
}

export async function criarSessao(c: Context, userId: number): Promise<void> {
  const token = tokenAleatorio(32);
  const expira = new Date(Date.now() + cfg.sessaoDias * 86_400_000);
  await getPool().query(
    'INSERT INTO sessions (id, user_id, expires_at, user_agent) VALUES (?, ?, ?, ?)',
    [sha256(token), userId, expira, (c.req.header('user-agent') ?? '').slice(0, 255)],
  );
  setCookie(c, COOKIE, token, {
    httpOnly: true,
    secure: cfg.cookieSeguro,
    sameSite: 'Lax',
    path: '/',
    domain: cfg.cookieDominio,
    maxAge: cfg.sessaoDias * 86_400,
  });
}

export async function encerrarSessao(c: Context): Promise<void> {
  const token = getCookie(c, COOKIE);
  if (token) await getPool().query('DELETE FROM sessions WHERE id = ?', [sha256(token)]);
  deleteCookie(c, COOKIE, { path: '/', domain: cfg.cookieDominio });
}

export async function usuarioAtual(c: Context): Promise<Usuario | null> {
  const token = getCookie(c, COOKIE);
  if (!token) return null;
  const [linhas] = await getPool().query<RowDataPacket[]>(
    `SELECT u.id, u.username, u.display_name, u.email, u.bible_list, u.role, u.cor_perfil
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.id = ? AND s.expires_at > ? AND u.status = 'ativo'`,
    [sha256(token), new Date()],
  );
  const u = linhas[0];
  if (!u) return null;
  return {
    id: Number(u.id),
    username: u.username,
    nome: u.display_name,
    email: u.email,
    lista: u.bible_list,
    papel: u.role,
    cor: (u.cor_perfil as string | null) ?? null,
  };
}

export const exigeLogin = createMiddleware<Env>(async (c, next) => {
  const u = await usuarioAtual(c);
  if (!u) return c.json({ erro: 'Entre na sua conta para continuar.' }, 401);
  c.set('usuario', u);
  await next();
});

export const exigeAdmin = createMiddleware<Env>(async (c, next) => {
  const u = c.get('usuario');
  if (u.papel !== 'admin') return c.json({ erro: 'Sem permissão.' }, 403);
  await next();
});

/** Ações que alteram dados só valem se vierem do app. */
export const conferirOrigem = createMiddleware(async (c, next) => {
  // /interno/* é chamado pelo cron do servidor (sem navegador) e se autentica por chave própria.
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(c.req.method) && !c.req.path.startsWith('/interno/')) {
    const origem = c.req.header('origin');
    if (!origem || !cfg.origens.includes(origem)) return c.json({ erro: 'Origem não permitida.' }, 403);
  }
  await next();
});
