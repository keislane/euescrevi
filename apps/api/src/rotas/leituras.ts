import { Hono } from 'hono';
import { z } from 'zod';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { getPool } from '../db.js';
import { dataValida, hojeBrasilia } from '../idade.js';
import { livrosConcluidos, percentualBiblia, progressoPorLivro, type LivroDaLista } from '../leitura.js';
import { log } from '../log.js';
import { permitir } from '../limite.js';
import { recalcularAbertos } from '../ranking.js';
import { exigeLogin, type Usuario } from '../sessao.js';

export const leituras = new Hono<{ Variables: { usuario: Usuario } }>();
leituras.use('*', exigeLogin);

const DATA_MINIMA = '2000-01-01';

const dataSchema = z
  .string()
  .refine(dataValida, 'Data inválida.')
  .refine((d) => d >= DATA_MINIMA, 'Data muito antiga.')
  .refine((d) => d <= hojeBrasilia(), 'Não é possível registrar uma data futura.');

const registroSchema = z.object({
  data: dataSchema.optional(),
  livro: z.number().int().positive().optional(),
  capitulos: z.array(z.number().int().positive()).max(200, 'Registre até 200 capítulos por vez.').optional(),
});

async function listaDe(u: Usuario): Promise<LivroDaLista[]> {
  const [linhas] = await getPool().query<RowDataPacket[]>(
    'SELECT book_id, capitulos, peso FROM bible_book_lists WHERE lista = ? ORDER BY ordem',
    [u.lista],
  );
  return linhas.map((l) => ({ id: Number(l.book_id), capitulos: Number(l.capitulos), peso: Number(l.peso) }));
}

/** POST /leituras: "Eu li" (sem livro) ou livro + capítulos, em uma data (padrão: hoje em Brasília). */
leituras.post('/', async (c) => {
  const u = c.get('usuario');
  const r = registroSchema.safeParse(await c.req.json().catch(() => null));
  if (!r.success) return c.json({ erro: r.error.issues[0]?.message ?? 'Dados inválidos.' }, 400);
  if (!permitir(`leitura:${u.id}`, 60, 60_000)) return c.json({ erro: 'Muitos registros seguidos. Espere um instante.' }, 429);

  const { livro, capitulos } = r.data;
  const data = r.data.data ?? hojeBrasilia();
  if ((livro === undefined) !== (capitulos === undefined) || (capitulos && capitulos.length === 0 && livro !== undefined)) {
    // Sem livro: "Eu li". Com livro, os capítulos são obrigatórios.
    if (livro !== undefined) return c.json({ erro: 'Informe os capítulos lidos.' }, 400);
    if (capitulos !== undefined) return c.json({ erro: 'Informe o livro.' }, 400);
  }

  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    let novosCapitulos = 0;
    if (livro !== undefined && capitulos) {
      const lista = await listaDe(u);
      const item = lista.find((l) => l.id === livro);
      if (!item) {
        await conn.rollback();
        return c.json({ erro: 'Livro inválido.' }, 400);
      }
      const unicos = [...new Set(capitulos)].sort((a, b) => a - b);
      if (unicos.some((n) => n > item.capitulos)) {
        await conn.rollback();
        return c.json({ erro: `Esse livro tem ${item.capitulos} capítulos.` }, 400);
      }
      const [res] = await conn.query<ResultSetHeader>('INSERT IGNORE INTO readings (user_id, book_id, chapter, read_on) VALUES ?', [
        unicos.map((n) => [u.id, livro, n, data]),
      ]);
      novosCapitulos = res.affectedRows;
      await conn.query('INSERT IGNORE INTO reading_days (user_id, read_on, manual) VALUES (?, ?, 0)', [u.id, data]);
    } else {
      // "Eu li" sem capítulos: marca o dia (e marca como manual se o dia já existia por capítulos).
      await conn.query(
        'INSERT INTO reading_days (user_id, read_on, manual) VALUES (?, ?, 1) ON DUPLICATE KEY UPDATE manual = 1',
        [u.id, data],
      );
    }
    await conn.commit();
    await recalcularAbertos(u.id, u.lista);
    return c.json({ ok: true, data, registrados: novosCapitulos });
  } catch (e) {
    await conn.rollback().catch(() => undefined);
    log.erro('Falha ao registrar leitura', e);
    return c.json({ erro: 'Não foi possível registrar agora.' }, 500);
  } finally {
    conn.release();
  }
});

