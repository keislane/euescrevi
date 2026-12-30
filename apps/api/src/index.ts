import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { estadoBanco, iniciarBanco } from './db.js';
import { log } from './log.js';

const app = new Hono();

// Só o app (e o ambiente local) podem chamar a API pelo navegador.
const origens = (process.env.ALLOWED_ORIGINS ?? 'https://app.euescrevi.com,http://localhost:5173')
  .split(',')
  .map((o) => o.trim());
app.use(
  '*',
  cors({
    origin: (origem) => (origens.includes(origem) ? origem : null),
    credentials: true,
  }),
);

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

const port = Number(process.env.PORT) || 3000;
serve({ fetch: app.fetch, port }, () => {
  log.info(`API no ar na porta ${port}`);
  void iniciarBanco();
});
