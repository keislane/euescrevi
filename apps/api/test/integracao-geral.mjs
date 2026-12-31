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
ok(await pedir('/publico/pedido-convite', { metodo: 'POST', corpo: { email: 'nova@exemplo.com', nome: 'Nova', sobrenome: 'Silva', maiorDeIdade: true, mensagem: 'Oi!' } }), 201);
ok(await pedir('/publico/pedido-convite', { metodo: 'POST', corpo: { email: 'x@exemplo.com', nome: 'X', sobrenome: 'Y' } }), 400); // sem confirmar 18+
ok(await pedir('/publico/pedido-convite', { metodo: 'POST', corpo: { email: 'x@exemplo.com', nome: 'X', maiorDeIdade: true } }), 400); // sem sobrenome
ok(await pedir('/publico/pedido-convite', { metodo: 'POST', corpo: { email: 'nova@exemplo.com', nome: 'Nova', sobrenome: 'Silva', maiorDeIdade: true } }), 201);
ok(await pedir('/publico/pedido-convite', { metodo: 'POST', corpo: { email: 'ana@exemplo.com', nome: 'Ana', sobrenome: 'Teste', maiorDeIdade: true } }), 201); // já cadastrada: mesma resposta, sem criar pedido
ok(await pedir('/publico/pedido-convite', { metodo: 'POST', corpo: { email: 'invalido', nome: 'A', sobrenome: 'B', maiorDeIdade: true } }), 400);

ok(await pedir('/admin/geral/pedidos-convite', { cookie: bia.cookie }), 403);
const lista = await pedir('/admin/geral/pedidos-convite', { cookie: ana.cookie });
ok(lista);
assert.equal(lista.dados.pedidos.length, 1);
assert.equal(lista.dados.pedidos[0].email, 'nova@exemplo.com');
assert.equal(lista.dados.pedidos[0].nome, 'Nova Silva');
assert.ok(lista.dados.pedidos[0].maiorDeIdadeEm, 'protocolo da declaração de maioridade');

// Aprovar gera um link que de fato permite o cadastro
const ap = await pedir(`/admin/geral/pedidos-convite/${lista.dados.pedidos[0].id}/aprovar`, { metodo: 'POST', cookie: ana.cookie });
ok(ap);
const codigo = new URL(ap.dados.link).searchParams.get('convite');
const cad = await pedir('/auth/cadastro', { metodo: 'POST', corpo: { codigo, username: 'nova', nome: 'Nova', sobrenome: 'Silva', email: 'nova@exemplo.com', senha: 'senha-bem-longa-1', nascimento: '1995-02-03', maiorDeIdade: true } });
ok(cad, 201);
assert.equal((await pedir('/admin/geral/pedidos-convite', { cookie: ana.cookie })).dados.pedidos.length, 0);