/** GET /leituras?de=AAAA-MM-DD&ate=AAAA-MM-DD: capítulos registrados (padrão: últimos 31 dias). */
leituras.get('/', async (c) => {
  const u = c.get('usuario');
  const ate = c.req.query('ate') ?? hojeBrasilia();
  const de = c.req.query('de') ?? new Date(new Date(`${ate}T12:00:00Z`).getTime() - 31 * 86_400_000).toISOString().slice(0, 10);
  if (!dataValida(de) || !dataValida(ate)) return c.json({ erro: 'Período inválido.' }, 400);
  const [linhas] = await getPool().query<RowDataPacket[]>(
    `SELECT r.id, r.book_id, b.nome, r.chapter, DATE_FORMAT(r.read_on, '%Y-%m-%d') AS data
       FROM readings r JOIN bible_books b ON b.id = r.book_id
      WHERE r.user_id = ? AND r.read_on BETWEEN ? AND ?
      ORDER BY r.read_on DESC, r.book_id, r.chapter LIMIT 1000`,
    [u.id, de, ate],
  );
  return c.json({
    de,
    ate,
    leituras: linhas.map((l) => ({ id: Number(l.id), livro: Number(l.book_id), nome: l.nome, capitulo: Number(l.chapter), data: l.data })),
  });
});

/** DELETE /leituras/:id: apaga um capítulo registrado; o dia some se não sobrar nada nele. */
leituras.delete('/:id{[0-9]+}', async (c) => {
  const u = c.get('usuario');
  const id = Number(c.req.param('id'));
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    const [linhas] = await conn.query<RowDataPacket[]>(
      "SELECT DATE_FORMAT(read_on, '%Y-%m-%d') AS data FROM readings WHERE id = ? AND user_id = ? FOR UPDATE",
      [id, u.id],
    );
    const l = linhas[0];
    if (!l) {
      await conn.rollback();
      return c.json({ erro: 'Registro não encontrado.' }, 404);
    }
    await conn.query('DELETE FROM readings WHERE id = ? AND user_id = ?', [id, u.id]);
    await limparDia(conn, u.id, l.data as string);
    await conn.commit();
    await recalcularAbertos(u.id, u.lista);
    return c.json({ ok: true });
  } catch (e) {
    await conn.rollback().catch(() => undefined);
    log.erro('Falha ao apagar leitura', e);
    return c.json({ erro: 'Não foi possível apagar agora.' }, 500);
  } finally {
    conn.release();
  }
});

/** "4, 5, 6, 9" vira "4-6, 9". */
export function faixas(caps: number[]): string {
  const o = [...new Set(caps)].sort((a, b) => a - b);
  const partes: string[] = [];
  for (let i = 0; i < o.length; ) {
    let j = i;
    while (j + 1 < o.length && o[j + 1] === o[j]! + 1) j++;
    partes.push(j > i ? `${o[i]}-${o[j]}` : `${o[i]}`);
    i = j + 1;
  }
  return partes.join(', ');
}

/** Agrupa as linhas (já em ordem de data decrescente) em dias, cada um com "Livro, 4-20". */
export function agruparPorDia(linhas: { data: string; livro: number; nome: string; capitulo: number }[]): { data: string; itens: string[] }[] {
  const dias = new Map<string, Map<number, { nome: string; caps: number[] }>>();
  for (const l of linhas) {
    const d = dias.get(l.data) ?? new Map<number, { nome: string; caps: number[] }>();
    const b = d.get(l.livro) ?? { nome: l.nome, caps: [] };
    b.caps.push(l.capitulo);
    d.set(l.livro, b);
    dias.set(l.data, d);
  }
  return [...dias.entries()].map(([data, livros]) => ({ data, itens: [...livros.values()].map((b) => `${b.nome}, ${faixas(b.caps)}`) }));
}

