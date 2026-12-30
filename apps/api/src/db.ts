import mysql from 'mysql2/promise';
import { MIGRACOES } from './migrations.js';
import { log } from './log.js';
import { semearBiblia, semearMissoes } from './semente.js';

const { DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD } = process.env;

export const bancoConfigurado = Boolean(DB_HOST && DB_NAME && DB_USER && DB_PASSWORD);

export const estadoBanco = {
  configurado: bancoConfigurado,
  conectado: false,
  migracoesAplicadas: 0,
  erro: null as string | null,
};

let pool: mysql.Pool | null = null;

export function getPool(): mysql.Pool {
  if (!bancoConfigurado) throw new Error('Banco não configurado');
  if (!pool) {
    pool = mysql.createPool({
      host: DB_HOST,
      port: Number(DB_PORT) || 3306,
      database: DB_NAME,
      user: DB_USER,
      password: DB_PASSWORD,
      charset: 'utf8mb4',
      timezone: 'Z',
      connectionLimit: 5,
      waitForConnections: true,
    });
    // Datas sempre em UTC, para os prazos não dependerem do fuso do servidor.
    pool.pool.on('connection', (conn) => {
      conn.query("SET time_zone = '+00:00'");
    });
  }
  return pool;
}

/** Aplica as migrações pendentes, em ordem, uma vez cada. Nunca derruba a API. */
export async function iniciarBanco(): Promise<void> {
  if (!bancoConfigurado) return;
  const conn = await getPool().getConnection();
  try {
    await conn.query('SELECT 1');
    estadoBanco.conectado = true;

    const [lock] = await conn.query<mysql.RowDataPacket[]>("SELECT GET_LOCK('euescrevi_migracoes', 30) AS ok");
    if (!lock[0]?.ok) throw new Error('Outra instância está migrando');

    await conn.query(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
         id VARCHAR(60) NOT NULL PRIMARY KEY,
         applied_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
       ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    );
    const [feitas] = await conn.query<mysql.RowDataPacket[]>('SELECT id FROM schema_migrations');
    const jaFeitas = new Set(feitas.map((r) => r.id as string));

    for (const m of MIGRACOES) {
      if (jaFeitas.has(m.id)) continue;
      for (const sql of m.statements) await conn.query(sql);
      await conn.query('INSERT INTO schema_migrations (id) VALUES (?)', [m.id]);
      log.info(`Migração aplicada: ${m.id}`);
    }
    await semearBiblia(getPool());
    await semearMissoes(getPool());
    const [total] = await conn.query<mysql.RowDataPacket[]>('SELECT COUNT(*) AS n FROM schema_migrations');
    estadoBanco.migracoesAplicadas = Number(total[0]?.n ?? 0);
    await conn.query("SELECT RELEASE_LOCK('euescrevi_migracoes')");
    estadoBanco.erro = null;
  } catch (e) {
    estadoBanco.erro = 'falha ao preparar o banco';
    log.erro('Erro no banco', e);
  } finally {
    conn.release();
  }
}
