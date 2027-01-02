import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { listaDeReferencias, montarBlogJson, renderizarMarkdown, minutosDeLeitura, type ArtigoBlog, type CategoriaBlog } from './blog-puro.js';
import { cfg } from './config.js';
import { getPool } from './db.js';
import { repositorioDoGithub, type Repositorio } from './github.js';
import { log } from './log.js';

export const ARQUIVO_BLOG = 'apps/blog/src/data/blog.json';
const ESPERA_MS = 60_000; // junta publicações seguidas em um único envio

let repositorio: Repositorio | null | undefined;
export function usarRepositorio(r: Repositorio | null): void {
  repositorio = r;
}
function repo(): Repositorio | null {
  if (repositorio === undefined) repositorio = repositorioDoGithub();
  return repositorio;
}
export const publicacaoConfigurada = (): boolean => repo() !== null;

const iso = (d: unknown) => new Date(d as string).toISOString();

/** Monta o arquivo do blog a partir do banco: só artigos publicados. */
export async function gerarConteudoDoBlog(): Promise<string> {
  const [cats] = await getPool().query<RowDataPacket[]>('SELECT slug, nome, descricao FROM blog_categories');
  const [arts] = await getPool().query<RowDataPacket[]>(
    `SELECT a.slug, a.titulo, a.resumo, a.corpo_md, a.published_at, a.updated_at, a.autor, a.cor, a.referencias, c.slug AS categoria
       FROM blog_articles a LEFT JOIN blog_categories c ON c.id = a.categoria_id
      WHERE a.status = 'publicado' AND a.published_at IS NOT NULL`,
  );
  const categorias: CategoriaBlog[] = cats.map((c) => ({ slug: c.slug, nome: c.nome, descricao: c.descricao }));
  const artigos: ArtigoBlog[] = arts.map((a) => ({
    slug: a.slug,
    titulo: a.titulo,
    resumo: a.resumo,
    html: renderizarMarkdown(a.corpo_md, cfg.apiUrl),
    categoria: a.categoria ?? null,
    publicadoEm: iso(a.published_at),
    atualizadoEm: iso(a.updated_at),
    minutos: minutosDeLeitura(a.corpo_md),
    autor: a.autor ?? '',
    cor: a.cor ?? null,
    referencias: listaDeReferencias(a.referencias ?? ''),
  }));
  return montarBlogJson(categorias, artigos);
}

/** Pede a atualização do site. Se já houver um pedido aguardando, as mudanças entram nele (um commit só). */
export async function solicitarPublicacao(): Promise<void> {
  const [existe] = await getPool().query<RowDataPacket[]>("SELECT id FROM blog_publishes WHERE status = 'pendente' LIMIT 1");
  if (existe.length === 0) await getPool().query("INSERT INTO blog_publishes (status) VALUES ('pendente')");
  setTimeout(() => void processarPublicacoes(false), ESPERA_MS + 1000).unref?.();
}

let rodando = false;

/** Envia ao GitHub as publicações pendentes que já esperaram o tempo de agrupamento (ou todas, se forcar). */
export async function processarPublicacoes(forcar: boolean): Promise<number> {
  if (rodando) return 0;
  rodando = true;
  try {
    const corte = new Date(Date.now() - (forcar ? 0 : ESPERA_MS));
    const [pend] = await getPool().query<RowDataPacket[]>("SELECT id FROM blog_publishes WHERE status = 'pendente' AND created_at <= ? ORDER BY id", [corte]);
    if (pend.length === 0) return 0;
    const ids = pend.map((p) => Number(p.id));
    const [claim] = await getPool().query<ResultSetHeader>("UPDATE blog_publishes SET status = 'enviando' WHERE id IN (?) AND status = 'pendente'", [ids]);
    if (claim.affectedRows === 0) return 0;
    const principal = ids[ids.length - 1]!;
    try {
      const r = repo();
      if (!r) throw new Error('A publicação ainda não foi configurada (faltam GITHUB_TOKEN e GITHUB_REPO).');
      const conteudo = await gerarConteudoDoBlog();
      const atual = await r.ler(ARQUIVO_BLOG);
      let sha: string | null = null;
      let mudou = false;
      if (!atual || atual.conteudo !== conteudo) {
        sha = await r.gravar(ARQUIVO_BLOG, conteudo, atual?.sha ?? null, 'Atualizar blog');
        mudou = true;
      }
      await getPool().query("UPDATE blog_publishes SET status = 'enviado', concluido_em = ?, commit_sha = ?, mudou = ? WHERE id IN (?)", [new Date(), sha, mudou ? 1 : 0, ids]);
      log.info(`Blog enviado ao GitHub (${mudou ? 'com mudanças' : 'sem mudanças'}).`);
    } catch (e) {
      const msg = e instanceof Error ? e.message.slice(0, 480) : 'Erro desconhecido';
      await getPool().query("UPDATE blog_publishes SET status = 'erro', concluido_em = ?, erro = ? WHERE id IN (?)", [new Date(), msg, ids]);
      log.erro(`Falha ao publicar o blog (pedido ${principal})`, e);
    }
    return ids.length;
  } finally {
    rodando = false;
  }
}

/** Reenvia o último pedido que falhou (botão "Tentar de novo" e cron). */
export async function tentarDeNovo(): Promise<void> {
  await getPool().query("UPDATE blog_publishes SET status = 'pendente', created_at = ?, erro = NULL WHERE status = 'erro'", [new Date(Date.now() - ESPERA_MS - 1000)]);
  await processarPublicacoes(false);
}
