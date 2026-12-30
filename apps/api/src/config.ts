const appUrl = process.env.APP_URL ?? 'http://localhost:5173';

export const cfg = {
  appUrl,
  origens: (process.env.ALLOWED_ORIGINS ?? `${appUrl},http://localhost:5173`)
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
  cookieSeguro: appUrl.startsWith('https://'),
  cookieDominio: process.env.COOKIE_DOMAIN ?? (appUrl.includes('euescrevi.com') ? '.euescrevi.com' : undefined),
  sessaoDias: 30,
  conviteDias: 14,
  cotaConvites: 3,
  versaoTermos: 'rascunho-2026-12',
  anoClubeOficial: Number(process.env.CLUBE_OFICIAL_ANO) || 2027,
  sessionSecret: process.env.SESSION_SECRET ?? 'sem-segredo',
  tmdbToken: process.env.TMDB_TOKEN ?? '',
  cronKey: process.env.CRON_KEY ?? '',
  codigoFundador: process.env.FOUNDER_CODE ?? '',
};
