import React from 'react';
import { createRoot } from 'react-dom/client';

// Tela PROVISÓRIA, só para testar cadastro, login e convites.
// O visual definitivo vem do design da Eu escrevi.
const API = import.meta.env.VITE_API_URL || 'https://api.euescrevi.com';

async function chamar(caminho, opcoes = {}) {
  const r = await fetch(API + caminho, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    ...opcoes,
    body: opcoes.body ? JSON.stringify(opcoes.body) : undefined,
  });
  const dados = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, dados };
}

const estilo = {
  pagina: { fontFamily: 'system-ui, sans-serif', maxWidth: 420, margin: '0 auto', padding: 24 },
  campo: { display: 'block', width: '100%', boxSizing: 'border-box', padding: 10, margin: '6px 0 14px', fontSize: 16 },
  botao: { padding: '10px 16px', fontSize: 16, cursor: 'pointer' },
  erro: { color: '#b3261e' },
};

// Aceita só números e monta DD/MM/AAAA enquanto a pessoa digita.
function mascararData(texto) {
  const n = texto.replace(/\D/g, '').slice(0, 8);
  if (n.length <= 2) return n;
  if (n.length <= 4) return `${n.slice(0, 2)}/${n.slice(2)}`;
  return `${n.slice(0, 2)}/${n.slice(2, 4)}/${n.slice(4)}`;
}

// DD/MM/AAAA -> AAAA-MM-DD (formato que a API recebe). Devolve '' se estiver incompleta.
function dataParaIso(br) {
  const m = br.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : '';
}

function Campo({ rotulo, ...props }) {
  return (
    <label>
      {rotulo}
      <input style={estilo.campo} {...props} />
    </label>
  );
}

function Entrar({ aoEntrar }) {
  const [login, setLogin] = React.useState('');
  const [senha, setSenha] = React.useState('');
  const [erro, setErro] = React.useState('');
  async function enviar(e) {
    e.preventDefault();
    setErro('');
    const r = await chamar('/auth/entrar', { method: 'POST', body: { login, senha } });
    if (r.ok) aoEntrar();
    else setErro(r.dados.erro || 'Não foi possível entrar.');
  }
  return (
    <form onSubmit={enviar}>
      <Campo rotulo="E-mail ou @usuário" value={login} onChange={(e) => setLogin(e.target.value)} />
      <Campo rotulo="Senha" type="password" value={senha} onChange={(e) => setSenha(e.target.value)} />
      {erro && <p style={estilo.erro}>{erro}</p>}
      <button style={estilo.botao}>Entrar</button>
    </form>
  );
}

function Cadastro({ aoEntrar }) {
  const codigoDaUrl = new URLSearchParams(location.search).get('convite') || '';
  const [f, setF] = React.useState({ codigo: codigoDaUrl, username: '', nome: '', email: '', senha: '', nascimento: '', maiorDeIdade: false });
  const [erro, setErro] = React.useState('');
  const muda = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  async function enviar(e) {
    e.preventDefault();
    setErro('');
    const iso = dataParaIso(f.nascimento);
    if (!iso) {
      setErro('Informe a data de nascimento no formato dia/mês/ano, por exemplo 25/12/1990.');
      return;
    }
    const r = await chamar('/auth/cadastro', { method: 'POST', body: { ...f, nascimento: iso } });
    if (r.ok) {
      history.replaceState(null, '', '/');
      aoEntrar();
    } else setErro(r.dados.erro || 'Não foi possível criar a conta.');
  }
  return (
    <form onSubmit={enviar}>
      <Campo rotulo="Código do convite" value={f.codigo} onChange={muda('codigo')} />
      <Campo rotulo="@usuário" value={f.username} onChange={muda('username')} />
      <Campo rotulo="Nome" value={f.nome} onChange={muda('nome')} />
      <Campo rotulo="E-mail" type="email" value={f.email} onChange={muda('email')} />
      <Campo rotulo="Senha (mínimo 10 caracteres)" type="password" value={f.senha} onChange={muda('senha')} />
      <Campo
        rotulo="Data de nascimento (dia/mês/ano)"
        inputMode="numeric"
        placeholder="DD/MM/AAAA"
        autoComplete="bday"
        maxLength={10}
        value={f.nascimento}
        onChange={(e) => setF({ ...f, nascimento: mascararData(e.target.value) })}
      />
      <label style={{ display: 'block', margin: '0 0 14px' }}>
        <input type="checkbox" checked={f.maiorDeIdade} onChange={muda('maiorDeIdade')} /> Tenho 18 anos ou mais
      </label>
      {erro && <p style={estilo.erro}>{erro}</p>}
      <button style={estilo.botao}>Criar conta</button>
    </form>
  );
}


