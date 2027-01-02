// Integração manual dos clubes (precisa de MariaDB de teste, API em PORT=3999 e CLI "mariadb").
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';

const API = process.env.API ?? 'http://127.0.0.1:3999';
const ORIGEM = 'http://localhost:5173';
const BANCO = process.env.BANCO ?? 'euescrevi_teste';

async function pedir(caminho, { metodo = 'GET', corpo, cookie, cabecalhos = {} } = {}) {
  const r = await fetch(API + caminho, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', Origin: ORIGEM, ...(cookie ? { Cookie: cookie } : {}), ...cabecalhos },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const dados = await r.json().catch(() => ({}));
  return { status: r.status, dados, cookie: (r.headers.get('set-cookie') ?? '').split(';')[0] };
}
const ok = (r, s = 200) => assert.equal(r.status, s, JSON.stringify(r.dados));

const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
const mais = (n) => new Date(Date.parse(hoje + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);

const ana = await pedir('/auth/entrar', { metodo: 'POST', corpo: { login: 'ana', senha: 'senha-bem-longa-1' } });
ok(ana);
async function novaPessoa(username) {
  const cv = await pedir('/convites', { metodo: 'POST', cookie: ana.cookie });
  ok(cv, 201);
  const r = await pedir('/auth/cadastro', { metodo: 'POST', corpo: { codigo: cv.dados.codigo, username, nome: username[0].toUpperCase() + username.slice(1), sobrenome: 'Teste', email: `${username}@exemplo.com`, senha: 'senha-bem-longa-1', nascimento: '1992-02-02', maiorDeIdade: true } });
  ok(r, 201);
  return r;
}
const bia = await novaPessoa('bia');
const caio = await novaPessoa('caio');

// Criação: validações
ok(await pedir('/clubes', { metodo: 'POST', cookie: ana.cookie, corpo: { nome: 'x', privacidade: 'publico', tipo: 'frequencia', inicio: mais(-1), fim: mais(5) } }), 400);
ok(await pedir('/clubes', { metodo: 'POST', cookie: ana.cookie, corpo: { nome: 'Passado', privacidade: 'publico', tipo: 'frequencia', inicio: mais(-1), fim: mais(5) } }), 400);
const freq = await pedir('/clubes', { metodo: 'POST', cookie: ana.cookie, corpo: { nome: 'Frequência de verão', descricao: 'Ler todo dia', privacidade: 'publico', tipo: 'frequencia', inicio: hoje, fim: mais(6) } });
ok(freq, 201);
const livros = await pedir('/clubes', { metodo: 'POST', cookie: ana.cookie, corpo: { nome: 'Obadias juntos', privacidade: 'privado', tipo: 'livros', livro: 31, dias: 3 } });
ok(livros, 201);
const F = freq.dados.id, L = livros.dados.id;

// Privado some para quem não é membro; público aparece em descobrir
ok(await pedir(`/clubes/${L}`, { cookie: bia.cookie }), 404);
const desc = await pedir('/clubes/descobrir', { cookie: bia.cookie });
assert.ok(desc.dados.clubes.some((c) => c.id === F) && !desc.dados.clubes.some((c) => c.id === L));
ok(await pedir(`/clubes/${F}`, { cookie: bia.cookie }));

// Pedido, notificação ao admin, aceite
ok(await pedir(`/clubes/${F}/solicitar`, { metodo: 'POST', cookie: bia.cookie }));
ok(await pedir(`/clubes/${F}/solicitar`, { metodo: 'POST', cookie: bia.cookie }));
assert.equal((await pedir(`/clubes/${F}`, { cookie: ana.cookie })).dados.pendencias, 1);
ok(await pedir(`/clubes/${F}/pedidos`, { cookie: bia.cookie }), 403);
const pedidos = await pedir(`/clubes/${F}/pedidos`, { cookie: ana.cookie });
ok(await pedir(`/clubes/${F}/pedidos/${pedidos.dados.pedidos[0].id}/aceitar`, { metodo: 'POST', cookie: ana.cookie }));
assert.equal((await pedir(`/clubes/${F}`, { cookie: bia.cookie })).dados.meuPapel, 'membro');
const nAna = await pedir('/notificacoes', { cookie: ana.cookie });
assert.ok(nAna.dados.notificacoes.some((n) => n.tipo === 'clube_pedido'));
assert.equal(nAna.dados.notificacoes.filter((n) => n.tipo === 'clube_pedido').length, 1, 'pedido repetido não notifica de novo');
assert.ok((await pedir('/notificacoes', { cookie: bia.cookie })).dados.notificacoes.some((n) => n.tipo === 'clube_aceito'));

// Código de convite para o privado: uso único
const cod = await pedir(`/clubes/${L}/codigos`, { metodo: 'POST', cookie: ana.cookie });
ok(cod, 201);
ok(await pedir('/clubes/entrar', { metodo: 'POST', cookie: bia.cookie, corpo: { codigo: 'codigo-que-nao-existe' } }), 400);
ok(await pedir('/clubes/entrar', { metodo: 'POST', cookie: bia.cookie, corpo: { codigo: cod.dados.codigo } }));
ok(await pedir('/clubes/entrar', { metodo: 'POST', cookie: caio.cookie, corpo: { codigo: cod.dados.codigo } }), 400);
ok(await pedir(`/clubes/${L}`, { cookie: bia.cookie }));

// Convite direto: resposta neutra, exista a pessoa ou não
const c1 = await pedir(`/clubes/${F}/convidar`, { metodo: 'POST', cookie: ana.cookie, corpo: { alvo: '@caio' } });
const c2 = await pedir(`/clubes/${F}/convidar`, { metodo: 'POST', cookie: ana.cookie, corpo: { alvo: '@fantasma' } });
ok(c1); ok(c2);
assert.deepEqual(c1.dados, c2.dados);
assert.match(c1.dados.mensagem, /usuário/);
const rec = await pedir('/clubes/convites-recebidos', { cookie: caio.cookie });
assert.equal(rec.dados.convites.length, 1);
ok(await pedir(`/clubes/convites-recebidos/${rec.dados.convites[0].id}/aceitar`, { metodo: 'POST', cookie: caio.cookie }));
assert.equal((await pedir(`/clubes/${F}`, { cookie: caio.cookie })).dados.meuPapel, 'membro');
// Pedido pendente + convite direto aceito: o pedido não fica pendurado
{
  const dani = await novaPessoa('dani');
  ok(await pedir(`/clubes/${F}/solicitar`, { metodo: 'POST', cookie: dani.cookie }));
  assert.equal((await pedir(`/clubes/${F}`, { cookie: ana.cookie })).dados.pendencias, 1);
  ok(await pedir(`/clubes/${F}/convidar`, { metodo: 'POST', cookie: ana.cookie, corpo: { alvo: 'dani@exemplo.com' } }));
  const ri = await pedir('/clubes/convites-recebidos', { cookie: dani.cookie });
  ok(await pedir(`/clubes/convites-recebidos/${ri.dados.convites[0].id}/aceitar`, { metodo: 'POST', cookie: dani.cookie }));
  assert.equal((await pedir(`/clubes/${F}`, { cookie: ana.cookie })).dados.pendencias, 0);
  assert.equal((await pedir(`/clubes/${F}/pedidos`, { cookie: ana.cookie })).dados.pedidos.length, 0);
}
// Convite silenciado
ok(await pedir('/eu', { metodo: 'PATCH', cookie: bia.cookie, corpo: { silenciarConvitesClube: true } }));

// Leituras: frequência e livro
ok(await pedir('/leituras', { metodo: 'POST', cookie: ana.cookie, corpo: { livro: 31, capitulos: [1] } }));
ok(await pedir('/leituras', { metodo: 'POST', cookie: bia.cookie, corpo: {} }));
const rf = await pedir(`/clubes/${F}`, { cookie: ana.cookie });
const porNome = Object.fromEntries(rf.dados.ranking.map((r) => [r.username, r]));
assert.equal(porNome.ana.valor, 1);
assert.equal(porNome.bia.valor, 1);
assert.equal(porNome.caio.valor, 0);
assert.equal(porNome.ana.posicao, 1);
assert.equal(porNome.caio.posicao, 3);
const rl = await pedir(`/clubes/${L}`, { cookie: ana.cookie });
assert.equal(rl.dados.ranking[0].username, 'ana');
assert.equal(rl.dados.ranking[0].concluiuEm, hoje);
assert.equal(rl.dados.clube.livroNome, 'Obadias');

// Papéis
ok(await pedir(`/clubes/${F}/coadmins/${(await pedir(`/clubes/${F}/membros`, { cookie: ana.cookie })).dados.membros.find((m) => m.username === 'bia').id}`, { metodo: 'POST', cookie: ana.cookie }));
ok(await pedir(`/clubes/${F}/prorrogar`, { metodo: 'POST', cookie: bia.cookie }), 403);
const pr = await pedir(`/clubes/${F}/prorrogar`, { metodo: 'POST', cookie: ana.cookie });
ok(pr);
assert.equal(pr.dados.fim, mais(13));
ok(await pedir(`/clubes/${F}`, { metodo: 'PATCH', cookie: ana.cookie, corpo: { nome: 'Outro nome' } }), 409);
ok(await pedir(`/clubes/${F}`, { metodo: 'PATCH', cookie: ana.cookie, corpo: { descricao: 'Nova', privacidade: 'privado' } }));
ok(await pedir(`/clubes/${F}`, { cookie: (await pedir('/auth/entrar', { metodo: 'POST', corpo: { login: 'caio', senha: 'senha-bem-longa-1' } })).cookie }));

// Admin sai do clube de livros: Bia (mais antiga) assume
ok(await pedir(`/clubes/${L}/sair`, { metodo: 'DELETE', cookie: ana.cookie }));
assert.equal((await pedir(`/clubes/${L}`, { cookie: bia.cookie })).dados.meuPapel, 'admin');
// Frequência: admin sai, coadmin Bia assume
ok(await pedir(`/clubes/${F}/sair`, { metodo: 'DELETE', cookie: ana.cookie }));
assert.equal((await pedir(`/clubes/${F}`, { cookie: bia.cookie })).dados.meuPapel, 'admin');

// Encerramento pelo cron: congela a classificação
execSync(`mariadb -uroot ${BANCO} -e "UPDATE clubs SET fim = '${mais(-1)}' WHERE id = ${F}"`);
const cron = await pedir('/interno/cron', { metodo: 'POST', cabecalhos: { 'x-cron-key': process.env.CRON_KEY ?? 'chave-de-teste', Origin: '' } });
ok(cron);
assert.equal(cron.dados.clubes, 1);
const fim = await pedir(`/clubes/${F}`, { cookie: bia.cookie });
assert.equal(fim.dados.clube.status, 'encerrado');
assert.equal(fim.dados.ranking.length, 3); // Ana saiu antes do fim e não entra no resultado final (ficam Bia, Caio e Dani)
ok(await pedir(`/clubes/${F}/prorrogar`, { metodo: 'POST', cookie: bia.cookie }), 409);
const meus = await pedir('/clubes/meus', { cookie: bia.cookie });
assert.equal(meus.dados.encerrados.length, 1);
// Mural: só participantes; reação alterna; comentário e remoção
const MU = fim.dados.clube.id;
const po = await pedir(`/clubes/${MU}/mural`, { metodo: 'POST', cookie: bia.cookie, corpo: { texto: 'Bom dia, pessoal!' } });
ok(po, 201);
ok(await pedir(`/clubes/${MU}/mural`, { cookie: ana.cookie }), 403); // Ana saiu do clube
ok(await pedir(`/clubes/${MU}/mural/${po.dados.id}/reacao`, { metodo: 'PUT', cookie: bia.cookie, corpo: { emoji: '🎉' } }));
ok(await pedir(`/clubes/${MU}/mural/${po.dados.id}/comentarios`, { metodo: 'POST', cookie: bia.cookie, corpo: { texto: 'Amém!' } }), 201);
const lm = await pedir(`/clubes/${MU}/mural`, { cookie: bia.cookie });
assert.equal(lm.dados.posts[0].reacoes['🎉'], 1);
assert.equal(lm.dados.posts[0].comentarios.length, 1);
assert.equal(lm.dados.posts[0].meu, true);
ok(await pedir(`/clubes/${MU}/mural/${po.dados.id}/reacao`, { metodo: 'PUT', cookie: bia.cookie, corpo: { emoji: '🎉' } }));
assert.equal((await pedir(`/clubes/${MU}/mural`, { cookie: bia.cookie })).dados.posts[0].reacoes['🎉'], 0);
ok(await pedir(`/clubes/${MU}/mural/${po.dados.id}`, { metodo: 'DELETE', cookie: bia.cookie }));
assert.equal((await pedir(`/clubes/${MU}/mural`, { cookie: bia.cookie })).dados.posts.length, 0);

// Clube com vários livros (até 4): o ranking soma os capítulos de todos
const multi = await pedir('/clubes', { metodo: 'POST', cookie: ana.cookie, corpo: { nome: 'Dois livrinhos', privacidade: 'privado', tipo: 'livros', livros: [31, 57], dias: 5, cor: '#e9dfff' } });
ok(multi, 201);
assert.equal((await pedir('/clubes', { metodo: 'POST', cookie: ana.cookie, corpo: { nome: 'Cinco', privacidade: 'privado', tipo: 'livros', livros: [31, 57, 63, 64, 65], dias: 5 } })).status, 400);
let dm = await pedir('/clubes/' + multi.dados.id, { cookie: ana.cookie });
ok(dm);
assert.equal(dm.dados.clube.livros.length, 2);
assert.equal(dm.dados.clube.capitulos, 2);
ok(await pedir('/leituras', { metodo: 'POST', cookie: ana.cookie, corpo: { livro: 57, capitulos: [1] } }));
dm = await pedir('/clubes/' + multi.dados.id, { cookie: ana.cookie });
assert.equal(dm.dados.ranking[0].valor >= 1, true);
assert.equal(dm.dados.ranking[0].concluiuEm === null || typeof dm.dados.ranking[0].concluiuEm === 'string', true);
// Mural do clube oficial e dos rankings globais
{
  ok(await pedir('/clubes/biblia-em-1-ano/participar', { metodo: 'POST', cookie: ana.cookie, corpo: {} }));
  assert.equal((await pedir('/clubes/ano/mural', { cookie: bia.cookie })).status, 403, 'quem não participa não vê');
  const p = await pedir('/clubes/ano/mural', { metodo: 'POST', cookie: ana.cookie, corpo: { texto: 'Bom dia, clube!' } });
  assert.equal(p.status, 201, JSON.stringify(p.dados));
  const m = await pedir('/clubes/ano/mural', { cookie: ana.cookie });
  assert.equal(m.dados.posts[0].texto, 'Bom dia, clube!');
  ok(await pedir(`/clubes/ano/mural/${p.dados.id}/reacao`, { metodo: 'PUT', cookie: ana.cookie, corpo: { emoji: '🎉' } }));
  ok(await pedir('/rankings/participacao', { metodo: 'PUT', cookie: ana.cookie, corpo: { frequencia: true, livros: true } }));
  const g = await pedir('/clubes/g-frequencia/mural', { metodo: 'POST', cookie: ana.cookie, corpo: { texto: 'Olá, ranking!' } });
  assert.equal(g.status, 201, JSON.stringify(g.dados));
  assert.equal((await pedir('/clubes/g-frequencia/mural', { cookie: ana.cookie })).dados.posts.length, 1);
  assert.equal((await pedir('/clubes/g-livros/mural', { cookie: ana.cookie })).dados.posts.length, 0, 'cada mural é separado');
  assert.equal((await pedir(`/clubes/g-livros/mural/${g.dados.id}/reacao`, { metodo: 'PUT', cookie: ana.cookie, corpo: { emoji: '🎉' } })).status, 404);
  assert.equal((await pedir(`/clubes/g-frequencia/mural/${g.dados.id}`, { metodo: 'DELETE', cookie: ana.cookie })).status, 200);
}
console.log('Clubes OK');
