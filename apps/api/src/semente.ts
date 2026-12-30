import type { Pool } from 'mysql2/promise';
import { LIVROS_PROTESTANTE } from './biblia-dados.js';

/** Carga do catálogo bíblico. Pode rodar a cada início: só insere o que falta. */
export async function semearBiblia(pool: Pool): Promise<void> {
  await pool.query('INSERT IGNORE INTO bible_books (id, slug, nome, abreviacao, testamento) VALUES ?', [
    LIVROS_PROTESTANTE.map(([id, slug, nome, abrev, test]) => [id, slug, nome, abrev, test]),
  ]);
  await pool.query('INSERT IGNORE INTO bible_book_lists (book_id, lista, ordem, capitulos) VALUES ?', [
    LIVROS_PROTESTANTE.map(([id, , , , , caps]) => [id, 'protestante', id, caps]),
  ]);
}
