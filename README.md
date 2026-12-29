# Eu escrevi

Plataforma cristã gratuita para registrar a leitura da Bíblia entre amigos.
Domínio: euescrevi.com

Este repositório é um monorepo. Cada pasta de `apps/` é um site separado na Hostinger.

| Pasta | O que é | Site na Hostinger | Resultado |
| --- | --- | --- | --- |
| `apps/blog` | Blog em Astro | euescrevi.com | arquivos estáticos em `dist` |
| `apps/app` | App de leitura (React + Vite) | app.euescrevi.com | arquivos estáticos em `dist` |
| `apps/api` | API (Node + Hono) | api.euescrevi.com | processo Node, `npm start` |

## Etapa 1: "olá mundo"

Objetivo: provar que GitHub, Hostinger, domínio e subdomínios funcionam juntos, antes de qualquer funcionalidade.

Configuração de cada site (nomes dos campos como aparecem no hPanel; conferir ao criar):

| Site | Diretório raiz | Comando de build | Comando de início | Saída |
| --- | --- | --- | --- | --- |
| euescrevi.com | `apps/blog` | `npm run build` | (nenhum) | `dist` |
| app.euescrevi.com | `apps/app` | `npm run build` | (nenhum) | `dist` |
| api.euescrevi.com | `apps/api` | `npm run build` | `npm start` | (arquivo de entrada `dist/index.js`) |

Cada app é independente por enquanto, com o próprio `package.json` e `package-lock.json`. O que precisa ser provado:

1. Um commit só em `apps/blog` reconstrói só o blog, ou a Hostinger reconstrói todos os sites.
2. A Hostinger constrói sozinha a cada commit na branch `main`.
3. A API responde em `https://api.euescrevi.com/` com `olá mundo`.
4. O app mostra a resposta da API (precisa de CORS, que entra na etapa 2).

Quando houver código compartilhado (`packages/shared`), o build de cada site passará a rodar na raiz do repositório com filtro de workspace.

## Rodar localmente

```bash
cd apps/api  && npm install && npm run build && npm start   # porta 3000
cd apps/app  && npm install && npm run dev
cd apps/blog && npm install && npm run dev
```

## Segredos

Nenhuma senha, chave ou token entra neste repositório. Valores reais ficam nas variáveis de ambiente da Hostinger. `.env.example` lista só os nomes.