function EsqueciSenha({ voltar }) {
  const [email, setEmail] = React.useState('');
  const [msg, setMsg] = React.useState('');
  const [erro, setErro] = React.useState('');
  async function enviar(e) {
    e.preventDefault();
    setErro('');
    const r = await chamar('/auth/esqueci', { method: 'POST', body: { email } });
    if (r.ok) setMsg(r.dados.mensagem);
    else setErro(r.dados.erro || 'Não foi possível enviar agora.');
  }
  return (
    <form onSubmit={enviar}>
      <p>Informe o e-mail da sua conta para receber o link de redefinição.</p>
      <Campo rotulo="E-mail" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      {erro && <p style={estilo.erro}>{erro}</p>}
      {msg && <p>{msg}</p>}
      <button style={estilo.botao}>Enviar link</button>{' '}
      <button type="button" onClick={voltar}>Voltar</button>
    </form>
  );
}

function Redefinir() {
  const token = new URLSearchParams(location.search).get('redefinir') || '';
  const [senha, setSenha] = React.useState('');
  const [erro, setErro] = React.useState('');
  const [feito, setFeito] = React.useState(false);
  async function enviar(e) {
    e.preventDefault();
    setErro('');
    const r = await chamar('/auth/redefinir', { method: 'POST', body: { token, senha } });
    if (r.ok) setFeito(true);
    else setErro(r.dados.erro || 'Não foi possível redefinir agora.');
  }
  if (feito) {
    return (
      <p>
        Senha alterada. <a href="/">Entrar</a>
      </p>
    );
  }
  return (
    <form onSubmit={enviar}>
      <Campo rotulo="Nova senha (mínimo 10 caracteres)" type="password" value={senha} onChange={(e) => setSenha(e.target.value)} />
      {erro && <p style={estilo.erro}>{erro}</p>}
      <button style={estilo.botao}>Salvar nova senha</button>
    </form>
  );
}

function Perfil({ usuario, aoSalvar }) {
  const [nome, setNome] = React.useState(usuario.nome);
  const [lista, setLista] = React.useState(usuario.lista);
  const [msg, setMsg] = React.useState('');
  async function salvar(e) {
    e.preventDefault();
    setMsg('');
    const r = await chamar('/eu', { method: 'PATCH', body: { nome, lista } });
    if (r.ok) {
      setMsg('Salvo.');
      aoSalvar();
    } else setMsg(r.dados.erro || 'Não foi possível salvar.');
  }
  return (
    <form onSubmit={salvar}>
      <h2>Perfil</h2>
      <Campo rotulo="Nome de exibição" value={nome} onChange={(e) => setNome(e.target.value)} />
      <label>
        Lista bíblica
        <select style={estilo.campo} value={lista} onChange={(e) => setLista(e.target.value)}>
          <option value="protestante">Protestante (66 livros)</option>
          <option value="catolica">Católica (73 livros)</option>
        </select>
      </label>
      {lista === 'catolica' && (
        <p>
          Aviso: a divisão em capítulos de Joel, Malaquias, Ester e Daniel varia entre as edições da Bíblia. Usamos a CNBB como referência e esses livros têm peso menor no percentual. Se a sua edição for diferente, conclua o livro mesmo assim.
        </p>
      )}
      {msg && <p>{msg}</p>}
      <button style={estilo.botao}>Salvar</button>
    </form>
  );
}

function EmailTeste() {
  const [msg, setMsg] = React.useState('');
  async function enviar() {
    setMsg('Enviando…');
    const r = await chamar('/eu/email-teste', { method: 'POST' });
    setMsg(r.ok ? 'E-mail de teste enviado para você.' : 'Falha no envio. Veja os logs da API.');
  }
  return (
    <p>
      <button onClick={enviar}>Enviar e-mail de teste (admin)</button> {msg}
    </p>
  );
}

