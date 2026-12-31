import { z } from 'zod';
import { log } from './log.js';

// Exige "algo@dominio.ext": domínio com ponto e extensão de 2+ letras. Não bloqueia domínios de outros países.
const FORMATO = /^[^\s@]+@(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?\.)+\p{L}{2,}$/u;

export function emailValido(email: string): boolean {
  return email.length <= 190 && FORMATO.test(email);
}

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .refine(emailValido, 'E-mail inválido. Confira se digitou o endereço completo (por exemplo, nome@gmail.com).');

export const DOMINIOS_COMUNS = ['gmail.com', 'hotmail.com', 'outlook.com', 'yahoo.com', 'yahoo.com.br', 'icloud.com', 'uol.com.br', 'bol.com.br', 'terra.com.br', 'live.com', 'msn.com', 'proton.me', 'protonmail.com'];

/** Distância de edição (com troca de letras vizinhas contando como 1). */
export function distancia(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const custo = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + custo);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/** Se o domínio é quase igual a um provedor famoso (mas não é), devolve o endereço sugerido. */
export function sugerirDominio(email: string): string | null {
  const [local, dominio] = email.toLowerCase().split('@');
  if (!local || !dominio || DOMINIOS_COMUNS.includes(dominio)) return null;
  const perto = DOMINIOS_COMUNS.find((d) => distancia(dominio, d) === 1);
  return perto ? `${local}@${perto}` : null;
}

/** O domínio existe e recebe e-mails? Em caso de dúvida (DNS fora do ar), aceita. */
export async function dominioRecebeEmail(dominio: string): Promise<boolean> {
  if (process.env.VERIFICAR_DOMINIO_EMAIL === '0') return true;
  const dns = await import('node:dns/promises');
  const limite = new Promise<'tempo'>((r) => setTimeout(() => r('tempo'), 4000));
  const consulta = (async () => {
    try {
      if ((await dns.resolveMx(dominio)).length > 0) return true;
    } catch (e) {
      const cod = (e as { code?: string }).code;
      if (cod !== 'ENOTFOUND' && cod !== 'ENODATA') {
        log.warn(`Checagem de domínio de e-mail sem resposta útil (${dominio}): ${cod ?? 'erro'}; aceito.`);
        return true;
      }
    }
    try {
      return (await dns.resolve4(dominio)).length > 0;
    } catch (e) {
      const cod = (e as { code?: string }).code;
      if (cod !== 'ENOTFOUND' && cod !== 'ENODATA') log.warn(`Checagem de domínio de e-mail (A) sem resposta útil (${dominio}): ${cod ?? 'erro'}; aceito.`);
      return cod !== 'ENOTFOUND' && cod !== 'ENODATA';
    }
  })();
  const r = await Promise.race([consulta, limite]);
  if (r === 'tempo') log.warn(`Checagem de domínio de e-mail demorou demais (${dominio}); aceito.`);
  else if (!r) log.warn(`Domínio de e-mail sem MX nem endereço: ${dominio}`);
  return r === 'tempo' ? true : r;
}

/** Conferência extra de um e-mail em que precisamos mesmo alcançar a pessoa. Devolve o erro a mostrar, ou null. */
export async function conferirEmail(email: string, confirmado = false): Promise<{ erro: string; sugestao?: string } | null> {
  const dominio = email.split('@')[1] ?? '';
  if (!(await dominioRecebeEmail(dominio))) return { erro: `O domínio "${dominio}" não parece receber e-mails. Confira se digitou corretamente.` };
  const sugestao = sugerirDominio(email);
  if (sugestao && !confirmado) return { erro: `Você quis dizer ${sugestao}? Se o e-mail estiver certo, toque em "Está certo".`, sugestao };
  return null;
}
