import { progressoPorLivro, percentualBiblia, type LivroDaLista } from './leitura.js';
import { classificar } from './periodos.js';

export interface LinhaLida {
  user: number;
  livro: number;
  capitulo: number;
  primeira: string; // primeira data de leitura do capítulo dentro do ano
}

export interface Participante {
  id: number;
  nome: string;
  username: string;
  lista: 'protestante' | 'catolica';
}

export interface LinhaClube {
  id: number;
  nome: string;
  username: string;
  trilha: 66 | 73;
  lidos: number;
  total: number;
  percentual: number;
  concluiuEm: string | null;
}

/** Progresso de cada participante no ano, pela trilha (66 ou 73) da lista do perfil. */
export function calcularClubeAno(
  linhas: LinhaLida[],
  listas: Record<'protestante' | 'catolica', LivroDaLista[]>,
  participantes: Participante[],
): LinhaClube[] {
  const porUsuario = new Map<number, Map<string, string>>();
  for (const l of linhas) {
    let m = porUsuario.get(l.user);
    if (!m) porUsuario.set(l.user, (m = new Map()));
    const k = `${l.livro}:${l.capitulo}`;
    const atual = m.get(k);
    if (!atual || l.primeira < atual) m.set(k, l.primeira);
  }
  return participantes.map((p) => {
    const lista = listas[p.lista];
    const caps = porUsuario.get(p.id) ?? new Map<string, string>();
    const lidos = [...caps.keys()].map((k) => {
      const [livro, capitulo] = k.split(':').map(Number) as [number, number];
      return { livro, capitulo };
    });
    const progresso = progressoPorLivro(lidos, lista);
    const total = progresso.reduce((s, x) => s + x.total, 0);
    const feitos = progresso.reduce((s, x) => s + x.lidos, 0);
    let concluiuEm: string | null = null;
    if (total > 0 && feitos === total) {
      for (const livro of lista) {
        for (let n = 1; n <= livro.capitulos; n++) {
          const d = caps.get(`${livro.id}:${n}`);
          if (d && (!concluiuEm || d > concluiuEm)) concluiuEm = d;
        }
      }
    }
    return {
      id: p.id,
      nome: p.nome,
      username: p.username,
      trilha: p.lista === 'catolica' ? 73 : 66,
      lidos: feitos,
      total,
      percentual: percentualBiblia(progresso, lista),
      concluiuEm,
    };
  });
}

/** Ranking do clube: só entra quem já registrou ao menos um capítulo; empates dividem a posição. */
export function rankingClubeAno(linhas: LinhaClube[]) {
  const ordenados = linhas
    .filter((l) => l.lidos > 0)
    .map((l) => ({ ...l, valor: l.percentual }))
    .sort((a, b) => b.valor - a.valor || a.nome.localeCompare(b.nome, 'pt-BR'));
  return classificar(ordenados);
}
