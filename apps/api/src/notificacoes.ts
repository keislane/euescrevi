import { getPool } from './db.js';
import { log } from './log.js';
import { enviarPush } from './push.js';

/** Cria uma notificação no sino. Nunca derruba quem chamou. */
export async function notificar(userId: number, tipo: string, titulo: string, corpo = '', link: string | null = null): Promise<void> {
  try {
    await getPool().query('INSERT INTO notifications (user_id, tipo, titulo, corpo, link) VALUES (?, ?, ?, ?, ?)', [
      userId,
      tipo,
      titulo.slice(0, 120),
      corpo.slice(0, 500),
      link,
    ]);
    void enviarPush(userId, titulo, corpo, link);
  } catch (e) {
    log.erro('Falha ao criar notificação', e);
  }
}

/** Avisa as administradoras que escolheram receber cada ocorrência (as do "resumo diário" recebem um resumo à parte). */
export async function avisarAdmins(tipo: string, titulo: string, corpo = '', link: string | null = null): Promise<void> {
  try {
    const [r] = await getPool().query<import('mysql2').RowDataPacket[]>(
      `SELECT u.id FROM users u LEFT JOIN notification_prefs p ON p.user_id = u.id
        WHERE u.role = 'admin' AND u.status = 'ativo' AND COALESCE(p.admin_avisos, 'cada') = 'cada'`,
    );
    for (const a of r) await notificar(Number(a.id), tipo, titulo, corpo, link);
  } catch (e) {
    log.erro('Falha ao avisar administração', e);
  }
}

/** Avisa quem ligou o sino do blog que saiu um texto novo. */
export async function avisarNovoArtigo(slug: string, titulo: string): Promise<void> {
  try {
    const [r] = await getPool().query<import('mysql2').RowDataPacket[]>(
      "SELECT u.id FROM users u JOIN notification_prefs p ON p.user_id = u.id WHERE u.status = 'ativo' AND p.blog_novo = 1",
    );
    for (const a of r) await notificar(Number(a.id), 'blog_novo', 'Texto novo no blog', titulo, `/blog/${slug}`);
  } catch (e) {
    log.erro('Falha ao avisar sobre artigo novo', e);
  }
}
