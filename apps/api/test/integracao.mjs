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
  corpo: { codigo: process.env.FOUNDER_CODE ?? 'fundador-teste', username: 'ana', nome: 'Ana', sobrenome: 'Teste', email: 'ana@exemplo.com', senha: 'senha-bem-longa-1', nascimento: '1990-05-10', maiorDeIdade: true },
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

// Clube oficial (rodar a API com CLUBE_OFICIAL_ANO = ano atual)
const anoAtual = Number(hoje.slice(0, 4));
let clube = await pedir('/clubes/biblia-em-1-ano', { cookie: ck });
assert.equal(clube.status, 200, JSON.stringify(clube.dados));
assert.equal(clube.dados.participando, false);
assert.equal((await pedir('/clubes/biblia-em-1-ano/participar', { metodo: 'POST', cookie: ck })).status, 200);
await pedir('/leituras', { metodo: 'POST', cookie: ck, corpo: { livro: 31, capitulos: [1] } });
clube = await pedir('/clubes/biblia-em-1-ano', { cookie: ck });
assert.equal(clube.dados.ano, anoAtual);
assert.equal(clube.dados.participando, true);
assert.equal(clube.dados.ranking.length, 1);
assert.equal(clube.dados.ranking[0].posicao, 1);
assert.equal(clube.dados.ranking[0].trilha, 66);
assert.ok(clube.dados.meu.percentual > 0);
assert.equal((await pedir('/clubes/biblia-em-1-ano/participar', { metodo: 'DELETE', cookie: ck })).status, 200);
assert.equal((await pedir('/clubes/biblia-em-1-ano', { cookie: ck })).dados.ranking.length, 0);

// Notificações
const n0 = await pedir('/notificacoes', { cookie: ck });
assert.equal(n0.status, 200, JSON.stringify(n0.dados));
assert.equal((await pedir('/notificacoes/lidas', { metodo: 'POST', cookie: ck, corpo: {} })).status, 200);

// "Eu li" sem capítulos aparece em manuais e pode ser desmarcado
const ontem = '2026-03-03'; // data fixa, sem relação com outras leituras do teste
assert.equal((await pedir('/leituras', { metodo: 'POST', cookie: ck, corpo: { data: ontem } })).status, 200);
const mes = ontem.slice(0, 7);
assert.ok((await pedir(`/leituras/dias?mes=${mes}`, { cookie: ck })).dados.manuais.includes(ontem));
assert.equal((await pedir(`/leituras/dia/${ontem}`, { metodo: 'DELETE', cookie: ck })).status, 200);
assert.ok(!(await pedir(`/leituras/dias?mes=${mes}`, { cookie: ck })).dados.dias.includes(ontem));
// Dia com capítulos: o histórico mostra, a consulta lista e ?tudo=1 apaga os capítulos junto
const dia2 = '2026-03-04';
assert.equal((await pedir('/leituras', { metodo: 'POST', cookie: ck, corpo: { data: dia2, livro: 19, capitulos: [93, 94, 96] } })).status, 200);
const h = await pedir('/leituras/historico', { cookie: ck });
assert.equal(h.status, 200, JSON.stringify(h.dados));
assert.ok(h.dados.dias.some((d) => d.data === dia2 && d.itens[0].includes('93-94, 96')), JSON.stringify(h.dados.dias.slice(0, 3)));
const dd = await pedir(`/leituras/dia/${dia2}`, { cookie: ck });
assert.equal(dd.dados.itens.length, 1);
await pedir(`/leituras/dia/${dia2}`, { metodo: 'DELETE', cookie: ck });
assert.ok((await pedir(`/leituras/dias?mes=${mes}`, { cookie: ck })).dados.dias.includes(dia2), 'sem tudo=1 os capítulos continuam');
assert.equal((await pedir(`/leituras/dia/${dia2}?tudo=1`, { metodo: 'DELETE', cookie: ck })).status, 200);
assert.ok(!(await pedir(`/leituras/dias?mes=${mes}`, { cookie: ck })).dados.dias.includes(dia2));
assert.equal((await pedir(`/leituras/dia/${dia2}`, { cookie: ck })).dados.itens.length, 0);
console.log('Integração OK');
