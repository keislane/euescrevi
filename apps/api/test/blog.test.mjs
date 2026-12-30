import test from 'node:test';
import assert from 'node:assert/strict';
import { minutosDeLeitura, montarBlogJson, renderizarMarkdown, resumoAutomatico, slugificar } from '../dist/blog-puro.js';

test('slug: acentos, símbolos e tamanho', () => {
  assert.equal(slugificar('Açaí & Fé: por que ler?'), 'acai-e-fe-por-que-ler');
  assert.equal(slugificar('  --Olá,   mundo!--  '), 'ola-mundo');
  assert.equal(slugificar('x'.repeat(200)).length, 80);
  assert.equal(slugificar('???'), '');
});

test('markdown vira HTML e o perigoso é removido', () => {
  const h = renderizarMarkdown('# Título\n\nTexto com **negrito** e [link](https://exemplo.com).\n\n<script>alert(1)</script>\n\n[ruim](javascript:alert(1))\n\n![img](https://x.com/a.png)');
  assert.match(h, /<strong>negrito<\/strong>/);
  assert.match(h, /href="https:\/\/exemplo\.com"[^>]*rel="noopener noreferrer"/);
  assert.doesNotMatch(h, /<script/i);
  assert.doesNotMatch(h, /javascript:/i);
  assert.doesNotMatch(h, /<img/i);
});

test('minutos de leitura e resumo automático', () => {
  assert.equal(minutosDeLeitura('palavra '.repeat(10)), 1);
  assert.equal(minutosDeLeitura('palavra '.repeat(1000)), 5);
  const r = resumoAutomatico('Uma frase bem longa. '.repeat(30), 60);
  assert.ok(r.length <= 61 && r.endsWith('…'));
});

test('arquivo do blog é determinístico: mesma entrada, mesmo texto, mais novo primeiro', () => {
  const a = { slug: 'a', titulo: 'A', resumo: '', html: '', categoria: null, publicadoEm: '2027-01-01T00:00:00.000Z', atualizadoEm: '2027-01-01T00:00:00.000Z', minutos: 1 };
  const b = { ...a, slug: 'b', publicadoEm: '2027-02-01T00:00:00.000Z' };
  const um = montarBlogJson([], [a, b]);
  const dois = montarBlogJson([], [b, a]);
  assert.equal(um, dois);
  assert.equal(JSON.parse(um).artigos[0].slug, 'b');
});

test('imagens: só as enviadas por nós (img:CODIGO) aparecem; externas somem', () => {
  const id = 'a'.repeat(20);
  const h = renderizarMarkdown(`![foto](img:${id})\n\n![fora](https://x.com/a.png)\n\n![falso](img:zzz)`, 'https://api.exemplo.com');
  assert.ok(h.includes(`src="https://api.exemplo.com/blog/img/${id}"`));
  assert.ok(h.includes('loading="lazy"'));
  assert.ok(!h.includes('x.com'));
  assert.equal((h.match(/<img/g) ?? []).length, 1);
});
