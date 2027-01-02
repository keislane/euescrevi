import test from 'node:test';
import assert from 'node:assert/strict';
import { faixas, agruparPorDia } from '../dist/rotas/leituras.js';

test('faixas junta capítulos seguidos', () => {
  assert.equal(faixas([4, 5, 6, 9]), '4-6, 9');
  assert.equal(faixas([3]), '3');
  assert.equal(faixas([20, 4, 5, 4]), '4-5, 20');
});

test('agruparPorDia agrupa por data e por livro', () => {
  const r = agruparPorDia([
    { data: '2027-02-03', livro: 41, nome: 'Marcos', capitulo: 4 },
    { data: '2027-02-03', livro: 41, nome: 'Marcos', capitulo: 5 },
    { data: '2027-02-03', livro: 43, nome: 'João', capitulo: 3 },
    { data: '2027-02-02', livro: 19, nome: 'Salmos', capitulo: 93 },
  ]);
  assert.deepEqual(r, [
    { data: '2027-02-03', itens: ['Marcos, 4-5', 'João, 3'] },
    { data: '2027-02-02', itens: ['Salmos, 93'] },
  ]);
});
