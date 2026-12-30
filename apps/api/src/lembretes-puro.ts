// Regras de horário dos avisos, sem banco, para poderem ser testadas.

/** Hora atual de Brasília no formato HH:MM:SS. */
export function horaBrasilia(agora: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(agora);
}

/**
 * Janela em que um lembrete ainda vale: do horário escolhido até 60 minutos depois.
 * Assim, se a API estiver dormindo no minuto exato, o lembrete sai no cron seguinte, mas nunca horas depois.
 * Devolve [de, ate] no formato HH:MM:SS, onde de <= horaEscolhida <= ate.
 */
export function janelaLembrete(agora: string): { de: string; ate: string } {
  const [h, m, s] = agora.split(':').map(Number) as [number, number, number];
  const total = h * 3600 + m * 60 + s;
  const de = Math.max(0, total - 3600);
  const f = (t: number) => `${String(Math.floor(t / 3600)).padStart(2, '0')}:${String(Math.floor((t % 3600) / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
  return { de: f(de), ate: agora };
}

const bissexto = (a: number) => (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0;

/** Faz aniversário hoje? Quem nasceu em 29/02 comemora em 28/02 nos anos não bissextos. */
export function fazAniversarioHoje(nascimento: string, hoje: string): boolean {
  const mdNasc = nascimento.slice(5);
  const mdHoje = hoje.slice(5);
  if (mdNasc === mdHoje) return true;
  return mdNasc === '02-29' && mdHoje === '02-28' && !bissexto(Number(hoje.slice(0, 4)));
}

/** Aceita "HH:MM" de 00:00 a 23:59. */
export function horaValida(h: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(h);
}
