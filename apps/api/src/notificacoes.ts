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
