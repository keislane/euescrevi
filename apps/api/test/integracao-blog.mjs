// Integração manual do blog. API em PORT=3999 com GITHUB_FAKE_DIR=/tmp/blogfake e MariaDB de teste.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const API = process.env.API ?? 'http://127.0.0.1:3999';
const DIR = process.env.GITHUB_FAKE_DIR ?? '/tmp/blogfake';
async function pedir(caminho, { metodo = 'GET', corpo, cookie } = {}) {
  const r = await fetch(API + caminho, { method: metodo, headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173', ...(cookie ? { Cookie: cookie } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined });
  return { status: r.status, dados: await r.json().catch(() => ({})), cookie: (r.headers.get('set-cookie') ?? '').split(';')[0] };
}
const ok = (r, s = 200) => assert.equal(r.status, s, JSON.stringify(r.dados));
const arquivo = () => JSON.parse(readFileSync(`${DIR}/apps__blog__src__data__blog.json`, 'utf8'));
const commits = () => (existsSync(`${DIR}/commits.log`) ? readFileSync(`${DIR}/commits.log`, 'utf8').trim().split('\n').length : 0);

const ana = await pedir('/auth/entrar', { metodo: 'POST', corpo: { login: 'ana', senha: 'senha-bem-longa-1' } });
const bia = await pedir('/auth/entrar', { metodo: 'POST', corpo: { login: 'aniv', senha: 'senha-bem-longa-1' } });
ok(ana);
ok(await pedir('/admin/blog/artigos', { cookie: bia.cookie }), 403);
ok(await pedir('/admin/blog/artigos'), 401);

const cat = await pedir('/admin/blog/categorias', { metodo: 'POST', cookie: ana.cookie, corpo: { nome: 'Estudos bíblicos', descricao: 'Para estudar' } });
ok(cat, 201);
assert.equal(cat.dados.slug, 'estudos-biblicos');
const a1 = await pedir('/admin/blog/artigos', { metodo: 'POST', cookie: ana.cookie, corpo: { titulo: 'Por que ler Salmos', corpo: '## Introdução\n\nTexto **bom**.', categoriaId: cat.dados.id } });
ok(a1, 201);
const a2 = await pedir('/admin/blog/artigos', { metodo: 'POST', cookie: ana.cookie, corpo: { titulo: 'Por que ler Salmos', corpo: 'Segundo artigo.' } });
assert.equal(a2.dados.slug, 'por-que-ler-salmos-2');

// Rascunho não vai para o site
ok(await pedir('/admin/blog/enviar-agora', { metodo: 'POST', cookie: ana.cookie }));
assert.equal(existsSync(`${DIR}/apps__blog__src__data__blog.json`) ? arquivo().artigos.length : 3, 3); // 3 artigos de exemplo da migração 022

// Duas publicações seguidas: um commit só
const antes = commits();
ok(await pedir(`/admin/blog/artigos/${a1.dados.id}/publicar`, { metodo: 'POST', cookie: ana.cookie }));
ok(await pedir(`/admin/blog/artigos/${a2.dados.id}/publicar`, { metodo: 'POST', cookie: ana.cookie }));
ok(await pedir('/admin/blog/enviar-agora', { metodo: 'POST', cookie: ana.cookie }));
assert.equal(commits(), antes + 1, 'publicações seguidas viram um commit');
let b = arquivo();
assert.equal(b.artigos.length, 2 + 3);
assert.equal(b.categorias[0].slug, 'estudos-biblicos');
const art1 = b.artigos.find((x) => x.slug === 'por-que-ler-salmos');
assert.match(art1.html, /<h2>Introdução<\/h2>/);
assert.equal(art1.categoria, 'estudos-biblicos');
assert.equal((await pedir('/admin/blog/status', { cookie: ana.cookie })).dados.rotulo, 'Publicado');

// Reenviar sem mudança: não cria commit
ok(await pedir('/admin/blog/enviar-agora', { metodo: 'POST', cookie: ana.cookie }));
assert.equal(commits(), antes + 1, 'sem mudanças não há commit');

// Editar artigo publicado atualiza o site; o slug não muda
ok(await pedir(`/admin/blog/artigos/${a1.dados.id}`, { metodo: 'PUT', cookie: ana.cookie, corpo: { titulo: 'Novo título', corpo: 'Texto novo.', categoriaId: cat.dados.id } }));
ok(await pedir('/admin/blog/enviar-agora', { metodo: 'POST', cookie: ana.cookie }));
b = arquivo();
assert.equal(b.artigos.find((x) => x.slug === 'por-que-ler-salmos').titulo, 'Novo título');

// Despublicar remove do site; apagar categoria tira a categoria
ok(await pedir(`/admin/blog/artigos/${a2.dados.id}/despublicar`, { metodo: 'POST', cookie: ana.cookie }));
ok(await pedir(`/admin/blog/categorias/${cat.dados.id}`, { metodo: 'DELETE', cookie: ana.cookie }));
ok(await pedir('/admin/blog/enviar-agora', { metodo: 'POST', cookie: ana.cookie }));
b = arquivo();
assert.equal(b.artigos.length, 1 + 3);
assert.equal(b.categorias.length, 0);
assert.equal(b.artigos[0].categoria, null);

// Prévia
const pv = await pedir('/admin/blog/previa', { metodo: 'POST', cookie: ana.cookie, corpo: { corpo: 'Olá **mundo**' } });
assert.match(pv.dados.html, /<strong>mundo<\/strong>/);

// Autor, cor, referências bíblicas e curtidas
const a3 = await pedir('/admin/blog/artigos', { metodo: 'POST', cookie: ana.cookie, corpo: { titulo: 'Com extras', corpo: '>>#d9e85b Confie.\n\nTexto.', autor: 'Maria', cor: '#b99af7', referencias: 'João 3:16\nSalmos 23' } });
assert.equal(a3.status, 201);
ok(await pedir(`/admin/blog/artigos/${a3.dados.id}/publicar`, { metodo: 'POST', cookie: ana.cookie }));
ok(await pedir('/admin/blog/enviar-agora', { metodo: 'POST', cookie: ana.cookie }));
const ex = arquivo().artigos.find((x) => x.slug === 'com-extras');
assert.equal(ex.autor, 'Maria');
assert.equal(ex.cor, '#b99af7');
assert.deepEqual(ex.referencias, ['João 3:16', 'Salmos 23']);
assert.match(ex.html, /--q:#d9e85b/);
const c1 = await pedir('/blog/com-extras/curtida', { metodo: 'PUT', cookie: ana.cookie });
assert.equal(c1.dados.curti, true);
assert.equal((await pedir('/blog/com-extras/contagem')).dados.curtidas, 1);
const c2 = await pedir('/blog/com-extras/curtida', { metodo: 'PUT', cookie: ana.cookie });
assert.equal(c2.dados.curti, false);
assert.equal((await pedir('/blog/com-extras/curtida', { metodo: 'PUT' })).status, 401);
console.log('Blog OK');
