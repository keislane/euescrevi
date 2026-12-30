import type { RowDataPacket } from 'mysql2';
import { decifrar } from './crypto.js';
import { getPool } from './db.js';
import { enviarEmail } from './email.js';
import { hojeBrasilia } from './idade.js';
import { fazAniversarioHoje, horaBrasilia, janelaLembrete } from './lembretes-puro.js';
import { log } from './log.js';
import { notificar } from './notificacoes.js';

/** Lembrete de registro: só para quem ligou, no horário escolhido (Brasília) e se ainda não registrou leitura hoje. */
export async function enviarLembretes(): Promise<number> {
  const hoje = hojeBrasilia();
  const { de, ate } = janelaLembrete(horaBrasilia());
  const [alvos] = await getPool().query<RowDataPacket[]>(
    `SELECT p.user_id FROM notification_prefs p JOIN users u ON u.id = p.user_id AND u.status = 'ativo'
      WHERE p.lembrete_ativo = 1 AND p.lembrete_hora BETWEEN ? AND ?
        AND (p.lembrete_enviado_em IS NULL OR p.lembrete_enviado_em < ?)
        AND NOT EXISTS (SELECT 1 FROM reading_days d WHERE d.user_id = p.user_id AND d.read_on = ?)`,
    [de, ate, hoje, hoje],
  );
  let n = 0;
  for (const a of alvos) {
    // Marca antes de avisar: duas execuções seguidas do cron não duplicam o lembrete.
    const [r] = await getPool().query<import('mysql2').ResultSetHeader>(
      'UPDATE notification_prefs SET lembrete_enviado_em = ? WHERE user_id = ? AND (lembrete_enviado_em IS NULL OR lembrete_enviado_em < ?)',
      [hoje, a.user_id, hoje],
    );
    if (r.affectedRows === 0) continue;
    await notificar(Number(a.user_id), 'lembrete', 'Como foi a sua leitura hoje?', 'Quando puder, registre o que você leu. Leva só um instante.', '/leitura');
    n++;
  }
  return n;
}

/** Aviso de aniversário: uma vez por dia, usando só dia e mês. A data decifrada nunca sai deste arquivo. */
export async function enviarAniversarios(): Promise<number> {
  const hoje = hojeBrasilia();
  const [ins] = await getPool().query<import('mysql2').ResultSetHeader>('INSERT IGNORE INTO job_runs (nome, dia) VALUES (?, ?)', ['aniversarios', hoje]);
  if (ins.affectedRows === 0) return 0;
  const chave = process.env.BIRTHDATE_ENCRYPTION_KEY;
  if (!chave) {
    await getPool().query('DELETE FROM job_runs WHERE nome = ? AND dia = ?', ['aniversarios', hoje]);
    return 0;
  }
  try {
    const [pessoas] = await getPool().query<RowDataPacket[]>(
      `SELECT u.id, u.display_name, u.email, u.birth_date_enc, COALESCE(p.aniversario_email, 0) AS por_email
         FROM users u LEFT JOIN notification_prefs p ON p.user_id = u.id WHERE u.status = 'ativo'`,
    );
    let n = 0;
    for (const p of pessoas) {
      let nasc: string;
      try {
        nasc = decifrar(p.birth_date_enc as Buffer, chave);
      } catch {
        continue;
      }
      if (!fazAniversarioHoje(nasc, hoje)) continue;
      await notificar(Number(p.id), 'aniversario', 'Feliz aniversário!', 'Que Deus abençoe o seu dia e o seu novo ano de vida.', null);
      if (p.por_email) await enviarEmail(p.email, 'Feliz aniversário!', `Olá, ${p.display_name}!\n\nFeliz aniversário! Que Deus abençoe o seu dia e o seu novo ano de vida.\n\nUm abraço!`);
      n++;
    }
    return n;
  } catch (e) {
    await getPool().query('DELETE FROM job_runs WHERE nome = ? AND dia = ?', ['aniversarios', hoje]);
    log.erro('Falha nos avisos de aniversário', e);
    return 0;
  }
}

/** Resumo diário para quem escolheu "resumo" nos avisos de administração: novas contas e pedidos de convite das últimas 24 h. */
export async function enviarResumoAdmin(): Promise<number> {
  if (Number(horaBrasilia().slice(0, 2)) < 8) return 0; // chega de manhã, depois das 8h
  const hoje = hojeBrasilia();
  const [ins] = await getPool().query<import('mysql2').ResultSetHeader>('INSERT IGNORE INTO job_runs (nome, dia) VALUES (?, ?)', ['resumo_admin', hoje]);
  if (ins.affectedRows === 0) return 0;
  try {
    const desde = new Date(Date.now() - 24 * 3600_000);
    const [c1] = await getPool().query<RowDataPacket[]>("SELECT COUNT(*) AS n FROM users WHERE created_at >= ?", [desde]);
    const [c2] = await getPool().query<RowDataPacket[]>("SELECT COUNT(*) AS n FROM invite_requests WHERE created_at >= ?", [desde]);
    const contas = Number(c1[0]?.n ?? 0);
    const pedidos = Number(c2[0]?.n ?? 0);
    if (contas + pedidos === 0) return 0;
    const [admins] = await getPool().query<RowDataPacket[]>(
      "SELECT u.id FROM users u JOIN notification_prefs p ON p.user_id = u.id WHERE u.role = 'admin' AND u.status = 'ativo' AND p.admin_avisos = 'diario'",
    );
    for (const a of admins) await notificar(Number(a.id), 'resumo_admin', 'Resumo do dia', `Últimas 24 h: ${contas} nova(s) conta(s) e ${pedidos} pedido(s) de convite.`, '/admin/geral');
    return admins.length;
  } catch (e) {
    await getPool().query('DELETE FROM job_runs WHERE nome = ? AND dia = ?', ['resumo_admin', hoje]);
    log.erro('Falha no resumo da administração', e);
    return 0;
  }
}
