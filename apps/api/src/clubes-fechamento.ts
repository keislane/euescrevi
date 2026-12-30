import type { RowDataPacket } from 'mysql2';
import { carregarClube, rankingDoClube } from './clubes-db.js';
import { getPool } from './db.js';
import { hojeBrasilia } from './idade.js';
import { log } from './log.js';
import { notificar } from './notificacoes.js';

/** Encerra clubes cujo período acabou: congela a classificação final e avisa os membros. */
export async function fecharClubes(): Promise<number> {
  const [vencidos] = await getPool().query<RowDataPacket[]>("SELECT id FROM clubs WHERE status = 'ativo' AND fim < ?", [hojeBrasilia()]);
  let n = 0;
  for (const v of vencidos) {
    const clube = await carregarClube(Number(v.id));
    if (!clube || clube.status !== 'ativo') continue;
    const ranking = await rankingDoClube(clube);
    const conn = await getPool().getConnection();
    try {
      await conn.beginTransaction();
      const [upd] = await conn.query<import('mysql2').ResultSetHeader>(
        "UPDATE clubs SET status = 'encerrado', encerrado_em = ? WHERE id = ? AND status = 'ativo'",
        [new Date(), clube.id],
      );
      if (upd.affectedRows === 0) {
        await conn.rollback();
        continue;
      }
      if (ranking.length > 0) {
        await conn.query('INSERT IGNORE INTO club_results (club_id, user_id, posicao, valor, concluiu_em) VALUES ?', [
          ranking.map((r) => [clube.id, r.item.id, r.posicao, r.item.valor, r.item.concluiuEm]),
        ]);
      }
      await conn.commit();
      n++;
      for (const r of ranking) {
        await notificar(r.item.id, 'clube_encerrado', `O clube "${clube.nome}" chegou ao fim`, `Você terminou em ${r.posicao}º lugar. Obrigada por ler junto!`, `/clubes/${clube.id}`);
      }
      log.info(`Clube encerrado: ${clube.id}`);
    } catch (e) {
      await conn.rollback().catch(() => undefined);
      log.erro('Falha ao encerrar clube', e);
    } finally {
      conn.release();
    }
  }
  return n;
}
