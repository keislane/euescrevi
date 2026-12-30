import {
  createCipheriv,
  createDecipheriv,
  createHash,
  hkdfSync,
  randomBytes,
  scrypt as scryptCb,
  timingSafeEqual,
} from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCb) as (
  senha: string,
  salt: Buffer,
  tamanho: number,
  opcoes: { N: number; r: number; p: number },
) => Promise<Buffer>;

const N = 16384;
const R = 8;
const P = 1;

export async function hashSenha(senha: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(senha, salt, 32, { N, r: R, p: P });
  return `scrypt$${N}$${R}$${P}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export async function conferirSenha(senha: string, guardado: string): Promise<boolean> {
  const partes = guardado.split('$');
  if (partes.length !== 6 || partes[0] !== 'scrypt') return false;
  const [, n, r, p, salt, hash] = partes;
  const esperado = Buffer.from(hash!, 'base64');
  const calculado = await scrypt(senha, Buffer.from(salt!, 'base64'), esperado.length, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
  });
  return timingSafeEqual(esperado, calculado);
}

export function tokenAleatorio(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

export function sha256(texto: string): string {
  return createHash('sha256').update(texto).digest('hex');
}

export function iguaisSemVazar(a: string, b: string): boolean {
  const ha = createHash('sha256').update(a).digest();
  const hb = createHash('sha256').update(b).digest();
  return timingSafeEqual(ha, hb);
}

function chave(segredo: string): Buffer {
  return Buffer.from(hkdfSync('sha256', segredo, 'euescrevi', 'data-de-nascimento', 32));
}

/** AES-256-GCM. Formato: iv (12) + tag (16) + texto cifrado. */
export function cifrar(texto: string, segredo: string): Buffer {
  const iv = randomBytes(12);
  const cifra = createCipheriv('aes-256-gcm', chave(segredo), iv);
  const dados = Buffer.concat([cifra.update(texto, 'utf8'), cifra.final()]);
  return Buffer.concat([iv, cifra.getAuthTag(), dados]);
}

export function decifrar(blob: Buffer, segredo: string): string {
  const iv = blob.subarray(0, 12);
  const tag = blob.subarray(12, 28);
  const dados = blob.subarray(28);
  const d = createDecipheriv('aes-256-gcm', chave(segredo), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(dados), d.final()]).toString('utf8');
}
