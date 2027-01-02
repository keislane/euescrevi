/** Contatos do site. Para trocar o Instagram, mude só o @ aqui. */
export const INSTAGRAM_USUARIO = 'euescrevi.site';
export const INSTAGRAM_URL = `https://www.instagram.com/${INSTAGRAM_USUARIO}/`;
export const EMAIL_CONTATO = 'contato@euescrevi.com';
export const APP_URL = import.meta.env.PUBLIC_APP_URL ?? 'https://app.euescrevi.com';
export const API_URL = import.meta.env.PUBLIC_API_URL ?? 'https://api.euescrevi.com';

/** Passagem bíblica aberta numa Bíblia online (BibleGateway, versão Almeida Revista e Corrigida). */
export const linkBiblia = (ref: string) => `https://www.biblegateway.com/passage/?search=${encodeURIComponent(ref)}&version=ARC`;

export const CORES_CARTAO = ['#e9dfff', '#d4f3e5', '#ffe49a', '#f6cbd9', '#d3dffa'];
