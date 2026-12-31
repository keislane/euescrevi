import { z } from 'zod';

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
