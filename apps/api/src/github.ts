import { createRequire } from 'node:module';

// Acesso mínimo ao GitHub para publicar o arquivo do blog. É a única peça que depende da rede.
export interface ArquivoGit {
  conteudo: string;
  sha: string;
}

export interface Repositorio {
  ler(caminho: string): Promise<ArquivoGit | null>;
  gravar(caminho: string, conteudo: string, shaAnterior: string | null, mensagem: string): Promise<string>;
}

/** Apenas para testes: grava em uma pasta local em vez do GitHub (só ativa se GITHUB_FAKE_DIR existir). */
function repositorioDeTeste(dir: string): Repositorio {
  const fs = createRequire(import.meta.url)('node:fs') as typeof import('node:fs');
  const path = createRequire(import.meta.url)('node:path') as typeof import('node:path');
  const arq = (c: string) => path.join(dir, c.replace(/\//g, '__'));
  return {
    async ler(c) {
      if (!fs.existsSync(arq(c))) return null;
      return { conteudo: fs.readFileSync(arq(c), 'utf8'), sha: String(fs.readFileSync(arq(c) + '.n', 'utf8')) };
    },
    async gravar(c, conteudo, _sha, mensagem) {
      const n = fs.existsSync(arq(c) + '.n') ? Number(fs.readFileSync(arq(c) + '.n', 'utf8')) + 1 : 1;
      fs.writeFileSync(arq(c), conteudo);
      fs.writeFileSync(arq(c) + '.n', String(n));
      fs.appendFileSync(path.join(dir, 'commits.log'), mensagem + '\n');
      return `commit-${n}`;
    },
  };
}

export function repositorioDoGithub(): Repositorio | null {
  if (process.env.GITHUB_FAKE_DIR) return repositorioDeTeste(process.env.GITHUB_FAKE_DIR);
  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_REPO;
  const branch = process.env.GITHUB_BRANCH || 'main';
  if (!token || !repo) return null;
  const base = `https://api.github.com/repos/${repo}/contents`;
  const cab = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'euescrevi-blog',
  };
  return {
    async ler(caminho) {
      const r = await fetch(`${base}/${caminho}?ref=${encodeURIComponent(branch)}`, { headers: cab });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(`GitHub respondeu ${r.status} ao ler o arquivo.`);
      const j = (await r.json()) as { content: string; sha: string };
      return { conteudo: Buffer.from(j.content, 'base64').toString('utf8'), sha: j.sha };
    },
    async gravar(caminho, conteudo, shaAnterior, mensagem) {
      const r = await fetch(`${base}/${caminho}`, {
        method: 'PUT',
        headers: { ...cab, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: mensagem,
          content: Buffer.from(conteudo, 'utf8').toString('base64'),
          branch,
          ...(shaAnterior ? { sha: shaAnterior } : {}),
          committer: { name: 'Eu escrevi', email: 'noreply@euescrevi.com' },
        }),
      });
      if (!r.ok) {
        const texto = (await r.text()).slice(0, 200);
        throw new Error(`GitHub respondeu ${r.status} ao gravar: ${texto}`);
      }
      const j = (await r.json()) as { commit: { sha: string } };
      return j.commit.sha;
    },
  };
}
