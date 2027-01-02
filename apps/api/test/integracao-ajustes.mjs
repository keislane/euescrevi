// Ajustes finais: cor do perfil, clubes públicos com avatares, clube dos Evangelhos (criado pela migração 025).
import assert from 'node:assert/strict';
const API = process.env.API ?? 'http://127.0.0.1:3999';
async function pedir(caminho, { metodo = 'GET', corpo, cookie } = {}) {
  const r = await fetch(API + caminho, { method: metodo, headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173', ...(cookie ? { Cookie: cookie } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined });
  return { status: r.status, dados: await r.json().catch(() => ({})), cookie: (r.headers.get('set-cookie') ?? '').split(';')[0] };
}
const ok = (r, s = 200) => assert.equal(r.status, s, JSON.stringify(r.dados));
const ana = await pedir('/auth/entrar', { metodo: 'POST', corpo: { login: 'ana', senha: 'senha-bem-longa-1' } });
const bia = await pedir('/auth/entrar', { metodo: 'POST', corpo: { login: 'bia', senha: 'senha-bem-longa-1' } });
const A = ana.cookie, B = bia.cookie;

// Cor do perfil
ok(await pedir('/eu', { metodo: 'PATCH', corpo: { cor: 'vermelho' }, cookie: A }), 400);
const mudou = await pedir('/eu', { metodo: 'PATCH', corpo: { cor: '#75d9d2' }, cookie: A });
ok(mudou);
const eu = await pedir('/eu', { cookie: A });
assert.equal(eu.dados.usuario?.cor, '#75d9d2', JSON.stringify(eu.dados));

// Clubes públicos para quem ainda não entrou: com avatares e cores
const desc = await pedir('/clubes/descobrir', { cookie: B });
ok(desc);
const evang = desc.dados.clubes.find((c) => c.nome === 'Os 4 Evangelhos');
assert.ok(evang, 'clube dos Evangelhos deve aparecer para quem não participa');
assert.equal(evang.cor, '#d4f3e5');
assert.equal(evang.privacidade, 'publico');
assert.deepEqual(evang.iniciais, ['A']);
assert.deepEqual(evang.cores, ['#75d9d2']);

// 7 livros contam no clube (o limite de 4 vale só para quem cria um clube)
const det = await pedir(`/clubes/${evang.id}`, { cookie: A });
ok(det);
assert.equal(det.dados.clube.livros.length, 7);
assert.equal(det.dados.meuPapel, 'admin');

// O clube oficial mostra avatares também
const oficial = await pedir('/clubes/biblia-em-1-ano', { cookie: A });
ok(oficial);
assert.ok(Array.isArray(oficial.dados.iniciais) && Array.isArray(oficial.dados.cores));
console.log('Ajustes: OK');
