// Catálogo bíblico: livros e número de capítulos da lista protestante (66 livros).
// O id é fixo e é o que as leituras guardam; nunca renumere. A lista católica (73)
// acrescenta livros e ajustes depois da decisão de qual edição serve de referência.
// [id, slug, nome, abreviação, testamento, capítulos]
export type LivroSeed = [number, string, string, string, 'AT' | 'NT', number];

export const LIVROS_PROTESTANTE: LivroSeed[] = [
  [1, 'genesis', 'Gênesis', 'Gn', 'AT', 50],
  [2, 'exodo', 'Êxodo', 'Êx', 'AT', 40],
  [3, 'levitico', 'Levítico', 'Lv', 'AT', 27],
  [4, 'numeros', 'Números', 'Nm', 'AT', 36],
  [5, 'deuteronomio', 'Deuteronômio', 'Dt', 'AT', 34],
  [6, 'josue', 'Josué', 'Js', 'AT', 24],
  [7, 'juizes', 'Juízes', 'Jz', 'AT', 21],
  [8, 'rute', 'Rute', 'Rt', 'AT', 4],
  [9, '1-samuel', '1 Samuel', '1Sm', 'AT', 31],
  [10, '2-samuel', '2 Samuel', '2Sm', 'AT', 24],
  [11, '1-reis', '1 Reis', '1Rs', 'AT', 22],
  [12, '2-reis', '2 Reis', '2Rs', 'AT', 25],
  [13, '1-cronicas', '1 Crônicas', '1Cr', 'AT', 29],
  [14, '2-cronicas', '2 Crônicas', '2Cr', 'AT', 36],
  [15, 'esdras', 'Esdras', 'Esd', 'AT', 10],
  [16, 'neemias', 'Neemias', 'Ne', 'AT', 13],
  [17, 'ester', 'Ester', 'Et', 'AT', 10],
  [18, 'jo', 'Jó', 'Jó', 'AT', 42],
  [19, 'salmos', 'Salmos', 'Sl', 'AT', 150],
  [20, 'proverbios', 'Provérbios', 'Pv', 'AT', 31],
  [21, 'eclesiastes', 'Eclesiastes', 'Ec', 'AT', 12],
  [22, 'canticos', 'Cântico dos Cânticos', 'Ct', 'AT', 8],
  [23, 'isaias', 'Isaías', 'Is', 'AT', 66],
  [24, 'jeremias', 'Jeremias', 'Jr', 'AT', 52],
  [25, 'lamentacoes', 'Lamentações', 'Lm', 'AT', 5],
  [26, 'ezequiel', 'Ezequiel', 'Ez', 'AT', 48],
  [27, 'daniel', 'Daniel', 'Dn', 'AT', 12],
  [28, 'oseias', 'Oseias', 'Os', 'AT', 14],
  [29, 'joel', 'Joel', 'Jl', 'AT', 3],
  [30, 'amos', 'Amós', 'Am', 'AT', 9],
  [31, 'obadias', 'Obadias', 'Ob', 'AT', 1],
  [32, 'jonas', 'Jonas', 'Jn', 'AT', 4],
  [33, 'miqueias', 'Miqueias', 'Mq', 'AT', 7],
  [34, 'naum', 'Naum', 'Na', 'AT', 3],
  [35, 'habacuque', 'Habacuque', 'Hc', 'AT', 3],
  [36, 'sofonias', 'Sofonias', 'Sf', 'AT', 3],
  [37, 'ageu', 'Ageu', 'Ag', 'AT', 2],
  [38, 'zacarias', 'Zacarias', 'Zc', 'AT', 14],
  [39, 'malaquias', 'Malaquias', 'Ml', 'AT', 4],
  [40, 'mateus', 'Mateus', 'Mt', 'NT', 28],
  [41, 'marcos', 'Marcos', 'Mc', 'NT', 16],
  [42, 'lucas', 'Lucas', 'Lc', 'NT', 24],
  [43, 'joao', 'João', 'Jo', 'NT', 21],
  [44, 'atos', 'Atos', 'At', 'NT', 28],
  [45, 'romanos', 'Romanos', 'Rm', 'NT', 16],
  [46, '1-corintios', '1 Coríntios', '1Co', 'NT', 16],
  [47, '2-corintios', '2 Coríntios', '2Co', 'NT', 13],
  [48, 'galatas', 'Gálatas', 'Gl', 'NT', 6],
  [49, 'efesios', 'Efésios', 'Ef', 'NT', 6],
  [50, 'filipenses', 'Filipenses', 'Fp', 'NT', 4],
  [51, 'colossenses', 'Colossenses', 'Cl', 'NT', 4],
  [52, '1-tessalonicenses', '1 Tessalonicenses', '1Ts', 'NT', 5],
  [53, '2-tessalonicenses', '2 Tessalonicenses', '2Ts', 'NT', 3],
  [54, '1-timoteo', '1 Timóteo', '1Tm', 'NT', 6],
  [55, '2-timoteo', '2 Timóteo', '2Tm', 'NT', 4],
  [56, 'tito', 'Tito', 'Tt', 'NT', 3],
  [57, 'filemom', 'Filemom', 'Fm', 'NT', 1],
  [58, 'hebreus', 'Hebreus', 'Hb', 'NT', 13],
  [59, 'tiago', 'Tiago', 'Tg', 'NT', 5],
  [60, '1-pedro', '1 Pedro', '1Pe', 'NT', 5],
  [61, '2-pedro', '2 Pedro', '2Pe', 'NT', 3],
  [62, '1-joao', '1 João', '1Jo', 'NT', 5],
  [63, '2-joao', '2 João', '2Jo', 'NT', 1],
  [64, '3-joao', '3 João', '3Jo', 'NT', 1],
  [65, 'judas', 'Judas', 'Jd', 'NT', 1],
  [66, 'apocalipse', 'Apocalipse', 'Ap', 'NT', 22],
];

