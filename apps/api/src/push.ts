import { createRequire } from 'node:module';
import type * as WebPush from 'web-push';
import type { RowDataPacket } from 'mysql2';
import { getPool } from './db.js';
import { log } from './log.js';

// web-push é CommonJS: carregado por require para funcionar no modo ESM do Node.
const webpush = createRequire(import.meta.url)('web-push') as typeof WebPush;

const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = process.env;

export const pushConfigurado = Boolean(VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY);
export const chavePublicaPush = VAPID_PUBLIC_KEY ?? null;

if (pushConfigurado) {
  webpush.setVapidDetails(VAPID_SUBJECT || 'mailto:contato@euescrevi.com', VAPID_PUBLIC_KEY!, VAPID_PRIVATE_KEY!);
}

export function gerarChavesPush(): { publicKey: string; privateKey: string } {
  return webpush.generateVAPIDKeys();
}

/** Envia push a todos os aparelhos da pessoa. Falhas nunca derrubam quem chamou; aparelhos mortos são removidos. */
export async function enviarPush(userId: number, titulo: string, corpo: string, link: string | null): Promise<void> {
  if (!pushConfigurado) return;
  try {
    const [subs] = await getPool().query<RowDataPacket[]>('SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ?', [userId]);
    const carga = JSON.stringify({ titulo, corpo, link });
    for (const s of subs) {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, carga, { TTL: 3600 });
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) await getPool().query('DELETE FROM push_subscriptions WHERE id = ?', [s.id]);
        else log.warn('Falha ao enviar push', e);
      }
    }
  } catch (e) {
    log.erro('Falha no envio de push', e);
  }
}
