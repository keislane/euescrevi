const appUrl = process.env.APP_URL ?? 'http://localhost:5173';
// O blog público fica no domínio principal; o app, em app.<domínio>.
const blogUrl = process.env.BLOG_URL ?? (appUrl.includes('://app.') ? appUrl.replace('://app.', '://') : 'http://localhost:4321');
const apiUrl = process.env.API_PUBLIC_URL ?? (appUrl.includes('euescrevi.com') ? 'https://api.euescrevi.com' : 'http://localhost:3999');

export const cfg = {
  appUrl,
  origens: (process.env.ALLOWED_ORIGINS ?? `${appUrl},http://localhost:5173,${blogUrl}`)
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
  blogUrl,
  apiUrl,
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
