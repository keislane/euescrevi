import { Hono } from 'hono';
import { z } from 'zod';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { cfg } from '../config.js';
import { cifrar, conferirSenha, hashSenha, iguaisSemVazar, sha256, tokenAleatorio } from '../crypto.js';
import { getPool } from '../db.js';
import { enviarEmail } from '../email.js';
import { conferirEmail, emailSchema } from '../email-valido.js';
import { dataValida, hojeBrasilia, idadeEm } from '../idade.js';
import { permitir } from '../limite.js';
import { log } from '../log.js';
import { avisarAdmins } from '../notificacoes.js';
import { criarSessao, encerrarSessao, ipDe } from '../sessao.js';

export const auth = new Hono();

const cadastroSchema = z.object({
  codigo: z.string().trim().min(8, 'Código de convite inválido.').max(200, 'Código de convite inválido.'),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]{3,30}$/, 'O @usuário deve ter de 3 a 30 letras minúsculas, números ou _.'),
  nome: z.string().trim().min(1, 'Informe seu nome.').max(30, 'O nome pode ter até 30 caracteres.'),
  sobrenome: z.string().trim().min(1, 'Informe seu sobrenome.').max(30, 'O sobrenome pode ter até 30 caracteres.'),
  email: emailSchema,
  senha: z.string().min(10, 'A senha deve ter pelo menos 10 caracteres.').max(128, 'A senha é longa demais.'),
  nascimento: z.string().refine(dataValida, 'Data de nascimento inválida.'),
  maiorDeIdade: z.literal(true, { message: 'Confirme que você tem 18 anos ou mais.' }),
  emailConfirmado: z.boolean().optional(),
  cor: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Cor inválida.').optional(),
});

const MSG_CONVITE = 'Convite inválido ou expirado.';

