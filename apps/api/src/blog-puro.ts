import { marked } from 'marked';
import sanitizeHtml from 'sanitize-html';

/** "Açaí & Fé!" vira "acai-e-fe". */
export function slugificar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' e ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '');
}

/** Markdown para HTML seguro: só marcas de texto, links http/https/mailto, sem scripts nem imagens externas. */
export function renderizarMarkdown(md: string): string {
  const bruto = marked.parse(md, { async: false, gfm: true, breaks: false }) as string;
  return sanitizeHtml(bruto, {
    allowedTags: [...sanitizeHtml.defaults.allowedTags, 'h2'],
    allowedAttributes: { a: ['href', 'title', 'rel', 'target'] },
    allowedSchemes: ['http', 'https', 'mailto'],
    transformTags: {
      a: (tag, atributos) => {
        const href = atributos.href ?? '';
        const externo = /^https?:\/\//i.test(href);
        return { tagName: 'a', attribs: { ...atributos, ...(externo ? { rel: 'noopener noreferrer', target: '_blank' } : {}) } };
      },
    },
  });
}

export function minutosDeLeitura(md: string): number {
  const palavras = md.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(palavras / 200));
}

export interface CategoriaBlog {
  slug: string;
  nome: string;
  descricao: string;
}

export interface ArtigoBlog {
  slug: string;
  titulo: string;
  resumo: string;
  html: string;
  categoria: string | null;
  publicadoEm: string; // ISO UTC
  atualizadoEm: string; // ISO UTC
  minutos: number;
}

/** Conteúdo exato do arquivo que o site estático lê. Ordem fixa: o mesmo conteúdo gera o mesmo arquivo. */
export function montarBlogJson(categorias: CategoriaBlog[], artigos: ArtigoBlog[]): string {
  const cats = [...categorias].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const arts = [...artigos].sort((a, b) => b.publicadoEm.localeCompare(a.publicadoEm) || a.slug.localeCompare(b.slug));
  return JSON.stringify({ categorias: cats, artigos: arts }, null, 2) + '\n';
}

/** Resumo automático (primeiras palavras do texto) quando o autor não escreve um. */
export function resumoAutomatico(md: string, max = 200): string {
  const texto = md.replace(/[#>*_`\[\]()!-]/g, ' ').replace(/\s+/g, ' ').trim();
  if (texto.length <= max) return texto;
  return texto.slice(0, max).replace(/\s+\S*$/, '') + '…';
}
