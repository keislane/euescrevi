import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';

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

const port = Number(process.env.PORT) || 3000;
serve({ fetch: app.fetch, port }, () => {
  console.log(`API no ar na porta ${port}`);
});
