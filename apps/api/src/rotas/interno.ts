import { Hono } from 'hono';
import { cfg } from '../config.js';
import { iguaisSemVazar } from '../crypto.js';
import { ipDe } from '../sessao.js';
import { permitir } from '../limite.js';
import { processarPublicacoes } from '../blog-publicar.js';
import { fecharClubes } from '../clubes-fechamento.js';
import { enviarAniversarios, enviarLembretes, enviarResumoAdmin } from '../lembretes.js';
import { fecharEncerrados, recalcularTodos } from '../ranking.js';
import { log } from '../log.js';

// Endpoints do cron do servidor. Autenticados pela chave CRON_KEY (cabeçalho x-cron-key).
export const interno = new Hono();

interno.use('*', async (c, next) => {
  if (!cfg.cronKey) return c.json({ erro: 'Indisponível.' }, 503);
  if (!permitir(`interno:${ipDe(c)}`, 30, 60_000)) return c.json({ erro: 'Muitas tentativas.' }, 429);
  const chave = c.req.header('x-cron-key') ?? '';
  if (!iguaisSemVazar(chave, cfg.cronKey)) return c.json({ erro: 'Não autorizado.' }, 401);
  await next();
});

/** Roda a cada 15 minutos: fecha períodos encerrados. */
interno.post('/cron', async (c) => {
  const fechados = await fecharEncerrados();
  const clubes = await fecharClubes();
  const lembretes = await enviarLembretes();
  const aniversarios = await enviarAniversarios();
  const resumo = await enviarResumoAdmin();
  const blog = await processarPublicacoes(false);
  log.info(`Cron executado (períodos: ${fechados}, clubes: ${clubes}, lembretes: ${lembretes}, aniversários: ${aniversarios}, resumo: ${resumo}, blog: ${blog})`);
  return c.json({ ok: true, fechados, clubes, lembretes, aniversarios, resumo, blog });
});

/** Preenchimento/conferência dos acumuladores dos períodos abertos (uso manual). */
interno.post('/recalcular', async (c) => {
  const pessoas = await recalcularTodos();
  return c.json({ ok: true, pessoas });
});
