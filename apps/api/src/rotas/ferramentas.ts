import { Hono } from 'hono';
import type { RowDataPacket } from 'mysql2';
import { getPool } from '../db.js';
import { referencia } from '../missoes-puro.js';
import { exigeLogin, type Usuario } from '../sessao.js';

export const ferramentas = new Hono<{ Variables: { usuario: Usuario } }>();
ferramentas.use('*', exigeLogin);

/** "O que vou ler hoje?": sorteia um capítulo da lista do perfil. A plataforma não fornece o texto. */
ferramentas.post('/o-que-ler', async (c) => {
  const u = c.get('usuario');
  const [r] = await getPool().query<RowDataPacket[]>(
    'SELECT b.nome, l.capitulos FROM bible_book_lists l JOIN bible_books b ON b.id = l.book_id WHERE l.lista = ?',
    [u.lista],
  );
  const capitulos: Array<{ livro: string; capitulo: number }> = [];
  for (const l of r) for (let n = 1; n <= Number(l.capitulos); n++) capitulos.push({ livro: l.nome as string, capitulo: n });
  if (capitulos.length === 0) return c.json({ erro: 'Lista indisponível.' }, 503);
  const pegar = () => capitulos[Math.floor(Math.random() * capitulos.length)]!;
  const escolhida = pegar();
  // Referências que "flutuam" na tela enquanto o sorteio acontece.
  const flutuantes = Array.from({ length: 14 }, () => {
    const x = pegar();
    return referencia(x.livro, x.capitulo);
  });
  return c.json({ referencia: referencia(escolhida.livro, escolhida.capitulo), livro: escolhida.livro, capitulo: escolhida.capitulo, flutuantes });
});
