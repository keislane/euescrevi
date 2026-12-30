import { Hono } from 'hono';
import { z } from 'zod';
import { enviarEmail } from '../email.js';
import { permitir } from '../limite.js';
import { ipDe } from '../sessao.js';
import { log } from '../log.js';

export const contato = new Hono();

export const EMAIL_CONTATO = process.env.CONTATO_EMAIL || 'contato@euescrevi.com';
const TIPOS: Record<string, string> = { suporte: 'Suporte', sugestao: 'Sugestão', problema: 'Problema encontrado', outro: 'Outro assunto' };

const schema = z.object({
  nome: z.string().trim().max(80).optional(),
  email: z.string().trim().toLowerCase().email('Informe um e-mail válido para podermos responder.').max(190),
  tipo: z.enum(['suporte', 'sugestao', 'problema', 'outro']).default('suporte'),
  mensagem: z.string().trim().min(5, 'Escreva sua mensagem.').max(3000, 'A mensagem pode ter até 3000 caracteres.'),
  site: z.string().optional(), // campo-isca: pessoas não o veem; robôs costumam preenchê-lo
});

/** Caixa de contato (pública). A mensagem chega ao e-mail de contato com "responder" apontando para a pessoa. */
contato.post('/', async (c) => {
  const r = schema.safeParse(await c.req.json().catch(() => null));
  if (!r.success) return c.json({ erro: r.error.issues[0]?.message ?? 'Dados inválidos.' }, 400);
  if (r.data.site) return c.json({ ok: true }); // robô: finge que deu certo
  if (!permitir(`contato-ip:${ipDe(c)}`, 5, 3600_000) || !permitir(`contato:${r.data.email}`, 3, 24 * 3600_000)) {
    return c.json({ erro: 'Você já enviou algumas mensagens. Tente novamente mais tarde.' }, 429);
  }
  const assunto = `[Eu escrevi] ${TIPOS[r.data.tipo]}`;
  const texto = `De: ${r.data.nome || '(sem nome)'} <${r.data.email}>\nTipo: ${TIPOS[r.data.tipo]}\n\n${r.data.mensagem}`;
  const ok = await enviarEmail(EMAIL_CONTATO, assunto, texto, { replyTo: r.data.email, semAssinatura: true });
  if (!ok) {
    log.warn('Mensagem de contato não enviada.');
    return c.json({ erro: `Não foi possível enviar agora. Escreva direto para ${EMAIL_CONTATO}.` }, 503);
  }
  return c.json({ ok: true, mensagem: 'Mensagem enviada! Respondemos em até 7 dias.' }, 201);
});
