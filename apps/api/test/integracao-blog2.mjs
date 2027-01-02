// Integração manual: imagens dos artigos e comentários do blog.
import assert from 'node:assert/strict';
const API = process.env.API ?? 'http://127.0.0.1:3999';
async function pedir(caminho, { metodo = 'GET', corpo, cookie, origem = 'http://localhost:5173' } = {}) {
  const r = await fetch(API + caminho, { method: metodo, headers: { 'Content-Type': 'application/json', Origin: origem, ...(cookie ? { Cookie: cookie } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined });
  const tipo = r.headers.get('content-type') ?? '';
  return { status: r.status, dados: tipo.includes('json') ? await r.json().catch(() => ({})) : Buffer.from(await r.arrayBuffer()), tipo, cache: r.headers.get('cache-control'), cookie: (r.headers.get('set-cookie') ?? '').split(';')[0] };
}
const ok = (r, s = 200) => assert.equal(r.status, s, JSON.stringify(r.dados));
const ana = await pedir('/auth/entrar', { metodo: 'POST', corpo: { login: 'ana', senha: 'senha-bem-longa-1' } });
const bia = await pedir('/auth/entrar', { metodo: 'POST', corpo: { login: 'aniv', senha: 'senha-bem-longa-1' } });

// PNG mínimo válido (1x1)
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAHnOcZQAAAABJRU5ErkJggg==' + 'A'.repeat(100), 'base64');
png.write('\x89PNG', 0, 'latin1');
const bom = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(200, 1)]);

ok(await pedir('/admin/blog/imagens', { metodo: 'POST', cookie: bia.cookie, corpo: { nome: 'x.png', dados: bom.toString('base64') } }), 403);
ok(await pedir('/admin/blog/imagens', { metodo: 'POST', cookie: ana.cookie, corpo: { nome: 'x.exe', dados: Buffer.alloc(300, 7).toString('base64') } }), 400);
const up = await pedir('/admin/blog/imagens', { metodo: 'POST', cookie: ana.cookie, corpo: { nome: 'foto.png', dados: bom.toString('base64') } });
ok(up, 201);
assert.match(up.dados.markdown, /img:[a-f0-9]{20}\)/);
const img = await pedir(`/blog/img/${up.dados.id}`);
ok(img);
assert.equal(img.tipo, 'image/png');
assert.match(img.cache, /immutable/);
ok(await pedir('/blog/img/' + 'f'.repeat(20)), 404);

// Artigo com imagem: a prévia só mostra a nossa
const prev = await pedir('/admin/blog/previa', { metodo: 'POST', cookie: ana.cookie, corpo: { corpo: `Texto\n\n![legenda](img:${up.dados.id})\n\n![externa](https://x.com/a.png)` } });
ok(prev);
assert.ok(prev.dados.html.includes(`/blog/img/${up.dados.id}`));
assert.ok(!prev.dados.html.includes('x.com'));

// (o teste de administração geral deixou os avisos em "nenhum")
ok(await pedir('/eu/preferencias', { metodo: 'PUT', cookie: ana.cookie, corpo: { adminAvisos: 'cada' } }));
// Comentários: artigo publicado
const cat = await pedir('/admin/blog/categorias', { metodo: 'POST', cookie: ana.cookie, corpo: { nome: 'Teste Comentários' } });
const art = await pedir('/admin/blog/artigos', { metodo: 'POST', cookie: ana.cookie, corpo: { titulo: 'Artigo comentado', corpo: 'Olá mundo.', categoriaId: cat.dados.id ?? null } });
ok(art, 201);
const slug = art.dados.slug;
ok(await pedir(`/blog/${slug}/comentarios`, { metodo: 'POST', cookie: bia.cookie, corpo: { texto: 'Cedo demais' } }), 404); // rascunho: não existe para o público
ok(await pedir(`/admin/blog/artigos/${art.dados.id}/publicar`, { metodo: 'POST', cookie: ana.cookie }));

