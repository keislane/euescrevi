import test from 'node:test';
import assert from 'node:assert/strict';
import { desempenhoLivros, diasEntre, rankingClube, somarDias, sucessor } from '../dist/clube.js';

test('datas', () => {
  assert.equal(somarDias('2026-12-30', 7), '2027-01-06');
  assert.equal(diasEntre('2027-01-01', '2027-01-07'), 7);
  assert.equal(diasEntre('2027-01-01', '2027-01-01'), 1);
});

test('clube de livros: capítulos distintos, conclusão pela data do último capítulo', () => {
  const d = desempenhoLivros(
    [
      { user: 1, capitulo: 1, primeira: '2027-01-02' },
      { user: 1, capitulo: 2, primeira: '2027-01-09' },
      { user: 1, capitulo: 2, primeira: '2027-01-03' }, // mesma coisa: vale a primeira data
      { user: 2, capitulo: 1, primeira: '2027-01-02' },
      { user: 2, capitulo: 9, primeira: '2027-01-02' }, // fora do livro
    ],
    2,
  );
  assert.deepEqual(d.get(1), { valor: 2, concluiuEm: '2027-01-03' });
  assert.deepEqual(d.get(2), { valor: 1, concluiuEm: null });
});

test('ranking do clube: empate divide posição e quem não leu aparece com 0', () => {
  const membros = [
    { id: 1, nome: 'Ana', username: 'ana' },
    { id: 2, nome: 'Bia', username: 'bia' },
    { id: 3, nome: 'Caio', username: 'caio' },
  ];
  const r = rankingClube(membros, new Map([[1, { valor: 3 }], [2, { valor: 3 }]]));
  assert.deepEqual(r.map((x) => [x.item.nome, x.posicao, x.item.valor]), [['Ana', 1, 3], ['Bia', 1, 3], ['Caio', 3, 0]]);
});

test('sucessão do administrador', () => {
  const m = (id, nome, papel, entrou) => ({ id, nome, username: nome, papel, entrou });
  assert.equal(sucessor([m(1, 'Zé', 'admin', '1'), m(2, 'Bia', 'coadmin', '3'), m(3, 'Ana', 'coadmin', '4'), m(4, 'Caio', 'membro', '2')]).nome, 'Ana');
  assert.equal(sucessor([m(1, 'Zé', 'admin', '1'), m(4, 'Caio', 'membro', '2'), m(5, 'Dani', 'membro', '1')]).nome, 'Dani');
  assert.equal(sucessor([m(1, 'Zé', 'admin', '1')]), null);
});
