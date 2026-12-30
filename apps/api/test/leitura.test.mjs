import test from 'node:test';
import assert from 'node:assert/strict';
import { livrosConcluidos, percentualBiblia, progressoPorLivro } from '../dist/leitura.js';

const lista = [
  { id: 1, capitulos: 3, peso: 1 },
  { id: 2, capitulos: 2, peso: 0.5 },
];
const cap = (livro, capitulo, ano, primeira) => ({ livro, capitulo, ano, primeira });

test('livro só conclui com todos os capítulos na temporada', () => {
  const lidos = [cap(1, 1, 2027, '2027-01-01'), cap(1, 2, 2027, '2027-01-02')];
  assert.equal(livrosConcluidos(lidos, lista, 2027).length, 0);
  lidos.push(cap(1, 3, 2027, '2027-01-09'));
  assert.deepEqual(livrosConcluidos(lidos, lista, 2027), [{ livro: 1, em: '2027-01-09' }]);
});

test('conclusão usa a data do último capítulo e conta cada livro uma vez por temporada', () => {
  // Capítulos lidos fora de ordem e em datas diferentes.
  const lidos = [cap(1, 3, 2027, '2027-03-05'), cap(1, 1, 2027, '2027-07-20'), cap(1, 2, 2027, '2027-02-01')];
  assert.deepEqual(livrosConcluidos(lidos, lista, 2027), [{ livro: 1, em: '2027-07-20' }]);
});

test('capítulos de outro ano não completam a temporada', () => {
  const lidos = [cap(1, 1, 2026, '2026-12-31'), cap(1, 2, 2027, '2027-01-01'), cap(1, 3, 2027, '2027-01-02')];
  assert.equal(livrosConcluidos(lidos, lista, 2027).length, 0);
  assert.equal(livrosConcluidos(lidos, lista, 2026).length, 0);
});

test('capítulo fora da lista não conta no progresso', () => {
  const p = progressoPorLivro([{ livro: 2, capitulo: 1 }, { livro: 2, capitulo: 1 }, { livro: 2, capitulo: 9 }], lista);
  assert.deepEqual(p.find((x) => x.livro === 2), { livro: 2, lidos: 1, total: 2 });
});

test('percentual é ponderado pelo peso do livro', () => {
  // Livro 1 (peso 1) completo = 3; livro 2 (peso 0,5) com 0 de 2.
  const p = [{ livro: 1, lidos: 3, total: 3 }, { livro: 2, lidos: 0, total: 2 }];
  assert.equal(percentualBiblia(p, lista), 75); // 3 / (3 + 1)
  assert.equal(percentualBiblia([], lista), 0);
});
