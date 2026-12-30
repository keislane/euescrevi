import test from 'node:test';
import assert from 'node:assert/strict';
import { fazAniversarioHoje, horaBrasilia, horaValida, janelaLembrete } from '../dist/lembretes-puro.js';

test('janela do lembrete: uma hora para trás, sem passar da meia-noite', () => {
  assert.deepEqual(janelaLembrete('20:07:30'), { de: '19:07:30', ate: '20:07:30' });
  assert.deepEqual(janelaLembrete('00:20:00'), { de: '00:00:00', ate: '00:20:00' });
});

test('hora de Brasília (UTC-3)', () => {
  assert.equal(horaBrasilia(new Date('2027-01-10T23:30:15Z')), '20:30:15');
  assert.equal(horaBrasilia(new Date('2027-01-10T02:00:00Z')), '23:00:00');
});

test('aniversário usa só dia e mês; 29/02 em ano não bissexto vai para 28/02', () => {
  assert.equal(fazAniversarioHoje('1990-05-10', '2027-05-10'), true);
  assert.equal(fazAniversarioHoje('1990-05-10', '2027-05-11'), false);
  assert.equal(fazAniversarioHoje('1992-02-29', '2027-02-28'), true);
  assert.equal(fazAniversarioHoje('1992-02-29', '2028-02-28'), false);
  assert.equal(fazAniversarioHoje('1992-02-29', '2028-02-29'), true);
});

test('hora válida', () => {
  for (const h of ['00:00', '08:30', '23:59']) assert.equal(horaValida(h), true);
  for (const h of ['24:00', '8:30', '12:60', '', 'ab:cd']) assert.equal(horaValida(h), false);
});
