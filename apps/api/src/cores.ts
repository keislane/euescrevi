import type { RowDataPacket } from 'mysql2';
import { getPool } from './db.js';

/** Cor de perfil escolhida por cada pessoa (@usuário → "#rrggbb"); quem não escolheu fica de fora. */
export async function coresPorUsername(usernames: string[]): Promise<Map<string, string>> {
  const mapa = new Map<string, string>();
  const unicos = [...new Set(usernames)];
  if (unicos.length === 0) return mapa;
  const [r] = await getPool().query<RowDataPacket[]>('SELECT username, cor_perfil FROM users WHERE username IN (?) AND cor_perfil IS NOT NULL', [unicos]);
  for (const x of r) mapa.set(x.username as string, x.cor_perfil as string);
  return mapa;
}

export const corValida = /^#[0-9a-fA-F]{6}$/;
