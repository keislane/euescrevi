// Integração manual: pedido de convite, aprovação, usuários (suspender/reativar).
import assert from 'node:assert/strict';
const API = process.env.API ?? 'http://127.0.0.1:3999';
async function pedir(caminho, { metodo = 'GET', corpo, cookie } = {}) {
  const r = await fetch(API + caminho, { method: metodo, headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173', ...(cookie ? { Cookie: cookie } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined });
  return { status: r.status, dados: await r.json().catch(() => ({})), cookie: (r.headers.get('set-cookie') ?? '').split(';')[0] };
}
const ok = (r, s = 200) => assert.equal(r.status, s, JSON.stringify(r.dados));
const ana = await pedir('/auth/entrar', { metodo: 'POST', corpo: { login: 'ana', senha: 'senha-bem-longa-1' } });
const bia = await pedir('/auth/entrar', { metodo: 'POST', corpo: { login: 'aniv', senha: 'senha-bem-longa-1' } });

// Visitante pede convite (sem login); repetir não duplica e a resposta é a mesma
ok(await pedir('/publico/pedido-convite', { metodo: 'POST', corpo: { email: 'nova@exemplo.com', nome: 'Nova', mensagem: 'Oi!' } }), 201);
ok(await pedir('/publico/pedido-convite', { metodo: 'POST', corpo: { email: 'nova@exemplo.com' } }), 201);
ok(await pedir('/publico/pedido-convite', { metodo: 'POST', corpo: { email: 'ana@exemplo.com' } }), 201); // já cadastrada: mesma resposta, sem criar pedido
ok(await pedir('/publico/pedido-convite', { metodo: 'POST', corpo: { email: 'invalido' } }), 400);

ok(await pedir('/admin/geral/pedidos-convite', { cookie: bia.cookie }), 403);
const lista = await pedir('/admin/geral/pedidos-convite', { cookie: ana.cookie });
ok(lista);
assert.equal(lista.dados.pedidos.length, 1);
assert.equal(lista.dados.pedidos[0].email, 'nova@exemplo.com');

// Aprovar gera um link que de fato permite o cadastro
const ap = await pedir(`/admin/geral/pedidos-convite/${lista.dados.pedidos[0].id}/aprovar`, { metodo: 'POST', cookie: ana.cookie });
ok(ap);
const codigo = new URL(ap.dados.link).searchParams.get('convite');
const cad = await pedir('/auth/cadastro', { metodo: 'POST', corpo: { codigo, username: 'nova', nome: 'Nova', email: 'nova@exemplo.com', senha: 'senha-bem-longa-1', nascimento: '1995-02-03', maiorDeIdade: true } });
ok(cad, 201);
assert.equal((await pedir('/admin/geral/pedidos-convite', { cookie: ana.cookie })).dados.pedidos.length, 0);

// Recusar
ok(await pedir('/publico/pedido-convite', { metodo: 'POST', corpo: { email: 'outra@exemplo.com' } }), 201);
const l2 = await pedir('/admin/geral/pedidos-convite', { cookie: ana.cookie });
ok(await pedir(`/admin/geral/pedidos-convite/${l2.dados.pedidos[0].id}/recusar`, { metodo: 'POST', cookie: ana.cookie }));

// Usuários: listar, suspender (perde o acesso na hora) e reativar
const us = await pedir('/admin/geral/usuarios', { cookie: ana.cookie });
ok(us);
const nova = us.dados.usuarios.find((x) => x.username === 'nova');
const eu = us.dados.usuarios.find((x) => x.username === 'ana');
ok(await pedir(`/admin/geral/usuarios/${eu.id}/status`, { metodo: 'PUT', cookie: ana.cookie, corpo: { status: 'suspenso' } }), 400); // não suspende a si mesma
ok(await pedir(`/admin/geral/usuarios/${nova.id}/status`, { metodo: 'PUT', cookie: bia.cookie, corpo: { status: 'suspenso' } }), 403);
ok(await pedir(`/admin/geral/usuarios/${nova.id}/status`, { metodo: 'PUT', cookie: ana.cookie, corpo: { status: 'suspenso', motivo: 'teste' } }));
ok(await pedir('/eu', { cookie: cad.cookie }), 401);
assert.notEqual((await pedir('/auth/entrar', { metodo: 'POST', corpo: { login: 'nova', senha: 'senha-bem-longa-1' } })).status, 200);
ok(await pedir(`/admin/geral/usuarios/${nova.id}/status`, { metodo: 'PUT', cookie: ana.cookie, corpo: { status: 'ativo' } }));
ok(await pedir('/auth/entrar', { metodo: 'POST', corpo: { login: 'nova', senha: 'senha-bem-longa-1' } }));
console.log('Geral OK');
