// Períodos dos rankings (todos em datas de calendário de Brasília, AAAA-MM-DD).
export type Periodo = 'semana' | 'mes' | 'ano';

export interface Intervalo {
  periodo: Periodo;
  chave: string;
  inicio: string;
  fim: string;
}

const MS_DIA = 86_400_000;

function paraUtc(iso: string): Date {
  const [a, m, d] = iso.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(a, m - 1, d));
}

function paraIso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

const dois = (n: number) => String(n).padStart(2, '0');

/** Semana ISO (segunda a domingo). A chave usa o ano ISO, ex.: 2026-W53. */
function semanaDe(iso: string): Intervalo {
  const d = paraUtc(iso);
  const diaSemana = (d.getUTCDay() + 6) % 7; // segunda = 0
  const segunda = new Date(d.getTime() - diaSemana * MS_DIA);
  const domingo = new Date(segunda.getTime() + 6 * MS_DIA);
  const quinta = new Date(segunda.getTime() + 3 * MS_DIA);
  const anoIso = quinta.getUTCFullYear();
  const primeiraQuinta = new Date(Date.UTC(anoIso, 0, 1));
  while (primeiraQuinta.getUTCDay() !== 4) primeiraQuinta.setUTCDate(primeiraQuinta.getUTCDate() + 1);
  const numero = Math.round((quinta.getTime() - primeiraQuinta.getTime()) / (7 * MS_DIA)) + 1;
  return { periodo: 'semana', chave: `${anoIso}-W${dois(numero)}`, inicio: paraIso(segunda), fim: paraIso(domingo) };
}

function mesDe(iso: string): Intervalo {
  const [a, m] = iso.split('-').map(Number) as [number, number];
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return { periodo: 'mes', chave: `${a}-${dois(m)}`, inicio: `${a}-${dois(m)}-01`, fim: `${a}-${dois(m)}-${dois(ultimo)}` };
}

function anoDe(iso: string): Intervalo {
  const a = iso.slice(0, 4);
  return { periodo: 'ano', chave: a, inicio: `${a}-01-01`, fim: `${a}-12-31` };
}

/** Os três períodos que contêm a data. */
export function periodosDe(iso: string): Record<Periodo, Intervalo> {
  return { semana: semanaDe(iso), mes: mesDe(iso), ano: anoDe(iso) };
}

/** Reconstrói o intervalo a partir da chave guardada. Devolve null se a chave for inválida. */
export function intervaloDeChave(periodo: Periodo, chave: string): Intervalo | null {
  if (periodo === 'ano' && /^\d{4}$/.test(chave)) return anoDe(`${chave}-01-01`);
  if (periodo === 'mes' && /^\d{4}-(0[1-9]|1[0-2])$/.test(chave)) return mesDe(`${chave}-01`);
  if (periodo === 'semana') {
    const m = chave.match(/^(\d{4})-W(\d{2})$/);
    if (!m) return null;
    // A semana 1 ISO contém 4 de janeiro.
    const quatroJan = paraUtc(`${m[1]}-01-04`);
    const segunda1 = new Date(quatroJan.getTime() - ((quatroJan.getUTCDay() + 6) % 7) * MS_DIA);
    const segunda = new Date(segunda1.getTime() + (Number(m[2]) - 1) * 7 * MS_DIA);
    const i = semanaDe(paraIso(segunda));
    return i.chave === chave ? i : null;
  }
  return null;
}

export interface Colocacao<T> {
  posicao: number;
  item: T;
}

/** Classificação com empates dividindo a posição (1, 1, 3...). Espera lista já ordenada por valor desc. */
export function classificar<T extends { valor: number }>(ordenados: T[]): Array<Colocacao<T>> {
  const saida: Array<Colocacao<T>> = [];
  ordenados.forEach((item, i) => {
    const anterior = saida[i - 1];
    saida.push({ posicao: anterior && anterior.item.valor === item.valor ? anterior.posicao : i + 1, item });
  });
  return saida;
}
