import { serve } from '@hono/node-server';
import { Hono } from 'hono';

const app = new Hono();

app.get('/', (c) =>
  c.json({ app: 'Eu escrevi API', mensagem: 'olá mundo', hora: new Date().toISOString() }),
);

app.get('/saude', (c) => c.json({ ok: true }));

const port = Number(process.env.PORT) || 3000;
serve({ fetch: app.fetch, port }, () => {
  console.log(`API no ar na porta ${port}`);
});