/** GET /leituras/historico: tudo o que a pessoa leu, por dia (mais recente primeiro). */
leituras.get('/historico', async (c) => {
  const u = c.get('usuario');
  const [linhas] = await getPool().query<RowDataPacket[]>(
    `SELECT r.book_id, b.nome, r.chapter, DATE_FORMAT(r.read_on, '%Y-%m-%d') AS data
       FROM readings r JOIN bible_books b ON b.id = r.book_id
      WHERE r.user_id = ? ORDER BY r.read_on DESC, r.book_id, r.chapter LIMIT 5000`, [u.id]);
  const [manuais] = await getPool().query<RowDataPacket[]>(
    `SELECT DATE_FORMAT(d.read_on, '%Y-%m-%d') AS data FROM reading_days d
      WHERE d.user_id = ? AND NOT EXISTS (SELECT 1 FROM readings r WHERE r.user_id = d.user_id AND r.read_on = d.read_on) ORDER BY d.read_on DESC LIMIT 2000`, [u.id]);
  const dias = agruparPorDia(linhas.map((l) => ({ data: l.data as string, livro: Number(l.book_id), nome: l.nome as string, capitulo: Number(l.chapter) })));
  for (const m of manuais) dias.push({ data: m.data as string, itens: [] });
  dias.sort((a, b) => b.data.localeCompare(a.data));
  return c.json({ dias });
});

/** GET /leituras/dia/AAAA-MM-DD: o que foi registrado nesse dia (para avisar antes de apagar). */
leituras.get('/dia/:data', async (c) => {
  const u = c.get('usuario');
  const data = c.req.param('data');
  if (!dataValida(data)) return c.json({ erro: 'Data inválida.' }, 400);
  const [linhas] = await getPool().query<RowDataPacket[]>(
    `SELECT r.book_id, b.nome, r.chapter FROM readings r JOIN bible_books b ON b.id = r.book_id WHERE r.user_id = ? AND r.read_on = ? ORDER BY r.book_id, r.chapter`, [u.id, data]);
  return c.json({ itens: agruparPorDia(linhas.map((l) => ({ data, livro: Number(l.book_id), nome: l.nome as string, capitulo: Number(l.chapter) })))[0]?.itens ?? [] });
});

/** DELETE /leituras/dia/AAAA-MM-DD: desmarca o "Eu li" manual; apaga o dia se não restarem capítulos. */
leituras.delete('/dia/:data', async (c) => {
  const u = c.get('usuario');
  const data = c.req.param('data');
  if (!dataValida(data)) return c.json({ erro: 'Data inválida.' }, 400);
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    await conn.query('UPDATE reading_days SET manual = 0 WHERE user_id = ? AND read_on = ?', [u.id, data]);
    // ?tudo=1: a pessoa confirmou que quer apagar também os capítulos registrados nesse dia.
    if (c.req.query('tudo') === '1') await conn.query('DELETE FROM readings WHERE user_id = ? AND read_on = ?', [u.id, data]);
    await limparDia(conn, u.id, data);
    await conn.commit();
    await recalcularAbertos(u.id, u.lista);
    return c.json({ ok: true });
  } catch (e) {
    await conn.rollback().catch(() => undefined);
    log.erro('Falha ao desmarcar dia', e);
    return c.json({ erro: 'Não foi possível desmarcar agora.' }, 500);
  } finally {
    conn.release();
  }
});

async function limparDia(conn: import('mysql2/promise').PoolConnection, userId: number, data: string): Promise<void> {
  await conn.query(
    `DELETE d FROM reading_days d
      WHERE d.user_id = ? AND d.read_on = ? AND d.manual = 0
        AND NOT EXISTS (SELECT 1 FROM readings r WHERE r.user_id = d.user_id AND r.read_on = d.read_on)`,
    [userId, data],
  );
}

