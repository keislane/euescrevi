// A Hostinger só lê no painel linhas em JSON com timestamp, level e message.
type Nivel = 'INFO' | 'WARN' | 'ERROR';

function escrever(level: Nivel, message: string, extra?: unknown): void {
  const detalhe = extra instanceof Error ? `${extra.name}: ${extra.message}` : extra ? String(extra) : '';
  const linha = JSON.stringify({
    timestamp: new Date().toISOString(),
    level: level,
    message: detalhe ? `${message} (${detalhe})` : message,
  });
  if (level === 'ERROR') console.error(linha);
  else console.log(linha);
}

export const log = {
  info: (m: string) => escrever('INFO', m),
  warn: (m: string, e?: unknown) => escrever('WARN', m, e),
  erro: (m: string, e?: unknown) => escrever('ERROR', m, e),
};