function Convites() {
  const [dados, setDados] = React.useState(null);
  const [novo, setNovo] = React.useState(null);
  const [erro, setErro] = React.useState('');
  const carregar = React.useCallback(async () => {
    const r = await chamar('/convites');
    if (r.ok) setDados(r.dados);
  }, []);
  React.useEffect(() => { carregar(); }, [carregar]);
  async function gerar() {
    setErro('');
    const r = await chamar('/convites', { method: 'POST' });
    if (r.ok) setNovo(r.dados);
    else setErro(r.dados.erro || 'Não foi possível gerar o convite.');
    carregar();
  }
  async function revogar(id) {
    await chamar(`/convites/${id}/revogar`, { method: 'POST' });
    carregar();
  }
  if (!dados) return <p>Carregando convites…</p>;
  return (
    <section>
      <h2>Convites</h2>
      <p>{dados.cota ? `Você tem ${dados.cota.livres} de ${dados.cota.total} convites livres.` : 'Convites sem limite (admin).'}</p>
      <button style={estilo.botao} onClick={gerar}>Gerar convite</button>
      {erro && <p style={estilo.erro}>{erro}</p>}
      {novo && (
        <p>
          Copie agora, o código não aparece de novo:<br />
          <input style={estilo.campo} readOnly value={novo.link} onFocus={(e) => e.target.select()} />
        </p>
      )}
      <ul>
        {dados.convites.map((c) => (
          <li key={c.id}>
            #{c.id}: {c.status}{c.usadoPor ? ` (@${c.usadoPor})` : ''}{' '}
            {c.status === 'pendente' && <button onClick={() => revogar(c.id)}>revogar</button>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function App() {
  const [usuario, setUsuario] = React.useState(undefined);
  const [esqueci, setEsqueci] = React.useState(false);
  const [aba, setAba] = React.useState(new URLSearchParams(location.search).get('convite') ? 'cadastro' : 'entrar');
  const carregar = React.useCallback(async () => {
    const r = await chamar('/eu');
    setUsuario(r.ok ? r.dados.usuario : r.status === 401 ? null : false);
  }, []);
  React.useEffect(() => { carregar(); }, [carregar]);
  async function sair() {
    await chamar('/auth/sair', { method: 'POST' });
    setUsuario(null);
  }
  if (new URLSearchParams(location.search).get('redefinir')) {
    return (
      <main style={estilo.pagina}>
        <h1>Eu escrevi</h1>
        <Redefinir />
      </main>
    );
  }
  return (
    <main style={estilo.pagina}>
      <h1>Eu escrevi</h1>
      <p style={{ color: '#666' }}>Tela provisória de testes.</p>
      {usuario === undefined && <p>Carregando…</p>}
      {usuario === false && <p style={estilo.erro}>A API não respondeu. Tente de novo em instantes.</p>}
      {usuario === null && (
        <>
          <p>
            <button onClick={() => setAba('entrar')} disabled={aba === 'entrar'}>Entrar</button>{' '}
            <button onClick={() => setAba('cadastro')} disabled={aba === 'cadastro'}>Criar conta</button>
          </p>
          {esqueci ? (
            <EsqueciSenha voltar={() => setEsqueci(false)} />
          ) : aba === 'entrar' ? (
            <>
              <Entrar aoEntrar={carregar} />
              <p><button type="button" onClick={() => setEsqueci(true)}>Esqueci minha senha</button></p>
            </>
          ) : (
            <Cadastro aoEntrar={carregar} />
          )}
        </>
      )}
      {usuario && (
        <>
          <p>Olá, <strong>{usuario.nome}</strong> (@{usuario.username}){usuario.papel === 'admin' ? ' · admin' : ''}.</p>
          <p><button style={estilo.botao} onClick={sair}>Sair</button></p>
          <Perfil usuario={usuario} aoSalvar={carregar} />
          {usuario.papel === 'admin' && <EmailTeste />}
          <Convites />
        </>
      )}
    </main>
  );
}

createRoot(document.getElementById('root')).render(<App />);
