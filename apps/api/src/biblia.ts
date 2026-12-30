import { Hono } from 'hono';
import type { RowDataPacket } from 'mysql2';
import { getPool } from './db.js';

export const biblia = new Hono();

biblia.get('/livros', async (c) => {
  const lista = c.req.query('lista') ?? 'protestante';
  if (lista !== 'protestante' && lista !== 'catolica') return c.json({ erro: 'Lista inválida.' }, 400);
  const [linhas] = await getPool().query<RowDataPacket[]>(
    `SELECT b.id, b.slug, b.nome, b.abreviacao, b.testamento, l.capitulos, l.peso
       FROM bible_book_lists l JOIN bible_books b ON b.id = l.book_id
      WHERE l.lista = ? ORDER BY l.ordem`,
    [lista],
  );
  return c.json({
    lista,
    livros: linhas.map((l) => ({
      id: Number(l.id),
      slug: l.slug,
      nome: l.nome,
      abreviacao: l.abreviacao,
      testamento: l.testamento,
      capitulos: Number(l.capitulos),
      peso: Number(l.peso),
    })),
  });
});
