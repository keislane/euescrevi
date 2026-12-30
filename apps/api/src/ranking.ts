import type { RowDataPacket } from 'mysql2';
import { getPool } from './db.js';
import { hojeBrasilia } from './idade.js';
import { livrosConcluidos } from './leitura.js';
import { log } from './log.js';
import { intervaloDeChave, periodosDe, type Intervalo, type Periodo } from './periodos.js';

export type Tipo = 'frequencia' | 'livros';
export const TIPOS: Tipo[] = ['frequencia', 'livros'];
export const PERIODOS: Periodo[] = ['semana', 'mes', 'ano'];

async function valorFrequencia(userId: number, i: Intervalo): Promise<number> {
  const [r] = await getPool().query<RowDataPacket[]>(
    'SELECT COUNT(*) AS n FROM reading_days WHERE user_id = ? AND read_on BETWEEN ? AND ?',
    [userId, i.inicio, i.fim],
  );
  return Number(r[0]?.n ?? 0);
}

async function valorLivros(userId: number, i: Intervalo, lista: string): Promise<number> {
  const a1 = Number(i.inicio.slice(0, 4));
  const a2 = Number(i.fim.slice(0, 4));
  const [livros] = await getPool().query<RowDataPacket[]>(
    'SELECT book_id AS id, capitulos, peso FROM bible_book_lists WHERE lista = ?',
    [lista],
  );
  const [lidos] = await getPool().query<RowDataPacket[]>(
    `SELECT book_id, chapter, YEAR(read_on) AS ano, DATE_FORMAT(MIN(read_on), '%Y-%m-%d') AS primeira
       FROM readings WHERE user_id = ? AND read_on BETWEEN ? AND ?
      GROUP BY book_id, chapter, YEAR(read_on)`,
    [userId, `${a1}-01-01`, `${a2}-12-31`],
  );
  const naTemporada = lidos.map((l) => ({ livro: Number(l.book_id), capitulo: Number(l.chapter), ano: Number(l.ano), primeira: l.primeira as string }));
  const lista2 = livros.map((l) => ({ id: Number(l.id), capitulos: Number(l.capitulos), peso: Number(l.peso) }));
  let total = 0;
  for (let ano = a1; ano <= a2; ano++) {
    total += livrosConcluidos(naTemporada, lista2, ano).filter((c) => c.em >= i.inicio && c.em <= i.fim).length;
  }
  return total;
}

/**
 * Atualiza os acumuladores desta pessoa nos períodos ainda abertos (semana, mês e ano atuais).
 * Períodos encerrados nunca são tocados: é isso que os mantém congelados.
 */
export async function recalcularAbertos(userId: number, lista: string): Promise<void> {
  try {
    const abertos = periodosDe(hojeBrasilia());
    for (const periodo of PERIODOS) {
      const i = abertos[periodo];
      const valores: Record<Tipo, number> = {
        frequencia: await valorFrequencia(userId, i),
        livros: await valorLivros(userId, i, lista),
      };
      for (const tipo of TIPOS) {
        if (valores[tipo] > 0) {
          await getPool().query(
            `INSERT INTO ranking_entries (tipo, periodo, chave, user_id, valor) VALUES (?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE valor = VALUES(valor)`,
            [tipo, periodo, i.chave, userId, valores[tipo]],
          );
        } else {
          await getPool().query('DELETE FROM ranking_entries WHERE tipo = ? AND periodo = ? AND chave = ? AND user_id = ?', [
            tipo,
            periodo,
            i.chave,
            userId,
          ]);
        }
      }
    }
  } catch (e) {
    // O registro de leitura já foi salvo; um erro aqui é corrigido pelo recálculo seguinte.
    log.erro('Falha ao atualizar rankings', e);
  }
}

/** Recalcula todas as pessoas com leitura nos períodos abertos. Uso: preenchimento inicial e conferência. */
export async function recalcularTodos(): Promise<number> {
  const abertos = periodosDe(hojeBrasilia());
  const [pessoas] = await getPool().query<RowDataPacket[]>(
    `SELECT DISTINCT u.id, u.bible_list FROM users u
       JOIN readings r ON r.user_id = u.id
      WHERE u.status = 'ativo' AND r.read_on BETWEEN ? AND ?`,
    [abertos.ano.inicio, abertos.ano.fim],
  );
  for (const p of pessoas) await recalcularAbertos(Number(p.id), p.bible_list as string);
  return pessoas.length;
}

/** Fecha períodos encerrados: congela quem participava e registra o destaque. Pode rodar quantas vezes quiser. */
export async function fecharEncerrados(): Promise<number> {
  const hoje = hojeBrasilia();
  const [chaves] = await getPool().query<RowDataPacket[]>('SELECT DISTINCT periodo, chave FROM ranking_entries');
  let fechados = 0;
  for (const k of chaves) {
    const periodo = k.periodo as Periodo;
    const i = intervaloDeChave(periodo, k.chave as string);
    if (!i || i.fim >= hoje) continue;
    const [ja] = await getPool().query<RowDataPacket[]>('SELECT 1 FROM ranking_periods WHERE periodo = ? AND chave = ?', [periodo, i.chave]);
    if (ja.length > 0) continue;
    const destaque: Record<Tipo, number[]> = { frequencia: [], livros: [] };
    for (const tipo of TIPOS) {
      await getPool().query(
        `UPDATE ranking_entries e LEFT JOIN ranking_optin o ON o.user_id = e.user_id
            SET e.participa = COALESCE(o.${tipo}, 0)
          WHERE e.tipo = ? AND e.periodo = ? AND e.chave = ?`,
        [tipo, periodo, i.chave],
      );
      const [top] = await getPool().query<RowDataPacket[]>(
        `SELECT user_id, valor FROM ranking_entries
          WHERE tipo = ? AND periodo = ? AND chave = ? AND participa = 1 AND valor > 0
          ORDER BY valor DESC`,
        [tipo, periodo, i.chave],
      );
      const maior = Number(top[0]?.valor ?? 0);
      destaque[tipo] = top.filter((t) => Number(t.valor) === maior).map((t) => Number(t.user_id));
    }
    await getPool().query(
      'INSERT IGNORE INTO ranking_periods (periodo, chave, inicio, fim, destaque_frequencia, destaque_livros) VALUES (?, ?, ?, ?, ?, ?)',
      [periodo, i.chave, i.inicio, i.fim, JSON.stringify(destaque.frequencia), JSON.stringify(destaque.livros)],
    );
    fechados++;
    log.info(`Período fechado: ${periodo} ${i.chave}`);
  }
  return fechados;
}