/** GET /leituras/dias?mes=AAAA-MM: dias com leitura no mês (calendário). */
leituras.get('/dias', async (c) => {
  const u = c.get('usuario');
  const mes = c.req.query('mes') ?? hojeBrasilia().slice(0, 7);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) return c.json({ erro: 'Mês inválido.' }, 400);
  const [linhas] = await getPool().query<RowDataPacket[]>(
    "SELECT DATE_FORMAT(read_on, '%Y-%m-%d') AS data, manual FROM reading_days WHERE user_id = ? AND DATE_FORMAT(read_on, '%Y-%m') = ? ORDER BY read_on",
    [u.id, mes],
  );
  return c.json({ mes, dias: linhas.map((l) => l.data as string), manuais: linhas.filter((l) => Boolean(l.manual)).map((l) => l.data as string) });
});

/** GET /leituras/resumo: totais pessoais (dias, capítulos, percentual, livros por temporada, progresso por livro). */
leituras.get('/resumo', async (c) => {
  const u = c.get('usuario');
  const lista = await listaDe(u);
  const hojeIso = hojeBrasilia();
  const dow = (new Date(`${hojeIso}T00:00:00Z`).getUTCDay() + 6) % 7;
  const inicioSemana = new Date(Date.parse(`${hojeIso}T00:00:00Z`) - dow * 86_400_000).toISOString().slice(0, 10);
  const [noMes, naSemana] = await Promise.all([
    getPool().query<RowDataPacket[]>('SELECT COUNT(DISTINCT book_id, chapter) AS n FROM readings WHERE user_id = ? AND read_on BETWEEN ? AND ?', [u.id, `${hojeIso.slice(0, 8)}01`, hojeIso]),
    getPool().query<RowDataPacket[]>('SELECT COUNT(DISTINCT book_id, chapter) AS n FROM readings WHERE user_id = ? AND read_on BETWEEN ? AND ?', [u.id, inicioSemana, hojeIso]),
  ]);
  const [dias, unicos, porAno] = await Promise.all([
    getPool().query<RowDataPacket[]>('SELECT COUNT(*) AS n FROM reading_days WHERE user_id = ?', [u.id]),
    getPool().query<RowDataPacket[]>('SELECT book_id, chapter FROM readings WHERE user_id = ? GROUP BY book_id, chapter', [u.id]),
    getPool().query<RowDataPacket[]>(
      `SELECT book_id, chapter, YEAR(read_on) AS ano, DATE_FORMAT(MIN(read_on), '%Y-%m-%d') AS primeira
         FROM readings WHERE user_id = ? GROUP BY book_id, chapter, YEAR(read_on)`,
      [u.id],
    ),
  ]);
  const lidos = unicos[0].map((l) => ({ livro: Number(l.book_id), capitulo: Number(l.chapter) }));
  const naTemporada = porAno[0].map((l) => ({
    livro: Number(l.book_id),
    capitulo: Number(l.chapter),
    ano: Number(l.ano),
    primeira: l.primeira as string,
  }));
  const progresso = progressoPorLivro(lidos, lista);
  const anoAtual = Number(hojeBrasilia().slice(0, 4));
  const anos = [...new Set(naTemporada.map((l) => l.ano))].sort((a, b) => b - a);
  const temporadas = anos.map((ano) => ({ ano, livrosConcluidos: livrosConcluidos(naTemporada, lista, ano).length }));
  return c.json({
    diasLidos: Number(dias[0][0]?.n ?? 0),
    capitulosLidos: progresso.reduce((s, p) => s + p.lidos, 0),
    capitulosMes: Number(noMes[0][0]?.n ?? 0),
    capitulosSemana: Number(naSemana[0][0]?.n ?? 0),
    percentualBiblia: percentualBiblia(progresso, lista),
    lista: u.lista,
    temporadaAtual: { ano: anoAtual, concluidos: livrosConcluidos(naTemporada, lista, anoAtual) },
    temporadas,
    progresso,
  });
});