// ---------- Lista católica (73 livros) ----------
// Referência adotada: Bíblia CNBB. Os números de Joel, Malaquias, Ester e Daniel abaixo
// foram conferidos na Bíblia CNBB (Joel 4, Malaquias 3, Ester 10, Daniel 14, Sirácida 50, Baruc 6). Trocar um número aqui e publicar
// atualiza o catálogo; o peso de cada livro no cálculo de percentual fica em
// bible_book_lists.peso.
export const LIVROS_DEUTEROCANONICOS: LivroSeed[] = [
  [101, 'tobias', 'Tobias', 'Tb', 'AT', 14],
  [102, 'judite', 'Judite', 'Jt', 'AT', 16],
  [103, '1-macabeus', '1 Macabeus', '1Mc', 'AT', 16],
  [104, '2-macabeus', '2 Macabeus', '2Mc', 'AT', 15],
  [105, 'sabedoria', 'Sabedoria', 'Sb', 'AT', 19],
  [106, 'eclesiastico', 'Sirácida (Eclesiástico)', 'Eclo', 'AT', 50],
  [107, 'baruc', 'Baruc', 'Br', 'AT', 6],
];

/** Livros com divisão em capítulos variável entre edições: entram com peso reduzido no percentual. */
export const LIVROS_VARIAVEIS: Record<string, number> = { joel: 0.5, malaquias: 0.5, ester: 0.5, daniel: 0.5 };

/** Livros cuja divisão em capítulos difere da lista protestante. */
export const CAPITULOS_CATOLICA: Record<string, number> = {
  joel: 4,
  malaquias: 3,
  ester: 10,
  daniel: 14,
};

const ORDEM_AT_CATOLICA = [
  'genesis', 'exodo', 'levitico', 'numeros', 'deuteronomio', 'josue', 'juizes', 'rute',
  '1-samuel', '2-samuel', '1-reis', '2-reis', '1-cronicas', '2-cronicas', 'esdras', 'neemias',
  'tobias', 'judite', 'ester', '1-macabeus', '2-macabeus', 'jo', 'salmos', 'proverbios',
  'eclesiastes', 'canticos', 'sabedoria', 'eclesiastico', 'isaias', 'jeremias', 'lamentacoes',
  'baruc', 'ezequiel', 'daniel', 'oseias', 'joel', 'amos', 'obadias', 'jonas', 'miqueias',
  'naum', 'habacuque', 'sofonias', 'ageu', 'zacarias', 'malaquias',
];

/** [id, ordem, capítulos] da lista católica, na ordem da Bíblia católica. */
export function listaCatolica(): Array<[number, number, number]> {
  const todos = [...LIVROS_PROTESTANTE, ...LIVROS_DEUTEROCANONICOS];
  const por = new Map(todos.map((l) => [l[1], l]));
  const nt = LIVROS_PROTESTANTE.filter((l) => l[4] === 'NT').map((l) => l[1]);
  return [...ORDEM_AT_CATOLICA, ...nt].map((slug, i) => {
    const l = por.get(slug);
    if (!l) throw new Error(`Livro desconhecido no catálogo: ${slug}`);
    return [l[0], i + 1, CAPITULOS_CATOLICA[slug] ?? l[5]];
  });
}
