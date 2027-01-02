import type { RowDataPacket } from 'mysql2';
import { rankingClube, desempenhoLivros, type Desempenho, type Membro } from './clube.js';
import { getPool } from './db.js';

export interface Clube {
  id: number;
  nome: string;
  descricao: string;
  tipo: 'frequencia' | 'livros';
  privacidade: 'publico' | 'privado';
  lista: 'protestante' | 'catolica' | null;
  livro: number | null;
  inicio: string;
  fim: string;
  status: 'ativo' | 'encerrado';
  criadoPor: number;
  cor: string | null;
}

const COLUNAS = `id, nome, descricao, tipo, privacidade, lista, book_id, status, created_by, cor,
  DATE_FORMAT(inicio, '%Y-%m-%d') AS inicio, DATE_FORMAT(fim, '%Y-%m-%d') AS fim`;

function paraClube(r: RowDataPacket): Clube {
  return {
    id: Number(r.id),
    nome: r.nome,
    descricao: r.descricao,
    tipo: r.tipo,
    privacidade: r.privacidade,
    lista: r.lista,
    livro: r.book_id === null ? null : Number(r.book_id),
    inicio: r.inicio,
    fim: r.fim,
    status: r.status,
    criadoPor: Number(r.created_by),
    cor: (r.cor as string | null) ?? null,
  };
}

export async function carregarClube(id: number): Promise<Clube | null> {
  const [r] = await getPool().query<RowDataPacket[]>(`SELECT ${COLUNAS} FROM clubs WHERE id = ?`, [id]);
  return r[0] ? paraClube(r[0]) : null;
}

export async function clubesDaPessoa(userId: number): Promise<Array<Clube & { papel: string }>> {
  const [r] = await getPool().query<RowDataPacket[]>(
    `SELECT c.id, c.nome, c.descricao, c.tipo, c.privacidade, c.lista, c.book_id, c.status, c.created_by, c.cor,
            DATE_FORMAT(c.inicio, '%Y-%m-%d') AS inicio, DATE_FORMAT(c.fim, '%Y-%m-%d') AS fim, m.papel
       FROM club_members m JOIN clubs c ON c.id = m.club_id WHERE m.user_id = ? ORDER BY c.status, c.fim`,
    [userId],
  );
  return r.map((x) => ({ ...paraClube(x), papel: x.papel as string }));
}

export async function membrosDoClube(clubId: number) {
  const [r] = await getPool().query<RowDataPacket[]>(
    `SELECT u.id, u.username, u.display_name, m.papel, DATE_FORMAT(m.joined_at, '%Y-%m-%d %H:%i:%s.%f') AS entrou
       FROM club_members m JOIN users u ON u.id = m.user_id AND u.status = 'ativo'
      WHERE m.club_id = ?`,
    [clubId],
  );
  return r.map((x) => ({ id: Number(x.id), nome: x.display_name as string, username: x.username as string, papel: x.papel as 'admin' | 'coadmin' | 'membro', entrou: x.entrou as string }));
}

/** Livros do clube (de 1 a 4), na ordem escolhida, com o número de capítulos de cada um. */
export async function livrosDoClube(clube: Clube): Promise<Array<{ id: number; nome: string; capitulos: number }>> {
  const [r] = await getPool().query<RowDataPacket[]>(
    `SELECT b.id, b.nome, l.capitulos
       FROM club_books cb JOIN bible_books b ON b.id = cb.book_id JOIN bible_book_lists l ON l.book_id = b.id AND l.lista = ?
      WHERE cb.club_id = ? ORDER BY cb.ordem`,
    [clube.lista, clube.id],
  );
  return r.map((x) => ({ id: Number(x.id), nome: x.nome as string, capitulos: Number(x.capitulos) }));
}

/** Desempenho de cada membro: dias lidos no período (frequência) ou capítulos dos livros (livros). */
export async function desempenhoDoClube(clube: Clube): Promise<Map<number, Desempenho>> {
  const saida = new Map<number, Desempenho>();
  if (clube.tipo === 'frequencia') {
    const [r] = await getPool().query<RowDataPacket[]>(
      `SELECT m.user_id, COUNT(d.read_on) AS n
         FROM club_members m LEFT JOIN reading_days d ON d.user_id = m.user_id AND d.read_on BETWEEN ? AND ?
        WHERE m.club_id = ? GROUP BY m.user_id`,
      [clube.inicio, clube.fim, clube.id],
    );
    for (const x of r) saida.set(Number(x.user_id), { valor: Number(x.n) });
    return saida;
  }
  const livros = await livrosDoClube(clube);
  if (livros.length === 0) return saida;
  // Cada (livro, capítulo) vira um número único em uma fila só: os capítulos de todos os livros juntos.
  const inicioDoLivro = new Map<number, { base: number; capitulos: number }>();
  let total = 0;
  for (const l of livros) { inicioDoLivro.set(l.id, { base: total, capitulos: l.capitulos }); total += l.capitulos; }
  const [r] = await getPool().query<RowDataPacket[]>(
    `SELECT m.user_id, r.book_id, r.chapter, DATE_FORMAT(MIN(r.read_on), '%Y-%m-%d') AS primeira
       FROM club_members m
       JOIN readings r ON r.user_id = m.user_id AND r.book_id IN (?)
        AND r.read_on BETWEEN GREATEST(m.joined_on, ?) AND ?
      WHERE m.club_id = ? GROUP BY m.user_id, r.book_id, r.chapter`,
    [livros.map((l) => l.id), clube.inicio, clube.fim, clube.id],
  );
  return desempenhoLivros(
    r.flatMap((x) => {
      const livro = inicioDoLivro.get(Number(x.book_id));
      const cap = Number(x.chapter);
      return livro && cap >= 1 && cap <= livro.capitulos ? [{ user: Number(x.user_id), capitulo: livro.base + cap, primeira: x.primeira as string }] : [];
    }),
    total,
  );
}

export async function rankingDoClube(clube: Clube) {
  const membros: Membro[] = (await membrosDoClube(clube.id)).map(({ id, nome, username }) => ({ id, nome, username }));
  return rankingClube(membros, await desempenhoDoClube(clube));
}
