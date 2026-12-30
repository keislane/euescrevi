import test from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORIAS, marcoConquistado, sortear } from '../dist/missoes-puro.js';
import { MISSOES_INICIAIS } from '../dist/missoes-semente.js';

test('badges: 1ª missão dá o marco 1, a 4ª dá o marco 2, as outras nada', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 8].map(marcoConquistado), [1, null, null, 2, null, null]);
});

test('sorteio: uniforme, evita a proposta atual e funciona com uma só', () => {
  const p = [{ id: 1 }, { id: 2 }, { id: 3 }];
  assert.equal(sortear(p, null, () => 0).id, 1);
  assert.equal(sortear(p, null, () => 0.99).id, 3);
  assert.notEqual(sortear(p, 1, () => 0).id, 1);
  assert.equal(sortear([{ id: 7 }], 7, () => 0.5).id, 7);
  assert.equal(sortear([], null), null);
});

test('biblioteca inicial cobre as 6 categorias', () => {
  for (const c of CATEGORIAS) assert.ok(MISSOES_INICIAIS.filter((m) => m[0] === c).length >= 3, c);
  assert.ok(MISSOES_INICIAIS.every((m) => m[1].length <= 300));
});
