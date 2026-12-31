import test from 'node:test';
import assert from 'node:assert/strict';
import { emailValido } from '../dist/email-valido.js';

test('e-mail: aceita endereços completos, inclusive de outros países', () => {
  for (const e of ['joice@gmail.com', 'a.b+c@uol.com.br', 'maria@exemplo.co.uk', 'ana@universidade.edu.pt', 'jose@dominio.de', 'x@münchen.de'])
    assert.equal(emailValido(e), true, e);
});

test('e-mail: recusa endereços incompletos', () => {
  for (const e of ['joice@e', 'joice@', '@gmail.com', 'joice', 'joice@gmail', 'joice@gmail.', 'joice@.com', 'a b@gmail.com', 'joice@gmail.c', 'a@@b.com'])
    assert.equal(emailValido(e), false, e);
});