// Origem do blog pode ler a contagem e, logado, comentar
const blogOrigem = 'http://localhost:4321';
assert.equal((await pedir(`/blog/${slug}/contagem`, { origem: blogOrigem })).dados.total, 0);
ok(await pedir(`/blog/${slug}/comentarios`), 401); // visitante não lê
ok(await pedir(`/blog/${slug}/comentarios`, { metodo: 'POST', cookie: bia.cookie, corpo: { texto: 'Que lindo!' }, origem: blogOrigem }), 201);
ok(await pedir(`/blog/${slug}/comentarios`, { metodo: 'POST', cookie: bia.cookie, corpo: { texto: ' ' } }), 400);
ok(await pedir(`/blog/${slug}/comentarios`, { metodo: 'POST', cookie: bia.cookie, corpo: { texto: 'x' }, origem: 'https://malvado.com' }), 403);
assert.equal((await pedir(`/blog/${slug}/contagem`)).dados.total, 1);
const lista = await pedir(`/blog/${slug}/comentarios`, { cookie: ana.cookie });
assert.equal(lista.dados.comentarios.length, 1);
assert.equal(lista.dados.comentarios[0].meu, false);
const mine = (await pedir(`/blog/${slug}/comentarios`, { cookie: bia.cookie })).dados.comentarios[0];
assert.equal(mine.meu, true);
// A administração foi avisada
assert.ok(JSON.stringify((await pedir('/notificacoes', { cookie: ana.cookie })).dados).includes('Novo comentário no blog'));

// Moderação
ok(await pedir('/admin/blog/comentarios', { cookie: bia.cookie }), 403);
const ml = await pedir('/admin/blog/comentarios', { cookie: ana.cookie });
assert.equal(ml.dados.comentarios.length, 1);
ok(await pedir(`/admin/blog/comentarios/${mine.id}/oculto`, { metodo: 'PUT', cookie: ana.cookie, corpo: { oculto: true } }));
assert.equal((await pedir(`/blog/${slug}/contagem`)).dados.total, 0);
assert.equal((await pedir(`/blog/${slug}/comentarios`, { cookie: ana.cookie })).dados.comentarios.length, 0);
ok(await pedir(`/admin/blog/comentarios/${mine.id}/oculto`, { metodo: 'PUT', cookie: ana.cookie, corpo: { oculto: false } }));
ok(await pedir(`/blog/comentarios/${mine.id}`, { metodo: 'DELETE', cookie: ana.cookie }), 404); // só o dono apaga o próprio
ok(await pedir(`/blog/comentarios/${mine.id}`, { metodo: 'DELETE', cookie: bia.cookie }));
console.log('Blog2 OK');

// ---- blog dentro do app: lista e leitura públicas ----
{
  const l = await pedir('/blog/lista/artigos');
  ok(l);
  assert.ok(l.dados.artigos.length >= 3, 'os exemplos entram publicados');
  const ex = l.dados.artigos.find((a) => a.slug === 'exemplo-quando-deus-nos-ensina-a-esperar');
  assert.ok(ex && ex.cor === '#75d9d2');
  const d = await pedir('/blog/lista/artigos/exemplo-quando-deus-nos-ensina-a-esperar');
  ok(d);
  assert.ok(d.dados.html.includes('class="destaque"'));
  assert.deepEqual(d.dados.referencias, ['Salmos 27', 'Isaías 40']);
  ok(await pedir('/blog/lista/artigos/nao-existe'), 404);
  console.log('Blog no app OK');
}

// ---- sino do blog ----
{
  ok(await pedir('/blog/aviso'), 401);
  assert.equal((await pedir('/blog/aviso', { cookie: bia.cookie })).dados.ativo, false);
  ok(await pedir('/blog/aviso', { metodo: 'PUT', cookie: bia.cookie, corpo: { ativo: true } }));
  assert.equal((await pedir('/blog/aviso', { cookie: bia.cookie })).dados.ativo, true);
  const novo = await pedir('/admin/blog/artigos', { metodo: 'POST', cookie: ana.cookie, corpo: { titulo: 'Texto do sino', corpo: 'Olá.' } });
  ok(novo, 201);
  ok(await pedir(`/admin/blog/artigos/${novo.dados.id}/publicar`, { metodo: 'POST', cookie: ana.cookie, corpo: {} }));
  await new Promise((r) => setTimeout(r, 400));
  const n = await pedir('/notificacoes', { cookie: bia.cookie });
  assert.ok(n.dados.notificacoes.some((x) => x.tipo === 'blog_novo' && x.link.startsWith('/blog/')), JSON.stringify(n.dados).slice(0, 300));
  console.log('Sino do blog OK');
}

{
  const b = await pedir('/blog/lista/busca?q=' + encodeURIComponent('espera'));
  ok(b);
  assert.ok(b.dados.artigos.some((a) => a.slug === 'exemplo-quando-deus-nos-ensina-a-esperar'));
  assert.deepEqual((await pedir('/blog/lista/busca?q=a')).dados.artigos, []);
  console.log('Busca do blog OK');
}
