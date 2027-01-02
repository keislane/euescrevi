// Integração manual das missões e da ferramenta "O que vou ler hoje?".
import assert from 'node:assert/strict';
const API = process.env.API ?? 'http://127.0.0.1:3999';
async function pedir(caminho, { metodo = 'GET', corpo, cookie } = {}) {
  const r = await fetch(API + caminho, { method: metodo, headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173', ...(cookie ? { Cookie: cookie } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined });
  return { status: r.status, dados: await r.json().catch(() => ({})), cookie: (r.headers.get('set-cookie') ?? '').split(';')[0] };
}
const ok = (r, s = 200) => assert.equal(r.status, s, JSON.stringify(r.dados));
const ana = await pedir('/auth/entrar', { metodo: 'POST', corpo: { login: 'ana', senha: 'senha-bem-longa-1' } });
const bia = await pedir('/auth/entrar', { metodo: 'POST', corpo: { login: 'aniv', senha: 'senha-bem-longa-1' } });

ok(await pedir('/missoes/atual'), 401);
assert.equal((await pedir('/missoes/atual', { cookie: ana.cookie })).dados.missao, null);

async function ciclo(cookie) {
  const s = await pedir('/missoes/sortear', { metodo: 'POST', cookie, corpo: {} });
  ok(s);
  assert.ok(s.dados.proposta.texto && s.dados.proposta.rotuloCategoria, 'a proposta mostra o tipo (categoria) da missão');
  const a = await pedir('/missoes/aceitar', { metodo: 'POST', cookie, corpo: { id: s.dados.proposta.id } });
  ok(a, 201);
  ok(await pedir('/missoes/aceitar', { metodo: 'POST', cookie, corpo: { id: s.dados.proposta.id } }), 409);
  const f = await pedir('/missoes/concluir', { metodo: 'POST', cookie });
  ok(f);
  return f.dados;
}

// Para contar marcos com certeza, deixo só uma categoria ativa para a Ana.
const lib = await pedir('/admin/missoes', { cookie: ana.cookie });
for (const m of lib.dados.missoes) if (m.categoria !== 'gratidao') ok(await pedir(`/admin/missoes/${m.id}`, { metodo: 'DELETE', cookie: ana.cookie }));
ok(await pedir('/admin/missoes', { cookie: bia.cookie }), 403);

const r1 = await ciclo(ana.cookie);
assert.equal(r1.categoria, 'gratidao');
assert.deepEqual(r1.badge && [r1.badge.categoria, r1.badge.marco], ['gratidao', 1]);
for (const esperado of [null, null]) assert.equal((await ciclo(ana.cookie)).badge, esperado);
const r4 = await ciclo(ana.cookie);
assert.deepEqual([r4.badge.categoria, r4.badge.marco], ['gratidao', 2]);
assert.equal((await ciclo(ana.cookie)).badge, null);

const con = await pedir('/missoes/conquistas', { cookie: ana.cookie });
assert.equal(con.dados.possiveis, 12);
assert.equal(con.dados.total, 2);
assert.equal((await pedir('/missoes/conquistas', { cookie: bia.cookie })).dados.total, 0, 'badges são individuais');

// Desistir
const s = await pedir('/missoes/sortear', { metodo: 'POST', cookie: ana.cookie, corpo: {} });
ok(await pedir('/missoes/aceitar', { metodo: 'POST', cookie: ana.cookie, corpo: { id: s.dados.proposta.id } }), 201);
ok(await pedir('/missoes/desistir', { metodo: 'POST', cookie: ana.cookie }));
assert.equal((await pedir('/missoes/atual', { cookie: ana.cookie })).dados.missao, null);
assert.equal((await pedir('/missoes/conquistas', { cookie: ana.cookie })).dados.total, 2, 'desistir não tira nem dá badge');

// Biblioteca editável pelo painel
const nova = await pedir('/admin/missoes', { metodo: 'POST', cookie: ana.cookie, corpo: { categoria: 'servico', texto: 'Proposta nova de teste.' } });
ok(nova, 201);

// O que vou ler hoje?
const l = await pedir('/ferramentas/o-que-ler', { metodo: 'POST', cookie: ana.cookie });
ok(l);
assert.match(l.dados.referencia, /^.+ \d+$/);
assert.equal(l.dados.flutuantes.length, 14);
console.log('Missões OK');
