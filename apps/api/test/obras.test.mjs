import test from 'node:test';
import assert from 'node:assert/strict';
import { assinarObra, chaveObra, lerMusicBrainz, lerOpenLibrary, lerReferencia, lerTmdb, precisaTraduzir, tituloBrasileiro } from '../dist/obras-puro.js';

test('chave ignora acentos, maiúsculas e pontuação', () => {
  assert.equal(chaveObra('Dom Casmurro!', 'Machado de Assis'), chaveObra('dom  casmurro', 'machado de ássis'));
  assert.notEqual(chaveObra('A', 'B'), chaveObra('A', 'C'));
});

test('Open Library', () => {
  const r = lerOpenLibrary({ docs: [{ key: '/works/OL1W', title: 'Dom Casmurro', author_name: ['Machado de Assis'], first_publish_year: 1899 }, { title: 'sem chave' }] });
  assert.deepEqual(r, [{ categoria: 'livros', fonte: 'openlibrary', fonteId: '/works/OL1W', titulo: 'Dom Casmurro', autor: 'Machado de Assis', ano: 1899 }]);
});

test('TMDB: só filmes e séries', () => {
  const r = lerTmdb({ results: [{ id: 1, media_type: 'movie', title: 'Filme', release_date: '2010-05-01' }, { id: 2, media_type: 'tv', name: 'Série', first_air_date: '2015-01-01' }, { id: 3, media_type: 'person', name: 'Pessoa' }] });
  assert.equal(r.length, 2);
  assert.equal(r[1].fonteId, 'tv-2');
  assert.equal(r[0].ano, 2010);
});

test('MusicBrainz', () => {
  const r = lerMusicBrainz({ recordings: [{ id: 'abc', title: 'Canção', 'artist-credit': [{ name: 'A', joinphrase: ' & ' }, { name: 'B' }], 'first-release-date': '1999-03-02' }] });
  assert.equal(r[0].autor, 'A & B');
  assert.equal(r[0].ano, 1999);
});

test('referência assinada: adulterar invalida', () => {
  const o = { categoria: 'livros', fonte: 'openlibrary', fonteId: 'x', titulo: 'T', autor: null, ano: null };
  const ref = assinarObra(o, 'segredo');
  assert.equal(lerReferencia(ref, 'segredo').titulo, 'T');
  assert.equal(lerReferencia(ref, 'outro'), null);
  const [corpo, sig] = ref.split('.');
  const falso = Buffer.from(JSON.stringify({ ...o, titulo: 'Forjado' })).toString('base64url');
  assert.equal(lerReferencia(`${falso}.${sig}`, 'segredo'), null);
  assert.equal(lerReferencia('lixo', 'segredo'), null);
});

test('Open Library: prefere o título da edição em português', () => {
  const r = lerOpenLibrary({ docs: [
    { key: '/works/OL2W', title: "Harry Potter and the Philosopher's Stone", author_name: ['J. K. Rowling'], first_publish_year: 1997,
      editions: { docs: [{ key: '/books/OL9M', title: 'Harry Potter e a Pedra Filosofal', language: ['por'] }] } },
    { key: '/works/OL3W', title: 'Only English', editions: { docs: [{ title: 'Only English Ed', language: ['eng'] }] } },
  ] });
  assert.equal(r[0].titulo, 'Harry Potter e a Pedra Filosofal');
  assert.equal(r[1].titulo, 'Only English');
});

test('TMDB: título brasileiro quando o resultado veio com o original', () => {
  assert.equal(precisaTraduzir({ media_type: 'movie', title: 'Home Alone', original_title: 'Home Alone', original_language: 'en' }), true);
  assert.equal(precisaTraduzir({ media_type: 'movie', title: 'Esqueceram de Mim', original_title: 'Home Alone', original_language: 'en' }), false);
  assert.equal(precisaTraduzir({ media_type: 'movie', title: 'Cidade de Deus', original_title: 'Cidade de Deus', original_language: 'pt' }), false);
  const t = { translations: [{ iso_3166_1: 'PT', iso_639_1: 'pt', data: { title: 'Sozinho em Casa' } }, { iso_3166_1: 'BR', iso_639_1: 'pt', data: { title: 'Esqueceram de Mim' } }] };
  assert.equal(tituloBrasileiro(t), 'Esqueceram de Mim');
  assert.equal(tituloBrasileiro({ translations: [] }), null);
});
