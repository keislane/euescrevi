import { Hono } from 'hono';
import { z } from 'zod';
import { enviarEmail } from '../email.js';
import { conferirEmail, emailSchema } from '../email-valido.js';
import { permitir } from '../limite.js';
import { ipDe, usuarioAtual } from '../sessao.js';
import { log } from '../log.js';

export const contato = new Hono();

export const EMAIL_CONTATO = process.env.CONTATO_EMAIL || 'contato@euescrevi.com';
const TIPOS: Record<string, string> = { suporte: 'Suporte', sugestao: 'Sugestão', problema: 'Problema encontrado', outro: 'Outro assunto' };

const schema = z.object({
  nome: z.string().trim().min(1, 'Informe seu nome.').max(80),
  emailConfirmado: z.boolean().optional(),
  email: emailSchema,
  tipo: z.enum(['suporte', 'sugestao', 'problema', 'outro']).default('suporte'),
  mensagem: z.string().trim().min(5, 'Escreva sua mensagem.').max(3000, 'A mensagem pode ter até 3000 caracteres.'),
  site: z.string().optional(), // campo-isca: pessoas não o veem; robôs costumam preenchê-lo
});

/** Caixa de contato (pública). A mensagem chega ao e-mail de contato com "responder" apontando para a pessoa. */
contato.post('/', async (c) => {
  const logado = await usuarioAtual(c);
  const bruto = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  // Quem está logado usa o e-mail e o nome da própria conta (não precisa digitar).
  const r = schema.safeParse(logado && bruto ? { ...bruto, email: logado.email, nome: logado.nome } : bruto);
  if (!r.success) return c.json({ erro: r.error.issues[0]?.message ?? 'Dados inválidos.' }, 400);
  if (r.data.site) return c.json({ ok: true }); // robô: finge que deu certo
  if (!permitir(`contato-ip:${ipDe(c)}`, 5, 3600_000) || !permitir(`contato:${r.data.email}`, 3, 24 * 3600_000)) {
    return c.json({ erro: 'Você já enviou algumas mensagens. Tente novamente mais tarde.' }, 429);
  }
  if (!logado) {
    const problema = await conferirEmail(r.data.email, r.data.emailConfirmado);
    if (problema) return c.json(problema, 400);
  }
  const assunto = `[Eu escrevi] ${TIPOS[r.data.tipo]}`;
  const texto = `De: ${r.data.nome} <${r.data.email}>\nTipo: ${TIPOS[r.data.tipo]}\n\n${r.data.mensagem}`;
  const ok = await enviarEmail(EMAIL_CONTATO, assunto, texto, { replyTo: r.data.email, semAssinatura: true });
  if (!ok) {
    log.warn('Mensagem de contato não enviada.');
    return c.json({ erro: `Não foi possível enviar agora. Escreva direto para ${EMAIL_CONTATO}.` }, 503);
  }
  return c.json({ ok: true, mensagem: 'Mensagem enviada! Responderemos em até 7 dias.' }, 201);
});