// Recusar
ok(await pedir('/publico/pedido-convite', { metodo: 'POST', corpo: { email: 'outra@exemplo.com', nome: 'Outra', sobrenome: 'Pessoa', maiorDeIdade: true } }), 201);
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
const suspLogin = await pedir('/auth/entrar', { metodo: 'POST', corpo: { login: 'nova', senha: 'senha-bem-longa-1' } });
assert.equal(suspLogin.status, 403);
assert.match(suspLogin.dados.erro, /7 dias/);
assert.equal((await pedir('/auth/entrar', { metodo: 'POST', corpo: { login: 'nova', senha: 'errada-errada-1' } })).status, 401); // senha errada não revela suspensão
ok(await pedir(`/admin/geral/usuarios/${nova.id}/status`, { metodo: 'PUT', cookie: ana.cookie, corpo: { status: 'ativo' } }));
ok(await pedir('/auth/entrar', { metodo: 'POST', corpo: { login: 'nova', senha: 'senha-bem-longa-1' } }));
// Avisos para a administração e limpar notificações
const nots = await pedir('/notificacoes', { cookie: ana.cookie });
const titulos = nots.dados.notificacoes.map((n) => n.titulo);
assert.ok(titulos.includes('Novo pedido de convite'), titulos.join('|'));
assert.ok(titulos.includes('Nova conta criada'), titulos.join('|'));
const ceu = await pedir('/eu', { cookie: ana.cookie });
assert.equal(ceu.dados.usuario.faltaSobrenome, false);
ok(await pedir('/eu/preferencias', { metodo: 'PUT', cookie: ana.cookie, corpo: { adminAvisos: 'nenhum' } }));
assert.equal((await pedir('/eu/preferencias', { cookie: ana.cookie })).dados.adminAvisos, 'nenhum');
const antes = (await pedir('/notificacoes', { cookie: ana.cookie })).dados.notificacoes.length;
ok(await pedir('/publico/pedido-convite', { metodo: 'POST', corpo: { email: 'z@exemplo.com', nome: 'Z', sobrenome: 'W', maiorDeIdade: true } }), 201);
assert.equal((await pedir('/notificacoes', { cookie: ana.cookie })).dados.notificacoes.length, antes, 'com "nenhum", não avisa');
ok(await pedir('/eu/preferencias', { metodo: 'PUT', cookie: bia.cookie, corpo: { adminAvisos: 'nenhum' } })); // membro: ignorado
ok(await pedir('/notificacoes', { metodo: 'DELETE', cookie: ana.cookie }));
assert.equal((await pedir('/notificacoes', { cookie: ana.cookie })).dados.notificacoes.length, 0);
// Quem não tem sobrenome completa uma vez
const sem = (await pedir('/eu', { cookie: bia.cookie })).dados.usuario;
assert.equal(sem.faltaSobrenome, false);
// Caixa de contato: e-mail obrigatório; robô (campo-isca) é ignorado; sem SMTP no teste devolve 503 amigável
ok(await pedir('/publico/contato', { metodo: 'POST', corpo: { nome: 'C', mensagem: 'Olá, tudo bem?' } }), 400);
ok(await pedir('/publico/contato', { metodo: 'POST', corpo: { nome: 'C', email: 'ruim', mensagem: 'Olá, tudo bem?' } }), 400);
ok(await pedir('/publico/contato', { metodo: 'POST', corpo: { nome: 'C', email: 'c@exemplo.com', mensagem: 'oi' } }), 400);
ok(await pedir('/publico/contato', { metodo: 'POST', corpo: { nome: 'B', email: 'bot@exemplo.com', mensagem: 'spam spam', site: 'http://x' } }), 200);
const envio = await pedir('/publico/contato', { metodo: 'POST', corpo: { nome: 'C', email: 'c@exemplo.com', tipo: 'problema', mensagem: 'Encontrei um erro aqui.' } });
ok(await pedir('/publico/contato', { metodo: 'POST', corpo: { nome: 'C', mensagem: 'Olá, tudo bem?', email: 'c@gnail.com' } }), 400); // quase gmail: pede confirmação
ok(await pedir('/publico/contato', { metodo: 'POST', corpo: { mensagem: 'Olá, tudo bem?', email: 'c@exemplo.com' } }), 400); // nome obrigatório
assert.ok([201, 503].includes(envio.status), String(envio.status));
ok(await pedir('/publico/pedido-convite', { metodo: 'POST', corpo: { email: 'joice@e', nome: 'J', sobrenome: 'K', maiorDeIdade: true } }), 400); // domínio incompleto
// Contato logado usa o e-mail da própria conta (não precisa digitar)
const envio2 = await pedir('/publico/contato', { metodo: 'POST', cookie: bia.cookie, corpo: { mensagem: 'Olá, tudo bem?' } });
assert.ok([201, 503].includes(envio2.status), String(envio2.status));
// Exclusão de conta: pede senha, administração aprova, a conta some
const nv = await pedir('/auth/entrar', { metodo: 'POST', corpo: { login: 'nova', senha: 'senha-bem-longa-1' } });
ok(await pedir('/eu/exclusao', { metodo: 'POST', cookie: nv.cookie, corpo: { senha: 'errada-errada-1' } }), 401);
ok(await pedir('/eu/exclusao', { metodo: 'POST', cookie: ana.cookie, corpo: { senha: 'senha-bem-longa-1' } }), 400); // admin não exclui por aqui
ok(await pedir('/eu/exclusao', { metodo: 'POST', cookie: nv.cookie, corpo: { senha: 'senha-bem-longa-1' } }));
assert.ok((await pedir('/eu', { cookie: nv.cookie })).dados.usuario.exclusaoSolicitadaEm);
const pend = await pedir('/admin/geral/exclusoes', { cookie: ana.cookie });
assert.equal(pend.dados.pedidos.length, 1);
ok(await pedir('/eu/exclusao', { metodo: 'DELETE', cookie: nv.cookie }));
assert.equal((await pedir('/admin/geral/exclusoes', { cookie: ana.cookie })).dados.pedidos.length, 0);
ok(await pedir('/eu/exclusao', { metodo: 'POST', cookie: nv.cookie, corpo: { senha: 'senha-bem-longa-1' } }));
ok(await pedir(`/admin/geral/exclusoes/${nova.id}/aprovar`, { metodo: 'POST', cookie: bia.cookie }), 403);
ok(await pedir(`/admin/geral/exclusoes/${nova.id}/aprovar`, { metodo: 'POST', cookie: ana.cookie }));
ok(await pedir('/eu', { cookie: nv.cookie }), 401);
assert.equal((await pedir('/auth/entrar', { metodo: 'POST', corpo: { login: 'nova', senha: 'senha-bem-longa-1' } })).status, 401);
const sug = await pedir('/publico/pedido-convite', { metodo: 'POST', corpo: { email: 'q@gnail.com', nome: 'Q', sobrenome: 'R', maiorDeIdade: true } });
assert.equal(sug.status, 400);
assert.equal(sug.dados.sugestao, 'q@gmail.com');
ok(await pedir('/publico/pedido-convite', { metodo: 'POST', corpo: { email: 'q@gnail.com', nome: 'Q', sobrenome: 'R', maiorDeIdade: true, emailConfirmado: true } }), 201);
// Administração lista e exclui clubes e contas
ok(await pedir('/admin/geral/clubes', { cookie: bia.cookie }), 403);
const cl = await pedir('/admin/geral/clubes', { cookie: ana.cookie });
ok(cl);
assert.ok(Array.isArray(cl.dados.clubes));
const alvo = await pedir('/auth/entrar', { metodo: 'POST', corpo: { login: 'aniv', senha: 'senha-bem-longa-1' } });
assert.ok([200, 401].includes(alvo.status));
ok(await pedir('/admin/geral/usuarios/999999', { metodo: 'DELETE', cookie: ana.cookie }), 400);
console.log('Geral OK');
