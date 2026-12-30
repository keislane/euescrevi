import test from 'node:test';
import assert from 'node:assert/strict';
import { calcularClubeAno, rankingClubeAno } from '../dist/clube-ano.js';

const listas = {
  protestante: [{ id: 1, capitulos: 2, peso: 1 }, { id: 2, capitulos: 2, peso: 0.5 }],
  catolica: [{ id: 1, capitulos: 2, peso: 1 }, { id: 2, capitulos: 2, peso: 0.5 }, { id: 9, capitulos: 2, peso: 1 }],
};
const gente = [
  { id: 1, nome: 'Ana', username: 'ana', lista: 'protestante' },
  { id: 2, nome: 'Bia', username: 'bia', lista: 'catolica' },
  { id: 3, nome: 'Caio', username: 'caio', lista: 'protestante' },
];
const l = (user, livro, capitulo, primeira) => ({ user, livro, capitulo, primeira });

test('percentual por trilha, conclusão e quem ainda não leu fica fora do ranking', () => {
  const linhas = [
    l(1, 1, 1, '2027-01-02'), l(1, 1, 2, '2027-01-03'), l(1, 2, 1, '2027-02-01'), l(1, 2, 2, '2027-03-09'), // Ana completa a trilha de 66
    l(2, 1, 1, '2027-01-05'), l(2, 1, 2, '2027-01-06'),                                                  // Bia (73): 2 de 6 capítulos
  ];
  const calc = calcularClubeAno(linhas, listas, gente);
  const ana = calc.find((x) => x.id === 1);
  assert.equal(ana.percentual, 100);
  assert.equal(ana.concluiuEm, '2027-03-09');
  assert.equal(ana.trilha, 66);
  const bia = calc.find((x) => x.id === 2);
  assert.equal(bia.trilha, 73);
  assert.equal(bia.concluiuEm, null);
  assert.equal(bia.percentual, 40); // 2 de 5 (pesos: 2 + 1 + 2)
  const r = rankingClubeAno(calc);
  assert.deepEqual(r.map((x) => [x.item.nome, x.posicao]), [['Ana', 1], ['Bia', 2]]);
});

test('empate no percentual divide a posição', () => {
  const linhas = [l(1, 1, 1, '2027-01-02'), l(3, 1, 2, '2027-01-04')];
  const r = rankingClubeAno(calcularClubeAno(linhas, listas, gente));
  assert.deepEqual(r.map((x) => x.posicao), [1, 1]);
});
