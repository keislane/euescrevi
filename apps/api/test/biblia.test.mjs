import test from 'node:test';
import assert from 'node:assert/strict';
import { LIVROS_PROTESTANTE } from '../dist/biblia-dados.js';

test('catálogo protestante: 66 livros, 39 + 27, 1189 capítulos', () => {
  assert.equal(LIVROS_PROTESTANTE.length, 66);
  assert.equal(LIVROS_PROTESTANTE.filter((l) => l[4] === 'AT').length, 39);
  assert.equal(LIVROS_PROTESTANTE.filter((l) => l[4] === 'NT').length, 27);
  assert.equal(LIVROS_PROTESTANTE.reduce((s, l) => s + l[5], 0), 1189);
  assert.equal(LIVROS_PROTESTANTE.filter((l) => l[4] === 'AT').reduce((s, l) => s + l[5], 0), 929);
  assert.equal(LIVROS_PROTESTANTE.filter((l) => l[4] === 'NT').reduce((s, l) => s + l[5], 0), 260);
});

test('catálogo: ids de 1 a 66 sem repetição, slugs e abreviações únicos', () => {
  assert.deepEqual(LIVROS_PROTESTANTE.map((l) => l[0]), Array.from({ length: 66 }, (_, i) => i + 1));
  assert.equal(new Set(LIVROS_PROTESTANTE.map((l) => l[1])).size, 66);
  assert.equal(new Set(LIVROS_PROTESTANTE.map((l) => l[3])).size, 66);
});

test('catálogo: livros conhecidos', () => {
  const por = (slug) => LIVROS_PROTESTANTE.find((l) => l[1] === slug);
  assert.equal(por('salmos')[5], 150);
  assert.equal(por('joel')[5], 3);
  assert.equal(por('malaquias')[5], 4);
  assert.equal(por('daniel')[5], 12);
  assert.equal(por('apocalipse')[5], 22);
  assert.equal(LIVROS_PROTESTANTE[0][2], 'Gênesis');
});

import { listaCatolica, LIVROS_DEUTEROCANONICOS } from '../dist/biblia-dados.js';

test('lista católica: 73 livros, ordem 1..73, sem repetição', () => {
  const l = listaCatolica();
  assert.equal(l.length, 73);
  assert.deepEqual(l.map((x) => x[1]), Array.from({ length: 73 }, (_, i) => i + 1));
  assert.equal(new Set(l.map((x) => x[0])).size, 73);
  assert.equal(LIVROS_DEUTEROCANONICOS.length, 7);
});

test('lista católica: capítulos ajustados e total', () => {
  const l = listaCatolica();
  const cap = (slug) => {
    const todos = [...LIVROS_PROTESTANTE, ...LIVROS_DEUTEROCANONICOS];
    const id = todos.find((x) => x[1] === slug)[0];
    return l.find((x) => x[0] === id)[2];
  };
  assert.equal(cap('joel'), 4);
  assert.equal(cap('malaquias'), 3);
  assert.equal(cap('daniel'), 14);
  assert.equal(cap('ester'), 10);
  assert.equal(cap('eclesiastico'), 51);
  assert.equal(cap('salmos'), 150);
  assert.equal(l.reduce((s, x) => s + x[2], 0), 1328);
});
