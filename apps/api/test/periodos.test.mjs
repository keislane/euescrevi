import test from 'node:test';
import assert from 'node:assert/strict';
import { classificar, intervaloDeChave, periodosDe } from '../dist/periodos.js';

test('semana da virada 2026/2027 é a mesma e vai de segunda a domingo', () => {
  for (const d of ['2026-12-28', '2026-12-31', '2027-01-01', '2027-01-03']) {
    const s = periodosDe(d).semana;
    assert.deepEqual([s.chave, s.inicio, s.fim], ['2026-W53', '2026-12-28', '2027-01-03']);
  }
  assert.equal(periodosDe('2027-01-04').semana.chave, '2027-W01');
  assert.equal(periodosDe('2027-01-04').semana.inicio, '2027-01-04');
});

test('mês e ano', () => {
  const p = periodosDe('2028-02-10');
  assert.deepEqual([p.mes.chave, p.mes.inicio, p.mes.fim], ['2028-02', '2028-02-01', '2028-02-29']);
  assert.deepEqual([p.ano.chave, p.ano.inicio, p.ano.fim], ['2028', '2028-01-01', '2028-12-31']);
});

test('chave reconstrói o mesmo intervalo', () => {
  for (const d of ['2026-12-30', '2027-03-15', '2028-01-01', '2025-12-29']) {
    const p = periodosDe(d);
    for (const k of ['semana', 'mes', 'ano']) assert.deepEqual(intervaloDeChave(k, p[k].chave), p[k]);
  }
  assert.equal(intervaloDeChave('semana', '2026-W54'), null);
  assert.equal(intervaloDeChave('mes', '2026-13'), null);
  assert.equal(intervaloDeChave('semana', 'x'), null);
});

test('classificação: empates dividem a posição', () => {
  const r = classificar([{ valor: 5 }, { valor: 5 }, { valor: 3 }, { valor: 1 }]).map((x) => x.posicao);
  assert.deepEqual(r, [1, 1, 3, 4]);
  assert.deepEqual(classificar([]), []);
});