auth.post('/cadastro', async (c) => {
  if (!process.env.BIRTHDATE_ENCRYPTION_KEY) return c.json({ erro: 'Cadastro indisponível no momento.' }, 503);
  if (!permitir(`cadastro:${ipDe(c)}`, 10, 15 * 60_000)) {
    return c.json({ erro: 'Muitas tentativas. Tente de novo em alguns minutos.' }, 429);
  }

  const corpo = await c.req.json().catch(() => null);
  const r = cadastroSchema.safeParse(corpo);
  if (!r.success) return c.json({ erro: r.error.issues[0]?.message ?? 'Dados inválidos.' }, 400);
  const d = r.data;

  if (idadeEm(d.nascimento, hojeBrasilia()) < 18) {
    return c.json({ erro: 'O Eu escrevi é para maiores de 18 anos.' }, 403);
  }

  const problema = await conferirEmail(d.email, d.emailConfirmado);
  if (problema) return c.json(problema, 400);

  const hashDaSenha = await hashSenha(d.senha);
  const nascimentoCifrado = cifrar(d.nascimento, process.env.BIRTHDATE_ENCRYPTION_KEY);
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();

    let papel: 'membro' | 'admin' = 'membro';
    let conviteId: number | null = null;

    const ehFundador = cfg.codigoFundador !== '' && iguaisSemVazar(d.codigo, cfg.codigoFundador);
    if (ehFundador) {
      const [adm] = await conn.query<RowDataPacket[]>("SELECT COUNT(*) AS n FROM users WHERE role = 'admin'");
      if (Number(adm[0]?.n ?? 0) === 0) papel = 'admin';
    }

    if (papel !== 'admin') {
      const [conv] = await conn.query<RowDataPacket[]>(
        'SELECT id, status, expires_at FROM invites WHERE code_hash = ? FOR UPDATE',
        [sha256(d.codigo)],
      );
      const convite = conv[0];
      if (!convite || convite.status !== 'pendente') {
        await conn.rollback();
        return c.json({ erro: MSG_CONVITE }, 400);
      }
      if (new Date(convite.expires_at).getTime() < Date.now()) {
        await conn.query("UPDATE invites SET status = 'expirado' WHERE id = ?", [convite.id]);
        await conn.commit();
        return c.json({ erro: MSG_CONVITE }, 400);
      }
      conviteId = Number(convite.id);
    }

    let userId: number;
    try {
      const [ins] = await conn.query<ResultSetHeader>(
        `INSERT INTO users (username, display_name, first_name, last_name, email, password_hash, birth_date_enc, role, cor_perfil)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [d.username, `${d.nome} ${d.sobrenome}`, d.nome, d.sobrenome, d.email, hashDaSenha, nascimentoCifrado, papel, d.cor ?? null],
      );
      userId = ins.insertId;
    } catch (e) {
      await conn.rollback();
      const err = e as { code?: string; message?: string };
      if (err.code === 'ER_DUP_ENTRY') {
        if (err.message?.includes('uq_users_username')) return c.json({ erro: 'Esse @usuário já está em uso.' }, 409);
        return c.json({ erro: 'Já existe uma conta com esse e-mail.' }, 409);
      }
      throw e;
    }

    await conn.query(
      'INSERT INTO age_declarations (user_id, terms_version, method) VALUES (?, ?, ?)',
      [userId, cfg.versaoTermos, 'data_de_nascimento_declarada'],
    );
    if (conviteId !== null) {
      await conn.query("UPDATE invites SET status = 'usado', used_by = ?, used_at = ? WHERE id = ?", [
        userId,
        new Date(),
        conviteId,
      ]);
    }
    await conn.query('INSERT INTO audit_log (actor_id, action, target_type, target_id) VALUES (?, ?, ?, ?)', [
      userId,
      papel === 'admin' ? 'cadastro_fundador' : 'cadastro',
      'user',
      String(userId),
    ]);
    await conn.commit();

    await criarSessao(c, userId);
    if (papel !== 'admin') await avisarAdmins('novo_cadastro', 'Nova conta criada', `${d.nome} ${d.sobrenome} (@${d.username}) criou a conta.`, '/admin/geral');
    return c.json({ usuario: { id: userId, username: d.username, nome: `${d.nome} ${d.sobrenome}`, papel } }, 201);
  } catch (e) {
    await conn.rollback().catch(() => undefined);
    log.erro('Falha no cadastro', e);
    return c.json({ erro: 'Não foi possível concluir o cadastro agora.' }, 500);
  } finally {
    conn.release();
  }
});

const entrarSchema = z.object({ login: z.string().trim().min(1).max(190), senha: z.string().min(1).max(128) });
const MSG_LOGIN = 'E-mail, @usuário ou senha incorretos.';
let hashFalso: Promise<string> | null = null;

auth.post('/entrar', async (c) => {
  const r = entrarSchema.safeParse(await c.req.json().catch(() => null));
  if (!r.success) return c.json({ erro: MSG_LOGIN }, 400);
  const login = r.data.login.replace(/^@/, '').toLowerCase();

  if (!permitir(`entrar-ip:${ipDe(c)}`, 30, 15 * 60_000) || !permitir(`entrar:${login}`, 8, 15 * 60_000)) {
    return c.json({ erro: 'Muitas tentativas. Tente de novo em alguns minutos.' }, 429);
  }

  const [linhas] = await getPool().query<RowDataPacket[]>(
    "SELECT id, password_hash, status FROM users WHERE (email = ? OR username = ?) AND status IN ('ativo','suspenso') LIMIT 1",
    [login, login],
  );
  const u = linhas[0];
  hashFalso ??= hashSenha('senha-falsa-para-igualar-o-tempo');
  const ok = await conferirSenha(r.data.senha, u ? (u.password_hash as string) : await hashFalso);
  if (!u || !ok) return c.json({ erro: MSG_LOGIN }, 401);
  if (u.status === 'suspenso') {
    return c.json({ erro: 'Sua conta está suspensa. Se você acredita que foi um engano, escreva para contato@euescrevi.com em até 7 dias para contestar.' }, 403);
  }

  await criarSessao(c, Number(u.id));
  return c.json({ ok: true });
});

auth.post('/sair', async (c) => {
  await encerrarSessao(c);
  return c.json({ ok: true });
});

// ---------- Recuperação de senha ----------
const esqueciSchema = z.object({ email: emailSchema });
const MSG_ESQUECI = 'Se esse e-mail tiver conta, você vai receber as instruções em instantes. Se não chegar, confira também a caixa de spam e o lixo eletrônico.';

auth.post('/esqueci', async (c) => {
  const r = esqueciSchema.safeParse(await c.req.json().catch(() => null));
  if (!r.success) return c.json({ erro: 'E-mail inválido.' }, 400);
  const email = r.data.email;
  if (!permitir(`esqueci-ip:${ipDe(c)}`, 10, 60 * 60_000) || !permitir(`esqueci:${email}`, 3, 60 * 60_000)) {
    return c.json({ erro: 'Muitas tentativas. Tente de novo mais tarde.' }, 429);
  }

  const [linhas] = await getPool().query<RowDataPacket[]>(
    "SELECT id, display_name FROM users WHERE email = ? AND status = 'ativo' LIMIT 1",
    [email],
  );
  const u = linhas[0];
  if (u) {
    const token = tokenAleatorio(32);
    await getPool().query('INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, ?)', [
      u.id,
      sha256(token),
      new Date(Date.now() + 60 * 60_000),
    ]);
    const link = `${cfg.appUrl}/?redefinir=${token}`;
    await enviarEmail(
      email,
      'Redefinir sua senha no Eu escrevi',
      `Olá, ${u.display_name}.\n\nPara escolher uma nova senha, abra o link abaixo. Ele vale por 1 hora e só pode ser usado uma vez:\n\n${link}\n\nSe você não pediu isso, ignore esta mensagem: sua senha continua a mesma.`,
    );
  }
  return c.json({ mensagem: MSG_ESQUECI });
});

const redefinirSchema = z.object({
  token: z.string().trim().min(20).max(200),
  senha: z.string().min(10, 'A senha deve ter pelo menos 10 caracteres.').max(128, 'A senha é longa demais.'),
});

auth.post('/redefinir', async (c) => {
  const r = redefinirSchema.safeParse(await c.req.json().catch(() => null));
  if (!r.success) return c.json({ erro: r.error.issues[0]?.message ?? 'Dados inválidos.' }, 400);
  if (!permitir(`redefinir:${ipDe(c)}`, 20, 15 * 60_000)) {
    return c.json({ erro: 'Muitas tentativas. Tente de novo em alguns minutos.' }, 429);
  }
  const novoHash = await hashSenha(r.data.senha);
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    const [linhas] = await conn.query<RowDataPacket[]>(
      'SELECT id, user_id, expires_at, used_at FROM password_resets WHERE token_hash = ? FOR UPDATE',
      [sha256(r.data.token)],
    );
    const p = linhas[0];
    if (!p || p.used_at || new Date(p.expires_at).getTime() < Date.now()) {
      await conn.rollback();
      return c.json({ erro: 'Link inválido ou expirado. Peça um novo.' }, 400);
    }
    await conn.query('UPDATE users SET password_hash = ? WHERE id = ?', [novoHash, p.user_id]);
    await conn.query('UPDATE password_resets SET used_at = ? WHERE id = ?', [new Date(), p.id]);
    await conn.query('DELETE FROM sessions WHERE user_id = ?', [p.user_id]);
    await conn.query('INSERT INTO audit_log (actor_id, action, target_type, target_id) VALUES (?, ?, ?, ?)', [
      p.user_id,
      'senha_redefinida',
      'user',
      String(p.user_id),
    ]);
    await conn.commit();
    return c.json({ ok: true });
  } catch (e) {
    await conn.rollback().catch(() => undefined);
    log.erro('Falha ao redefinir senha', e);
    return c.json({ erro: 'Não foi possível redefinir agora.' }, 500);
  } finally {
    conn.release();
  }
});
