import test from 'node:test';
import assert from 'node:assert/strict';
import { emailValido, sugerirDominio, distancia } from '../dist/email-valido.js';

test('e-mail: aceita endereços completos, inclusive de outros países', () => {
  for (const e of ['joice@gmail.com', 'a.b+c@uol.com.br', 'maria@exemplo.co.uk', 'ana@universidade.edu.pt', 'jose@dominio.de', 'x@münchen.de'])
    assert.equal(emailValido(e), true, e);
});

test('e-mail: recusa endereços incompletos', () => {
  for (const e of ['joice@e', 'joice@', '@gmail.com', 'joice', 'joice@gmail', 'joice@gmail.', 'joice@.com', 'a b@gmail.com', 'joice@gmail.c', 'a@@b.com'])
    assert.equal(emailValido(e), false, e);
});

test('e-mail: sugere o provedor famoso quando o domínio é quase igual', () => {
  assert.equal(sugerirDominio('joice@gnail.com'), 'joice@gmail.com');
  assert.equal(sugerirDominio('joice@gmial.com'), 'joice@gmail.com');
  assert.equal(sugerirDominio('joice@hotmial.com'), 'joice@hotmail.com');
  assert.equal(sugerirDominio('joice@gmail.con'), 'joice@gmail.com');
  assert.equal(sugerirDominio('joice@gmail.com'), null);
  assert.equal(sugerirDominio('joice@uol.com.br'), null);
  assert.equal(sugerirDominio('joice@igreja.org.br'), null);
  assert.equal(distancia('abc', 'acb'), 1);
});
