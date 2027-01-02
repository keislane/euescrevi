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

test('formatação do blog: sublinhado, marca-texto, itálico e citação de destaque em qualquer posição', () => {
  const h = renderizarMarkdown('>> Abertura com **força**\n\nTexto com ++sublinhado++, ==destaque==, *itálico* e **negrito**.\n\n> citação comum\n\n>> No meio\n\nFim.\n\n>> E no fim');
  assert.equal((h.match(/<aside class="destaque">/g) ?? []).length, 3);
  assert.ok(h.includes('<aside class="destaque">Abertura com <strong>força</strong></aside>'));
  assert.ok(h.includes('<u>sublinhado</u>') && h.includes('<mark>destaque</mark>') && h.includes('<em>itálico</em>'));
  assert.ok(h.includes('<blockquote>'));
  // classes e tags não previstas são removidas
  assert.ok(!renderizarMarkdown('<aside class="hack" onclick="x()">a</aside>').includes('hack'));
  assert.ok(!renderizarMarkdown('<u onclick="x()">a</u>').includes('onclick'));
  // sem confundir contas e textos comuns
  assert.ok(renderizarMarkdown('2 + 2 == 4 e a++b').includes('2 + 2 == 4'));
});

test('resumo automático ignora os marcadores', () => {
  assert.equal(resumoAutomatico('>> Olá ==mundo== ++bom++'), 'Olá mundo bom');
});

test('citação em destaque aceita cor escolhida e rejeita cor inválida', async () => {
  const { renderizarMarkdown, listaDeReferencias } = await import('../dist/blog-puro.js');
  assert.match(renderizarMarkdown('>>#d9e85b Confie'), /<aside class="destaque" style="--q:#d9e85b">Confie<\/aside>/);
  assert.match(renderizarMarkdown('>> Sem cor'), /<aside class="destaque">Sem cor<\/aside>/);
  assert.doesNotMatch(renderizarMarkdown('>>#zzzzzz Ruim'), /--q/);
  assert.deepEqual(listaDeReferencias('João 3:16\n\n  Salmos 23  \n'), ['João 3:16', 'Salmos 23']);
});
