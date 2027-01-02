import { Hono } from 'hono';
import type { RowDataPacket } from 'mysql2';
import { calcularClubeAno, rankingClubeAno } from '../clube-ano.js';
import { cfg } from '../config.js';
import { coresPorUsername } from '../cores.js';
import { getPool } from '../db.js';
import { exigeLogin, type Usuario } from '../sessao.js';

export const clubes = new Hono<{ Variables: { usuario: Usuario } }>();
clubes.use('*', exigeLogin);

const SLUG_ANO = '/biblia-em-1-ano';

async function listas() {
  const [linhas] = await getPool().query<RowDataPacket[]>('SELECT book_id, lista, capitulos, peso FROM bible_book_lists');
  const saida = { protestante: [] as Array<{ id: number; capitulos: number; peso: number }>, catolica: [] as Array<{ id: number; capitulos: number; peso: number }> };
  for (const l of linhas) saida[l.lista as 'protestante' | 'catolica'].push({ id: Number(l.book_id), capitulos: Number(l.capitulos), peso: Number(l.peso) });
  return saida;
}

/** GET /clubes/biblia-em-1-ano: o meu progresso e o ranking do clube oficial. */
clubes.get(SLUG_ANO, async (c) => {
  const u = c.get('usuario');
  const ano = cfg.anoClubeOficial;
  const [membros] = await getPool().query<RowDataPacket[]>(
    `SELECT u.id, u.username, u.display_name, u.bible_list, u.cor_perfil
       FROM year_club_members m JOIN users u ON u.id = m.user_id AND u.status = 'ativo'
      WHERE m.ano = ?`,
    [ano],
  );
  const [lidos] = await getPool().query<RowDataPacket[]>(
    `SELECT r.user_id, r.book_id, r.chapter, DATE_FORMAT(MIN(r.read_on), '%Y-%m-%d') AS primeira
       FROM readings r JOIN year_club_members m ON m.user_id = r.user_id AND m.ano = ?
      WHERE r.read_on BETWEEN ? AND ?
      GROUP BY r.user_id, r.book_id, r.chapter`,
    [ano, `${ano}-01-01`, `${ano}-12-31`],
  );
  const calculado = calcularClubeAno(
    lidos.map((l) => ({ user: Number(l.user_id), livro: Number(l.book_id), capitulo: Number(l.chapter), primeira: l.primeira as string })),
    await listas(),
    membros.map((m) => ({ id: Number(m.id), nome: m.display_name as string, username: m.username as string, lista: m.bible_list as 'protestante' | 'catolica' })),
  );
  const ranking = rankingClubeAno(calculado);
  const eu = calculado.find((x) => x.id === u.id) ?? null;
  const minha = ranking.find((x) => x.item.id === u.id);
  const coresB = await coresPorUsername(ranking.slice(0, 100).map((x) => x.item.username));
  return c.json({
    ano,
    participando: eu !== null,
    participantes: membros.length,
    iniciais: membros.slice(0, 3).map((m) => String(m.display_name).slice(0, 1).toUpperCase()),
    cores: membros.slice(0, 3).map((m) => (m.cor_perfil as string | null) ?? null),
    meu: eu && { lidos: eu.lidos, total: eu.total, percentual: eu.percentual, trilha: eu.trilha, concluiuEm: eu.concluiuEm },
    minhaPosicao: minha ? minha.posicao : null,
    ranking: ranking.slice(0, 100).map((x) => ({
      posicao: x.posicao,
      nome: x.item.nome,
      username: x.item.username,
      cor: coresB.get(x.item.username) ?? null,
      trilha: x.item.trilha,
      percentual: x.item.percentual,
      concluiuEm: x.item.concluiuEm,
      eu: x.item.id === u.id,
    })),
  });
});

/** Participar e sair têm efeito imediato; o progresso é calculado, então quem volta recupera o que tinha. */
clubes.post(`${SLUG_ANO}/participar`, async (c) => {
  const u = c.get('usuario');
  await getPool().query('INSERT IGNORE INTO year_club_members (ano, user_id) VALUES (?, ?)', [cfg.anoClubeOficial, u.id]);
  return c.json({ ok: true });
});

clubes.delete(`${SLUG_ANO}/participar`, async (c) => {
  const u = c.get('usuario');
  await getPool().query('DELETE FROM year_club_members WHERE ano = ? AND user_id = ?', [cfg.anoClubeOficial, u.id]);
  return c.json({ ok: true });
});
