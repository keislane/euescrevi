import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { secureHeaders } from 'hono/secure-headers';
import { cfg } from './config.js';
import { bancoConfigurado, estadoBanco, iniciarBanco } from './db.js';
import { log } from './log.js';
import { biblia } from './biblia.js';
import { adminBlog } from './rotas/admin-blog.js';
import { adminMissoes } from './rotas/admin-missoes.js';
import { adminGeral } from './rotas/admin-geral.js';
import { pedidoConvite } from './rotas/pedido-convite.js';
import { contato } from './rotas/contato.js';
import { blogPublico } from './rotas/blog-publico.js';
import { adminDescobrir } from './rotas/admin-descobrir.js';
import { descobrir, descobrirPublico } from './rotas/descobrir.js';
import { estante } from './rotas/estante.js';
import { auth } from './rotas/auth.js';
import { clubes } from './rotas/clubes.js';
import { ferramentas } from './rotas/ferramentas.js';
import { mural } from './rotas/mural.js';
import { grupos } from './rotas/grupos.js';
import { interno } from './rotas/interno.js';
import { leituras } from './rotas/leituras.js';
import { missoes } from './rotas/missoes.js';
import { notificacoes } from './rotas/notificacoes.js';
import { push } from './rotas/push.js';
import { rankings } from './rotas/rankings.js';
import { convites } from './rotas/convites.js';
import { eu } from './rotas/eu.js';
import { conferirOrigem } from './sessao.js';

const app = new Hono();

// Só o app (e o ambiente local) podem chamar a API pelo navegador.
app.use('*', secureHeaders({ strictTransportSecurity: 'max-age=31536000; includeSubDomains', referrerPolicy: 'no-referrer', crossOriginResourcePolicy: 'cross-origin' }));
app.use(
  '*',
  cors({
    origin: (origem) => (cfg.origens.includes(origem) ? origem : null),
    credentials: true,
  }),
);
app.use('*', conferirOrigem);

app.get('/', (c) =>
  c.json({ app: 'Eu escrevi API', mensagem: 'olá mundo', hora: new Date().toISOString() }),
);

app.get('/saude', (c) => c.json({ ok: true }));

app.get('/saude/banco', (c) =>
  c.json({
    configurado: estadoBanco.configurado,
    conectado: estadoBanco.conectado,
    migracoes_aplicadas: estadoBanco.migracoesAplicadas,
    erro: estadoBanco.erro,
  }),
);

// Sem banco, as rotas que dependem dele respondem "indisponível" em vez de quebrar.
app.use('/auth/*', async (c, next) => (bancoConfigurado && estadoBanco.conectado ? next() : c.json({ erro: 'Serviço indisponível.' }, 503)));
app.use('/convites/*', async (c, next) => (bancoConfigurado && estadoBanco.conectado ? next() : c.json({ erro: 'Serviço indisponível.' }, 503)));
app.use('/eu/*', async (c, next) => (bancoConfigurado && estadoBanco.conectado ? next() : c.json({ erro: 'Serviço indisponível.' }, 503)));

app.use('/biblia/*', async (c, next) => (bancoConfigurado && estadoBanco.conectado ? next() : c.json({ erro: 'Serviço indisponível.' }, 503)));
app.route('/biblia', biblia);
app.use('/leituras/*', async (c, next) => (bancoConfigurado && estadoBanco.conectado ? next() : c.json({ erro: 'Serviço indisponível.' }, 503)));
app.route('/leituras', leituras);
app.use('/rankings/*', async (c, next) => (bancoConfigurado && estadoBanco.conectado ? next() : c.json({ erro: 'Serviço indisponível.' }, 503)));
app.route('/rankings', rankings);
app.use('/clubes/*', async (c, next) => (bancoConfigurado && estadoBanco.conectado ? next() : c.json({ erro: 'Serviço indisponível.' }, 503)));
app.route('/clubes', clubes);
app.route('/clubes', grupos);
app.route('/clubes', mural);
app.use('/notificacoes/*', async (c, next) => (bancoConfigurado && estadoBanco.conectado ? next() : c.json({ erro: 'Serviço indisponível.' }, 503)));
app.route('/notificacoes', notificacoes);
app.use('/push/*', async (c, next) => (bancoConfigurado && estadoBanco.conectado ? next() : c.json({ erro: 'Serviço indisponível.' }, 503)));
app.route('/push', push);
app.use('/admin/*', async (c, next) => (bancoConfigurado && estadoBanco.conectado ? next() : c.json({ erro: 'Serviço indisponível.' }, 503)));
app.route('/admin/blog', adminBlog);
app.route('/admin/missoes', adminMissoes);
app.route('/admin/geral', adminGeral);
app.use('/blog/*', async (c, next) => (bancoConfigurado && estadoBanco.conectado ? next() : c.json({ erro: 'Serviço indisponível.' }, 503)));
app.route('/blog', blogPublico);
app.route('/publico/contato', contato);
app.use('/publico/pedido-convite', async (c, next) => (bancoConfigurado && estadoBanco.conectado ? next() : c.json({ erro: 'Serviço indisponível.' }, 503)));
app.route('/publico/pedido-convite', pedidoConvite);
app.route('/admin/descobrir', adminDescobrir);
app.use('/publico/*', async (c, next) => (bancoConfigurado && estadoBanco.conectado ? next() : c.json({ erro: 'Serviço indisponível.' }, 503)));
app.route('/publico/descobrir', descobrirPublico);
app.use('/descobrir/*', async (c, next) => (bancoConfigurado && estadoBanco.conectado ? next() : c.json({ erro: 'Serviço indisponível.' }, 503)));
app.route('/descobrir', descobrir);
app.use('/estante/*', async (c, next) => (bancoConfigurado && estadoBanco.conectado ? next() : c.json({ erro: 'Serviço indisponível.' }, 503)));
app.route('/estante', estante);

app.use('/missoes/*', async (c, next) => (bancoConfigurado && estadoBanco.conectado ? next() : c.json({ erro: 'Serviço indisponível.' }, 503)));
app.route('/missoes', missoes);
app.use('/ferramentas/*', async (c, next) => (bancoConfigurado && estadoBanco.conectado ? next() : c.json({ erro: 'Serviço indisponível.' }, 503)));
app.route('/ferramentas', ferramentas);
app.use('/interno/*', async (c, next) => (bancoConfigurado && estadoBanco.conectado ? next() : c.json({ erro: 'Serviço indisponível.' }, 503)));
app.route('/interno', interno);
app.route('/auth', auth);
app.route('/convites', convites);
app.route('/eu', eu);

app.onError((e, c) => {
  log.erro('Erro não tratado', e);
  return c.json({ erro: 'Algo deu errado. Tente de novo.' }, 500);
});

const port = Number(process.env.PORT) || 3000;
serve({ fetch: app.fetch, port }, () => {
  log.info(`API no ar na porta ${port}`);
  void iniciarBanco();
});
