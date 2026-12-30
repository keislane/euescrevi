import test from 'node:test';
import assert from 'node:assert/strict';
import { hashSenha, conferirSenha, cifrar, decifrar, sha256, iguaisSemVazar, tokenAleatorio } from '../dist/crypto.js';
import { idadeEm, dataValida, hojeBrasilia } from '../dist/idade.js';

test('senha: confere a certa e recusa a errada', async () => {
  const h = await hashSenha('uma-senha-bem-longa-123');
  assert.equal(await conferirSenha('uma-senha-bem-longa-123', h), true);
  assert.equal(await conferirSenha('outra-senha', h), false);
  assert.equal(await conferirSenha('x', 'lixo'), false);
});

test('data de nascimento: cifra e decifra, e a chave errada falha', () => {
  const blob = cifrar('1990-05-17', 'segredo-de-teste');
  assert.equal(decifrar(blob, 'segredo-de-teste'), '1990-05-17');
  assert.throws(() => decifrar(blob, 'outro-segredo'));
  assert.notEqual(cifrar('1990-05-17', 'segredo-de-teste').toString('hex'), blob.toString('hex'));
});

test('idade: aniversário ainda não chegou, no dia e depois', () => {
  assert.equal(idadeEm('2008-12-31', '2026-12-30'), 17);
  assert.equal(idadeEm('2008-12-30', '2026-12-30'), 18);
  assert.equal(idadeEm('2008-12-29', '2026-12-30'), 18);
  assert.equal(idadeEm('2000-02-29', '2026-02-28'), 25);
  assert.equal(idadeEm('2000-02-29', '2026-03-01'), 26);
});

test('datas inválidas são recusadas', () => {
  assert.equal(dataValida('2026-02-30'), false);
  assert.equal(dataValida('26-02-01'), false);
  assert.equal(dataValida('2024-02-29'), true);
  assert.match(hojeBrasilia(), /^\d{4}-\d{2}-\d{2}$/);
});

test('hash e comparação de códigos', () => {
  assert.equal(sha256('abc').length, 64);
  assert.equal(iguaisSemVazar('a', 'a'), true);
  assert.equal(iguaisSemVazar('a', 'b'), false);
  assert.notEqual(tokenAleatorio(), tokenAleatorio());
});

import { textoParaHtml } from '../dist/email.js';

test('e-mail: link vira clicável e HTML é escapado', () => {
  const h = textoParaHtml('Abra https://app.euescrevi.com/?redefinir=abc123 agora <b>');
  assert.match(h, /<a href="https:\/\/app\.euescrevi\.com\/\?redefinir=abc123">/);
  assert.match(h, /&lt;b&gt;/);
});
