import { Hono } from 'hono';
import { z } from 'zod';
import type { RowDataPacket } from 'mysql2';
import { coresPorUsername } from '../cores.js';
import { getPool } from '../db.js';
import { hojeBrasilia } from '../idade.js';
import { classificar, intervaloDeChave, periodosDe, type Periodo } from '../periodos.js';
import { PERIODOS, TIPOS, type Tipo } from '../ranking.js';
import { exigeLogin, type Usuario } from '../sessao.js';

export const rankings = new Hono<{ Variables: { usuario: Usuario } }>();
rankings.use('*', exigeLogin);

rankings.get('/participacao', async (c) => {
  const u = c.get('usuario');
  const [r] = await getPool().query<RowDataPacket[]>('SELECT frequencia, livros FROM ranking_optin WHERE user_id = ?', [u.id]);
  return c.json({ frequencia: Boolean(r[0]?.frequencia), livros: Boolean(r[0]?.livros) });
});

const participacaoSchema = z.object({ frequencia: z.boolean(), livros: z.boolean() });

rankings.put('/participacao', async (c) => {
  const u = c.get('usuario');
  const r = participacaoSchema.safeParse(await c.req.json().catch(() => null));
  if (!r.success) return c.json({ erro: 'Dados inválidos.' }, 400);
  await getPool().query(
    'INSERT INTO ranking_optin (user_id, frequencia, livros) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE frequencia = VALUES(frequencia), livros = VALUES(livros)',
    [u.id, r.data.frequencia ? 1 : 0, r.data.livros ? 1 : 0],
  );
  return c.json(r.data);
});

/** GET /rankings/frequencia|livros?periodo=semana|mes|ano&chave=2026-W53 */
rankings.get('/:tipo{frequencia|livros}', async (c) => {
  const u = c.get('usuario');
  const tipo = c.req.param('tipo') as Tipo;
  if (!TIPOS.includes(tipo)) return c.json({ erro: 'Ranking inválido.' }, 400);
  const periodo = (c.req.query('periodo') ?? 'semana') as Periodo;
  if (!PERIODOS.includes(periodo)) return c.json({ erro: 'Período inválido.' }, 400);
  const hoje = hojeBrasilia();
  const chave = c.req.query('chave') ?? periodosDe(hoje)[periodo].chave;
  const i = intervaloDeChave(periodo, chave);
  if (!i) return c.json({ erro: 'Período inválido.' }, 400);
  if (i.inicio > hoje) return c.json({ erro: 'Esse período ainda não começou.' }, 400);
  const aberto = i.fim >= hoje;

  const [meu] = await getPool().query<RowDataPacket[]>(
    'SELECT valor FROM ranking_entries WHERE tipo = ? AND periodo = ? AND chave = ? AND user_id = ?',
    [tipo, periodo, i.chave, u.id],
  );
  const meuValor = Number(meu[0]?.valor ?? 0);
  const base = { tipo, periodo, chave: i.chave, inicio: i.inicio, fim: i.fim, aberto, meuValor };

  // O ranking anual só aparece depois de 1º de janeiro do ano seguinte; os totais pessoais ficam sempre visíveis.
  if (periodo === 'ano' && aberto) return c.json({ ...base, oculto: true });

  const [linhas] = await getPool().query<RowDataPacket[]>(
    `SELECT e.user_id, e.valor, u.username, u.display_name
       FROM ranking_entries e
       JOIN users u ON u.id = e.user_id AND u.status = 'ativo'
       LEFT JOIN ranking_optin o ON o.user_id = e.user_id
      WHERE e.tipo = ? AND e.periodo = ? AND e.chave = ? AND e.valor > 0
        AND COALESCE(e.participa, o.${tipo}, 0) = 1
      ORDER BY e.valor DESC, u.display_name`,
    [tipo, periodo, i.chave],
  );
  const todos = classificar(linhas.map((l) => ({ id: Number(l.user_id), valor: Number(l.valor), nome: l.display_name as string, username: l.username as string })));
  const cores = await coresPorUsername(todos.filter((x) => x.posicao <= 3).map((x) => x.item.username).concat(todos.filter((x) => x.item.id === u.id).map((x) => x.item.username)));
  const mostrar = (x: (typeof todos)[number]) => ({ posicao: x.posicao, nome: x.item.nome, username: x.item.username, cor: cores.get(x.item.username) ?? null, valor: x.item.valor, eu: x.item.id === u.id });
  const minha = todos.find((x) => x.item.id === u.id);
  return c.json({
    ...base,
    participantes: todos.length,
    podio: todos.filter((x) => x.posicao <= 3).slice(0, 30).map(mostrar),
    minhaPosicao: minha ? mostrar(minha) : null,
    // Destaque: quem ficou em 1º; não existe em período sem leitura.
    destaque: aberto ? null : todos.filter((x) => x.posicao === 1).map((x) => x.item.nome),
  });
});
