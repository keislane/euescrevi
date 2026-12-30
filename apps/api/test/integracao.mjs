// Teste de integração manual: precisa de um MySQL/MariaDB de teste e da API rodando.
// Uso: API=http://127.0.0.1:3999 CRON_KEY=... node test/integracao.mjs
import assert from 'node:assert/strict';

const API = process.env.API ?? 'http://127.0.0.1:3999';
const ORIGEM = 'http://localhost:5173';
const CRON = process.env.CRON_KEY ?? 'chave-de-teste';

async function pedir(caminho, { metodo = 'GET', corpo, cookie, cabecalhos = {} } = {}) {
  const r = await fetch(API + caminho, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', Origin: ORIGEM, ...(cookie ? { Cookie: cookie } : {}), ...cabecalhos },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const dados = await r.json().catch(() => ({}));
  return { status: r.status, dados, cookie: (r.headers.get('set-cookie') ?? '').split(';')[0] };
}

const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
const fundador = await pedir('/auth/cadastro', {
  metodo: 'POST',
  corpo: { codigo: process.env.FOUNDER_CODE ?? 'fundador-teste', username: 'ana', nome: 'Ana', email: 'ana@exemplo.com', senha: 'senha-bem-longa-1', nascimento: '1990-05-10', maiorDeIdade: true },
});
assert.equal(fundador.status, 201, JSON.stringify(fundador.dados));
const ck = fundador.cookie;

// Participar dos dois rankings
assert.equal((await pedir('/rankings/participacao', { metodo: 'PUT', cookie: ck, corpo: { frequencia: true, livros: true } })).status, 200);

// Obadias (livro 31, 1 capítulo) hoje: 1 livro concluído e 1 dia
const obad = await pedir('/leituras', { metodo: 'POST', cookie: ck, corpo: { livro: 31, capitulos: [1] } });
assert.equal(obad.status, 200, JSON.stringify(obad.dados));

for (const periodo of ['semana', 'mes', 'ano']) {
  const f = await pedir(`/rankings/frequencia?periodo=${periodo}`, { cookie: ck });
  assert.equal(f.status, 200, JSON.stringify(f.dados));
  assert.equal(f.dados.meuValor, 1, periodo);
  const l = await pedir(`/rankings/livros?periodo=${periodo}`, { cookie: ck });
  assert.equal(l.dados.meuValor, 1, periodo);
  if (periodo === 'ano') assert.equal(l.dados.oculto, true);
  else {
    assert.equal(l.dados.podio.length, 1);
    assert.equal(l.dados.podio[0].posicao, 1);
    assert.equal(l.dados.minhaPosicao.eu, true);
  }
}

// Releitura no mesmo dia não soma; capítulo de outro livro soma capítulos mas não livros
await pedir('/leituras', { metodo: 'POST', cookie: ck, corpo: { livro: 31, capitulos: [1] } });
assert.equal((await pedir('/rankings/livros?periodo=semana', { cookie: ck })).dados.meuValor, 1);
await pedir('/leituras', { metodo: 'POST', cookie: ck, corpo: { livro: 1, capitulos: [1, 2] } });
assert.equal((await pedir('/rankings/livros?periodo=semana', { cookie: ck })).dados.meuValor, 1);
assert.equal((await pedir('/rankings/frequencia?periodo=semana', { cookie: ck })).dados.meuValor, 1);

// Retroativo em período já fechado (ano passado) não toca nos rankings atuais nem cria entrada aberta
const antigo = `${Number(hoje.slice(0, 4)) - 2}-06-15`;
assert.equal((await pedir('/leituras', { metodo: 'POST', cookie: ck, corpo: { data: antigo, livro: 31, capitulos: [1] } })).status, 200);
assert.equal((await pedir('/rankings/livros?periodo=semana', { cookie: ck })).dados.meuValor, 1);
const passado = await pedir(`/rankings/livros?periodo=ano&chave=${antigo.slice(0, 4)}`, { cookie: ck });
assert.equal(passado.dados.meuValor, 0, 'período encerrado não é alterado por registro posterior');

// Apagar o capítulo de Obadias de hoje recalcula
const lista = await pedir('/leituras', { cookie: ck });
const doDia = lista.dados.leituras.find((l) => l.livro === 31 && l.data === hoje);
assert.equal((await pedir(`/leituras/${doDia.id}`, { metodo: 'DELETE', cookie: ck })).status, 200);
assert.equal((await pedir('/rankings/livros?periodo=semana', { cookie: ck })).dados.meuValor, 0);

// Resumo
const resumo = await pedir('/leituras/resumo', { cookie: ck });
assert.equal(resumo.status, 200, JSON.stringify(resumo.dados));

// Cron: sem chave, 401; com chave, ok
assert.equal((await pedir('/interno/cron', { metodo: 'POST' })).status, 401);
const cron = await pedir('/interno/cron', { metodo: 'POST', cabecalhos: { 'x-cron-key': CRON, Origin: '' } });
assert.equal(cron.status, 200, JSON.stringify(cron.dados));
assert.equal((await pedir('/interno/recalcular', { metodo: 'POST', cabecalhos: { 'x-cron-key': CRON } })).status, 200);

console.log('Integração OK');
