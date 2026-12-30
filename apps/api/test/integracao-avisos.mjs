// Integração manual de lembretes e aniversário. Precisa da API em PORT=3999, MariaDB de teste e CLI "mariadb".
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';

const API = process.env.API ?? 'http://127.0.0.1:3999';
const BANCO = process.env.BANCO ?? 'euescrevi_teste';
const sql = (q) => execSync(`mariadb -uroot ${BANCO} -N -e "${q}"`).toString().trim();

async function pedir(caminho, { metodo = 'GET', corpo, cookie, cabecalhos = {} } = {}) {
  const r = await fetch(API + caminho, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173', ...(cookie ? { Cookie: cookie } : {}), ...cabecalhos },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  return { status: r.status, dados: await r.json().catch(() => ({})), cookie: (r.headers.get('set-cookie') ?? '').split(';')[0] };
}
const ok = (r, s = 200) => assert.equal(r.status, s, JSON.stringify(r.dados));
const cron = () => pedir('/interno/cron', { metodo: 'POST', cabecalhos: { 'x-cron-key': 'chave-de-teste', Origin: '' } });

const ana = await pedir('/auth/entrar', { metodo: 'POST', corpo: { login: 'ana', senha: 'senha-bem-longa-1' } });
ok(ana);
const hora = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
const uid = sql("SELECT id FROM users WHERE username='ana'");

// Preferências: padrão desligado
const p0 = await pedir('/eu/preferencias', { cookie: ana.cookie });
assert.equal(p0.dados.lembreteAtivo, false);
ok(await pedir('/eu/preferencias', { metodo: 'PUT', cookie: ana.cookie, corpo: { lembreteHora: '25:00' } }), 400);

// Lembrete ligado para agora, sem leitura hoje: dispara uma vez só
sql(`DELETE FROM reading_days WHERE user_id=${uid}; DELETE FROM notifications WHERE user_id=${uid}`);
ok(await pedir('/eu/preferencias', { metodo: 'PUT', cookie: ana.cookie, corpo: { lembreteAtivo: true, lembreteHora: hora } }));
let r = await cron();
ok(r);
assert.equal(r.dados.lembretes, 1);
assert.equal((await cron()).dados.lembretes, 0, 'não repete no mesmo dia');
assert.equal((await pedir('/notificacoes', { cookie: ana.cookie })).dados.notificacoes.filter((n) => n.tipo === 'lembrete').length, 1);

// Se já registrou leitura hoje, não manda
sql(`UPDATE notification_prefs SET lembrete_enviado_em = NULL WHERE user_id=${uid}`);
ok(await pedir('/leituras', { metodo: 'POST', cookie: ana.cookie, corpo: {} }));
assert.equal((await cron()).dados.lembretes, 0, 'já leu hoje');

// Desligado não manda
sql(`DELETE FROM reading_days WHERE user_id=${uid}`);
ok(await pedir('/eu/preferencias', { metodo: 'PUT', cookie: ana.cookie, corpo: { lembreteAtivo: false } }));
assert.equal((await cron()).dados.lembretes, 0, 'desligado');

// Horário que já passou há mais de uma hora não dispara
const longe = `${String((Number(hora.slice(0, 2)) + 22) % 24).padStart(2, '0')}:00`;
ok(await pedir('/eu/preferencias', { metodo: 'PUT', cookie: ana.cookie, corpo: { lembreteAtivo: true, lembreteHora: longe } }));
assert.equal((await cron()).dados.lembretes, 0, 'fora da janela');

// Aniversário: ajusta a data de nascimento cifrada via cadastro novo com nascimento de hoje
const md = hoje.slice(5);
const cv = await pedir('/convites', { metodo: 'POST', cookie: ana.cookie });
const bia = await pedir('/auth/cadastro', { metodo: 'POST', corpo: { codigo: cv.dados.codigo, username: 'aniv', nome: 'Aniv', sobrenome: 'Teste', email: 'aniv@exemplo.com', senha: 'senha-bem-longa-1', nascimento: `1990-${md}`, maiorDeIdade: true } });
ok(bia, 201);
sql("DELETE FROM job_runs");
r = await cron();
assert.equal(r.dados.aniversarios, 1);
const nb = await pedir('/notificacoes', { cookie: bia.cookie });
assert.equal(nb.dados.notificacoes.filter((n) => n.tipo === 'aniversario').length, 1);
assert.ok(!JSON.stringify(nb.dados).includes('1990'), 'nenhuma idade ou ano aparece no aviso');
assert.equal((await cron()).dados.aniversarios, 0, 'uma vez por dia');
// Quem não faz aniversário hoje não recebe
assert.equal((await pedir('/notificacoes', { cookie: ana.cookie })).dados.notificacoes.filter((n) => n.tipo === 'aniversario').length, 0);

// Push sem chaves configuradas
assert.equal((await pedir('/push/chave', { cookie: ana.cookie })).dados.disponivel, false);
ok(await pedir('/eu/gerar-chaves-push', { metodo: 'POST', cookie: ana.cookie }));
console.log('Avisos OK');
