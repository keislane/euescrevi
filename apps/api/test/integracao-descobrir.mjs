// Integração manual do Descobrir e da Estante (precisa de BUSCA_FAKE=1 na API).
import assert from 'node:assert/strict';
const API = process.env.API ?? 'http://127.0.0.1:3999';
async function pedir(caminho, { metodo = 'GET', corpo, cookie } = {}) {
  const r = await fetch(API + caminho, { method: metodo, headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173', ...(cookie ? { Cookie: cookie } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined });
  return { status: r.status, dados: await r.json().catch(() => ({})), cookie: (r.headers.get('set-cookie') ?? '').split(';')[0] };
}
const ok = (r, s = 200) => assert.equal(r.status, s, JSON.stringify(r.dados));
const ana = await pedir('/auth/entrar', { metodo: 'POST', corpo: { login: 'ana', senha: 'senha-bem-longa-1' } });
const bia = await pedir('/auth/entrar', { metodo: 'POST', corpo: { login: 'aniv', senha: 'senha-bem-longa-1' } });
const A = ana.cookie, B = bia.cookie;

ok(await pedir('/descobrir/buscar?categoria=livros&q=abc'), 401);
ok(await pedir('/descobrir/buscar?categoria=livros&q=a', { cookie: A }), 400);

// Prévia pública começa vazia e não exige login
const vazia = await pedir('/publico/descobrir/previa/livros');
ok(vazia);
assert.deepEqual(vazia.dados.obras, []);

// Busca -> recomendar
const busca = await pedir('/descobrir/buscar?categoria=livros&q=Salmos', { cookie: A });
ok(busca);
assert.ok(busca.dados.obras[0].ref);
const [o1, o2] = busca.dados.obras;
const r1 = await pedir('/descobrir/recomendar', { metodo: 'POST', cookie: A, corpo: { ref: o1.ref } });
ok(r1, 201);
ok(await pedir('/descobrir/recomendar', { metodo: 'POST', cookie: A, corpo: { ref: 'forjado.assinatura' } }), 400);
// Duplicata: a Bia tenta o mesmo título e recebe a existente
const dup = await pedir('/descobrir/recomendar', { metodo: 'POST', cookie: B, corpo: { ref: o1.ref } });
ok(dup);
assert.equal(dup.dados.existente, true);
assert.equal(dup.dados.id, r1.dados.id);
const id = r1.dados.id;

// UP alterna; "Eu também recomendo"; comentários
assert.equal((await pedir(`/descobrir/obras/${id}/up`, { metodo: 'POST', cookie: B })).dados.ups, 1);
assert.equal((await pedir(`/descobrir/obras/${id}/up`, { metodo: 'POST', cookie: A })).dados.ups, 2);
assert.equal((await pedir(`/descobrir/obras/${id}/up`, { metodo: 'POST', cookie: A })).dados.ups, 1);
ok(await pedir(`/descobrir/obras/${id}/recomendo`, { metodo: 'PUT', cookie: B, corpo: { texto: 'Me ajudou muito.' } }));
const com = await pedir(`/descobrir/obras/${id}/comentarios`, { metodo: 'POST', cookie: B, corpo: { texto: 'Lindo!' } });
ok(com, 201);
ok(await pedir(`/descobrir/obras/${id}/comentarios`, { metodo: 'POST', cookie: B, corpo: { texto: '   ' } }), 400);
const det = await pedir(`/descobrir/obras/${id}`, { cookie: A });
ok(det);
assert.equal(det.dados.recomendacoes[0].texto, 'Me ajudou muito.');
assert.equal(det.dados.comentarios.length, 1);
assert.equal(det.dados.obra.recomendadaPor.length > 0, true);

// A prévia pública mostra só título, autor, UPs e comentários (sem quem recomendou)
const prev = await pedir('/publico/descobrir/previa/livros');
assert.deepEqual(Object.keys(prev.dados.obras[0]).sort(), ['ano', 'autor', 'comentarios', 'titulo', 'ups']);
assert.equal(prev.dados.obras[0].ups, 1);
assert.equal(prev.dados.obras[0].comentarios, 1);

// Ordenação por UPs e limite de 3 na prévia
for (const n of [2]) { const x = await pedir('/descobrir/buscar?categoria=livros&q=Outro', { cookie: A }); for (const o of x.dados.obras) ok(await pedir('/descobrir/recomendar', { metodo: 'POST', cookie: A, corpo: { ref: o.ref } }), 201); }
ok(await pedir('/descobrir/recomendar', { metodo: 'POST', cookie: A, corpo: { ref: o2.ref } }), 201);
assert.equal((await pedir('/publico/descobrir/previa/livros')).dados.obras.length, 3);
assert.equal((await pedir('/descobrir/categoria/livros', { cookie: B })).dados.obras[0].id, id);

// Categoria errada / outras categorias
ok(await pedir('/publico/descobrir/previa/xyz'), 404);
const filme = await pedir('/descobrir/buscar?categoria=filmes&q=Ben', { cookie: A });
ok(filme);
ok(await pedir('/descobrir/recomendar', { metodo: 'POST', cookie: A, corpo: { ref: filme.dados.obras[0].ref } }), 201);

// Pedido de obra faltante -> admin inclui em nome de quem pediu
ok(await pedir('/descobrir/pedidos', { metodo: 'POST', cookie: B, corpo: { categoria: 'musicas', texto: 'Canção rara de teste' } }), 201);
ok(await pedir('/admin/descobrir/pedidos', { cookie: B }), 403);
const peds = await pedir('/admin/descobrir/pedidos', { cookie: A });
assert.equal(peds.dados.pedidos.length, 1);
const mus = await pedir('/descobrir/buscar?categoria=musicas&q=Rara', { cookie: A });
ok(await pedir(`/admin/descobrir/pedidos/${peds.dados.pedidos[0].id}/incluir`, { metodo: 'POST', cookie: A, corpo: { ref: filme.dados.obras[1].ref } }), 400); // categoria errada
ok(await pedir(`/admin/descobrir/pedidos/${peds.dados.pedidos[0].id}/incluir`, { metodo: 'POST', cookie: A, corpo: { ref: mus.dados.obras[0].ref } }));
const lm = await pedir('/descobrir/categoria/musicas', { cookie: A });
assert.equal(lm.dados.obras.length, 1);
assert.match(lm.dados.obras[0].recomendadaPor, /./);
assert.equal((await pedir('/admin/descobrir/pedidos', { cookie: A })).dados.pedidos.length, 0);
const notif = await pedir('/notificacoes', { cookie: B });
assert.ok(JSON.stringify(notif.dados).includes('Sua obra foi incluída'));

// Moderação: ocultar some da lista e da prévia; comentário oculto some
ok(await pedir(`/admin/descobrir/comentarios/${com.dados.id}/oculto`, { metodo: 'PUT', cookie: A, corpo: { oculto: true } }));
assert.equal((await pedir(`/descobrir/obras/${id}`, { cookie: A })).dados.comentarios.length, 0);
ok(await pedir(`/admin/descobrir/obras/${id}/oculta`, { metodo: 'PUT', cookie: A, corpo: { oculta: true } }));
assert.ok(!(await pedir('/publico/descobrir/previa/livros')).dados.obras.some((x) => x.titulo === o1.titulo));
ok(await pedir(`/descobrir/obras/${id}`, { cookie: A }), 404);
ok(await pedir('/descobrir/recomendar', { metodo: 'POST', cookie: B, corpo: { ref: o1.ref } }), 409);

// Estante
ok(await pedir('/estante', { metodo: 'POST', cookie: A, corpo: { ref: o1.ref, colecao: 'quero' } }), 201);
ok(await pedir('/estante', { metodo: 'POST', cookie: A, corpo: { ref: o1.ref, colecao: 'feito' } }), 201); // move, não duplica
const est = await pedir('/estante/livros', { cookie: A });
assert.equal(est.dados.colecoes[0].nome, 'Livros que li');
assert.equal(est.dados.colecoes[0].itens.length, 1);
assert.equal(est.dados.colecoes[1].itens.length, 0);
assert.equal((await pedir('/estante/livros', { cookie: B })).dados.colecoes[0].itens.length, 0, 'estante é pessoal');
const item = est.dados.colecoes[0].itens[0];
ok(await pedir(`/estante/item/${item.id}`, { metodo: 'PUT', cookie: A, corpo: { colecao: 'quero' } }));
assert.equal((await pedir('/estante/livros', { cookie: A })).dados.colecoes[1].itens.length, 1);
ok(await pedir(`/estante/item/${item.id}`, { metodo: 'DELETE', cookie: B })); // não afeta a de outra pessoa
assert.equal((await pedir('/estante/livros', { cookie: A })).dados.colecoes[1].itens.length, 1);
ok(await pedir(`/estante/item/${item.id}`, { metodo: 'DELETE', cookie: A }));
assert.equal((await pedir('/estante/filmes', { cookie: A })).dados.colecoes[0].nome, 'Já assisti');
// Favoritos (pessoais) e "Quero" a partir de uma recomendação
const busca2 = await pedir('/descobrir/buscar?categoria=musicas&q=Fav', { cookie: A });
const rf = await pedir('/descobrir/recomendar', { metodo: 'POST', cookie: A, corpo: { ref: busca2.dados.obras[0].ref } });
ok(rf, 201);
assert.equal((await pedir(`/estante/favorito/de-obra/${rf.dados.id}`, { metodo: 'POST', cookie: B })).dados.favorito, true);
ok(await pedir(`/estante/de-obra/${rf.dados.id}`, { metodo: 'POST', cookie: B, corpo: { colecao: 'quero' } }), 201);
let lista = (await pedir('/descobrir/categoria/musicas', { cookie: B })).dados.obras.find((x) => x.id === rf.dados.id);
assert.equal(lista.euFavorito, true);
assert.equal(lista.minhaColecao, 'quero');
let eb = (await pedir('/estante/musicas', { cookie: B })).dados;
assert.equal(eb.favoritos.length, 1);
assert.equal(eb.colecoes[1].itens.length, 1);
assert.equal((await pedir('/estante/musicas', { cookie: A })).dados.favoritos.length, 0, 'favoritos são pessoais');
assert.equal((await pedir(`/estante/favorito/de-obra/${rf.dados.id}`, { metodo: 'POST', cookie: B })).dados.favorito, false);
assert.equal((await pedir('/estante/musicas', { cookie: B })).dados.favoritos.length, 0);
console.log('Descobrir OK');
