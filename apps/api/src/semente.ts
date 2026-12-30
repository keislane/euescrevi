import type { Pool } from 'mysql2/promise';
import { LIVROS_DEUTEROCANONICOS, LIVROS_PROTESTANTE, LIVROS_VARIAVEIS, listaCatolica } from './biblia-dados.js';

/** Carga do catálogo bíblico. Roda a cada início e mantém o catálogo igual ao arquivo de dados. */
export async function semearBiblia(pool: Pool): Promise<void> {
  const livros = [...LIVROS_PROTESTANTE, ...LIVROS_DEUTEROCANONICOS];
  await pool.query(
    `INSERT INTO bible_books (id, slug, nome, abreviacao, testamento) VALUES ?
     ON DUPLICATE KEY UPDATE nome = VALUES(nome), abreviacao = VALUES(abreviacao), testamento = VALUES(testamento)`,
    [livros.map(([id, slug, nome, abrev, test]) => [id, slug, nome, abrev, test])],
  );
  const slugDe = new Map(livros.map((l) => [l[0], l[1]]));
  const peso = (id: number) => LIVROS_VARIAVEIS[slugDe.get(id) ?? ''] ?? 1;
  const linhas = [
    ...LIVROS_PROTESTANTE.map(([id, , , , , caps]) => [id, 'protestante', id, caps, peso(id)]),
    ...listaCatolica().map(([id, ordem, caps]) => [id, 'catolica', ordem, caps, peso(id)]),
  ];
  // O peso só é definido na primeira inserção: ajustes feitos depois no banco permanecem.
  await pool.query(
    `INSERT INTO bible_book_lists (book_id, lista, ordem, capitulos, peso) VALUES ?
     ON DUPLICATE KEY UPDATE ordem = VALUES(ordem), capitulos = VALUES(capitulos)`,
    [linhas],
  );
}
