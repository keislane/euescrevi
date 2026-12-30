import nodemailer, { type Transporter } from 'nodemailer';
import { log } from './log.js';

const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD } = process.env;

export const emailConfigurado = Boolean(SMTP_HOST && SMTP_USER && SMTP_PASSWORD);

let transporte: Transporter | null = null;

function obter(): Transporter {
  if (!transporte) {
    const porta = Number(SMTP_PORT) || 465;
    transporte = nodemailer.createTransport({
      host: SMTP_HOST,
      port: porta,
      secure: porta === 465,
      auth: { user: SMTP_USER, pass: SMTP_PASSWORD },
    });
  }
  return transporte;
}

function escapar(t: string): string {
  return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Escapa o texto e transforma endereços https:// em links clicáveis. */
export function textoParaHtml(texto: string): string {
  return escapar(texto)
    .replace(/https:\/\/[^\s<]+/g, (u) => `<a href="${u}">${u}</a>`)
    .replace(/\n/g, '<br>');
}

/** Envia um e-mail simples. Devolve false (sem derrubar nada) se falhar. */
const ASSINATURA = '\n\nEquipe Eu escrevi\n\n"Jesus é o Senhor!"\nFilipenses 2:11';

export async function enviarEmail(para: string, assunto: string, textoSemAssinatura: string, opcoes: { replyTo?: string; semAssinatura?: boolean } = {}): Promise<boolean> {
  const texto = opcoes.semAssinatura ? textoSemAssinatura : textoSemAssinatura + ASSINATURA;
  if (!emailConfigurado) {
    log.warn('E-mail não configurado; mensagem não enviada.');
    return false;
  }
  try {
    await obter().sendMail({
      from: `"Eu escrevi" <${SMTP_USER}>`,
      to: para,
      replyTo: opcoes.replyTo,
      subject: assunto,
      text: texto,
      html: `<div style="font-family:system-ui,sans-serif;font-size:16px;line-height:1.5">${textoParaHtml(texto)}</div>`,
    });
    return true;
  } catch (e) {
    log.erro('Falha ao enviar e-mail', e);
    return false;
  }
}
