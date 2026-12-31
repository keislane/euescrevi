import React from 'react';
import { createRoot } from 'react-dom/client';
import './estilo.css';

// Tela PROVISÓRIA, só para testar cadastro, login e convites.
// O visual definitivo vem do design da Eu escrevi.
const API = import.meta.env.VITE_API_URL || 'https://api.euescrevi.com';

async function chamar(caminho, opcoes = {}) {
  try {
    const r = await fetch(API + caminho, {
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      ...opcoes,
      body: opcoes.body ? JSON.stringify(opcoes.body) : undefined,
    });
    const dados = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, dados };
  } catch {
    // Sem internet ou API fora do ar: devolve um erro comum em vez de travar a tela.
    return { ok: false, status: 0, dados: { erro: 'Sem conexão no momento. Tente novamente.' } };
  }
}

// O visual fica em estilo.css; aqui só o que ainda é referenciado pelos componentes.
const estilo = {
  pagina: {},
  campo: {},
  botao: { background: 'var(--lima)', color: '#303044', width: '100%', borderRadius: 20, padding: '14px 20px', fontSize: '.95rem' },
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

const DOMINIOS_COMUNS = ['gmail.com', 'hotmail.com', 'outlook.com', 'yahoo.com', 'yahoo.com.br', 'icloud.com', 'uol.com.br', 'bol.com.br', 'terra.com.br', 'live.com', 'msn.com', 'proton.me', 'protonmail.com'];
function distanciaTexto(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}

// Campo de e-mail: sugere provedores comuns depois do "@" e, se o domínio for quase igual a um famoso (gnail.com, gmial.com…),
// pergunta "Você quis dizer…?". A pessoa corrige com um toque, ou confirma que está certo (o servidor também confere).
function CampoEmail({ rotulo = 'E-mail', value, onChange, confirmado = false, aoConfirmar, ...props }) {
  const id = React.useId();
  const [local, dominio = ''] = value.split('@');
  const dom = dominio.toLowerCase();
  const tem = value.includes('@');
  const opcoes = tem ? DOMINIOS_COMUNS.filter((d) => d.startsWith(dom) && d !== dom).slice(0, 6) : [];
  const certo = tem && dom.includes('.') && !DOMINIOS_COMUNS.includes(dom) ? DOMINIOS_COMUNS.find((d) => distanciaTexto(dom, d) === 1) : null;
  return (
    <>
      <label>
        {rotulo}
        <input style={estilo.campo} type="email" list={id} autoComplete="email" inputMode="email" pattern="[^\s@]+@[^\s@]+\.[^\s@.]{2,}" title="Digite o e-mail completo, por exemplo nome@gmail.com" value={value} onChange={onChange} {...props} />
        <datalist id={id}>{opcoes.map((d) => <option key={d} value={`${local}@${d}`} />)}</datalist>
      </label>
      {certo && !confirmado && (
        <small>
          Você quis dizer <button type="button" onClick={() => onChange({ target: { value: `${local}@${certo}` } })}>{local}@{certo}</button>?{' '}
          {aoConfirmar && <button type="button" onClick={aoConfirmar}>Está certo, manter {value}</button>}
        </small>
      )}
    </>
  );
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
  const [f, setF] = React.useState({ codigo: codigoDaUrl, username: '', nome: '', sobrenome: '', email: '', senha: '', nascimento: '', maiorDeIdade: false, emailConfirmado: false });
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
      <Campo rotulo="Nome" value={f.nome} maxLength={30} onChange={muda('nome')} />
      <Campo rotulo="Sobrenome" value={f.sobrenome} maxLength={30} onChange={muda('sobrenome')} />
      <CampoEmail value={f.email} onChange={(e) => setF({ ...f, email: e.target.value, emailConfirmado: false })} confirmado={f.emailConfirmado} aoConfirmar={() => setF({ ...f, emailConfirmado: true })} />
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
      <CampoEmail value={email} onChange={(e) => setEmail(e.target.value)} />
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

function NomeCompleto({ usuario, aoSalvar }) {
  const [nome, setNome] = React.useState(usuario.nomeCompleto ? '' : usuario.nome);
  const [sobrenome, setSobrenome] = React.useState('');
  const [msg, setMsg] = React.useState('');
  if (!usuario.faltaSobrenome) return <p><small>Nome completo (só a administração vê): <strong>{usuario.nomeCompleto}</strong></small></p>;
  async function salvar() {
    const r = await chamar('/eu/nome-completo', { method: 'PUT', body: { nome, sobrenome } });
    if (r.ok) aoSalvar(); else setMsg(r.dados.erro || 'Erro.');
  }
  return (
    <div className="cartao">
      <p>Complete seu nome real (só a administração vê). Depois de salvo, só a administração altera.</p>
      <input value={nome} maxLength={30} onChange={(e) => setNome(e.target.value)} placeholder="Nome" />{' '}
      <input value={sobrenome} maxLength={30} onChange={(e) => setSobrenome(e.target.value)} placeholder="Sobrenome" />{' '}
      <button type="button" onClick={salvar}>Salvar nome</button>
      {msg && <p style={estilo.erro}>{msg}</p>}
    </div>
  );
}

// Exclusão de conta: escondida, pede a senha e depende de aprovação da administração.
function ExcluirConta({ usuario, aoMudar }) {
  const [senha, setSenha] = React.useState('');
  const [msg, setMsg] = React.useState('');
  if (usuario.papel === 'admin') return null;
  async function pedir(e) {
    e.preventDefault();
    if (!window.confirm('Pedir a exclusão da sua conta? Seus dados serão apagados depois que a administração aprovar.')) return;
    const r = await chamar('/eu/exclusao', { method: 'POST', body: { senha } });
    setMsg(r.ok ? '' : r.dados.erro || 'Não foi possível enviar o pedido.');
    setSenha('');
    aoMudar();
  }
  async function cancelar() {
    await chamar('/eu/exclusao', { method: 'DELETE' });
    aoMudar();
  }
  return (
    <details style={{ margin: '24px 0', fontSize: 14 }}>
      <summary>Excluir minha conta</summary>
      {usuario.exclusaoSolicitadaEm ? (
        <p>
          Pedido enviado em {new Date(usuario.exclusaoSolicitadaEm).toLocaleDateString('pt-BR')}. Vamos concluir em até 7 dias.{' '}
          <button onClick={cancelar}>Cancelar pedido</button>
        </p>
      ) : (
        <form onSubmit={pedir}>
          <p>Ao excluir, suas leituras, estante, comentários, participações e demais dados são apagados e não podem ser recuperados. Se você administra clubes, eles passam para outra pessoa do clube. A administração confirma o pedido em até 7 dias.</p>
          <Campo rotulo="Digite sua senha para confirmar" type="password" value={senha} onChange={(e) => setSenha(e.target.value)} required />
          {msg && <p style={estilo.erro}>{msg}</p>}
          <button type="submit">Pedir exclusão da conta</button>
        </form>
      )}
    </details>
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
      <Campo rotulo="Como você quer aparecer para os outros (nome de exibição)" value={nome} maxLength={60} onChange={(e) => setNome(e.target.value)} />
      <NomeCompleto usuario={usuario} aoSalvar={aoSalvar} />
      <label>
        Lista bíblica
        <select style={estilo.campo} value={lista} onChange={(e) => setLista(e.target.value)}>
          <option value="protestante">Protestante (66 livros)</option>
          <option value="catolica">Católica (73 livros)</option>
        </select>
      </label>
      {lista === 'catolica' && (
        <p>
          Aviso: a divisão em capítulos de Joel, Malaquias, Ester e Daniel varia entre as edições da Bíblia. Usamos a CNBB como referência. Mais detalhes no FAQ.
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

/** "1-3, 5" vira [1,2,3,5]. Devolve null se o texto não fizer sentido. */
function lerCapitulos(texto) {
  const saida = [];
  for (const parte of texto.split(',').map((x) => x.trim()).filter(Boolean)) {
    const m = parte.match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!m) return null;
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    if (a < 1 || b < a || b - a > 200) return null;
    for (let n = a; n <= b; n++) saida.push(n);
  }
  return saida.length ? saida : null;
}

function hojeBr() {
  const [a, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date()).split('-');
  return `${d}/${m}/${a}`;
}


const UsuarioCtx = React.createContext(null);

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data && e.data.link) window.dispatchEvent(new CustomEvent('abrir-link', { detail: e.data.link }));
  });
}

function ClubeAno() {
  const [d, setD] = React.useState(null);
  const carregar = React.useCallback(async () => {
    const r = await chamar('/clubes/biblia-em-1-ano');
    if (r.ok) setD(r.dados);
  }, []);
  React.useEffect(() => {
    carregar();
  }, [carregar]);
  async function alternar() {
    await chamar('/clubes/biblia-em-1-ano/participar', { method: d.participando ? 'DELETE' : 'POST' });
    carregar();
  }
  if (!d) return null;
  return (
    <section>
      <h2>A Bíblia em 1 ano ({d.ano})</h2>
      <p>Clube oficial. Só contam capítulos lidos em {d.ano}. Sem metas diárias: é só acompanhamento.</p>
      <button onClick={alternar}>{d.participando ? 'Sair do clube' : 'Participar'}</button>
      {d.participando && d.meu && (
        <>
          <div style={{ background: '#eee', height: 14, borderRadius: 7, margin: '12px 0 4px' }}>
            <div style={{ background: '#6a8', height: 14, borderRadius: 7, width: `${d.meu.percentual}%` }} />
          </div>
          <p>
            {d.meu.percentual}% · {d.meu.lidos} de {d.meu.total} capítulos (trilha de {d.meu.trilha} livros)
            {d.meu.concluiuEm && <> · Concluiu em {d.meu.concluiuEm.split('-').reverse().join('/')}</>}
          </p>
        </>
      )}
      <ol style={{ listStyle: 'none', padding: 0 }}>
        {d.ranking.map((x) => (
          <li key={x.username} style={{ fontWeight: x.eu ? 700 : 400 }}>
            {x.posicao}º {x.nome} (@{x.username}, {x.trilha}) {x.percentual}%
            {x.concluiuEm && <> · Concluiu em {x.concluiuEm.split('-').reverse().join('/')}</>}
          </li>
        ))}
      </ol>
      {d.ranking.length === 0 && <p>Ninguém registrou capítulos ainda.</p>}
    </section>
  );
}

function CriarClube({ usuario, aoCriar }) {
  const [livros, setLivros] = React.useState([]);
  const [f, setF] = React.useState({ nome: '', descricao: '', privacidade: 'publico', tipo: 'frequencia', inicio: hojeBr(), fim: '', livro: '', dias: '7', lista: usuario.lista });
  const [msg, setMsg] = React.useState('');
  React.useEffect(() => {
    chamar('/biblia/livros?lista=' + f.lista).then((r) => {
      if (r.ok) {
        setLivros(r.dados.livros);
        setF((x) => ({ ...x, livro: String(r.dados.livros[0]?.id ?? '') }));
      }
    });
  }, [f.lista]);
  const mudar = (k) => (e) => setF({ ...f, [k]: e.target.value });
  async function criar(e) {
    e.preventDefault();
    setMsg('');
    const body = { nome: f.nome, descricao: f.descricao, privacidade: f.privacidade, tipo: f.tipo };
    if (f.tipo === 'frequencia') {
      body.inicio = dataParaIso(f.inicio);
      body.fim = dataParaIso(f.fim);
    } else {
      body.livro = Number(f.livro);
      body.dias = Number(f.dias);
      body.lista = f.lista;
    }
    const r = await chamar('/clubes', { method: 'POST', body });
    if (!r.ok) return setMsg(r.dados.erro || 'Não foi possível criar.');
    aoCriar(r.dados.id);
  }
  return (
    <form onSubmit={criar}>
      <h3>Criar clube</h3>
      <Campo rotulo="Nome" value={f.nome} onChange={mudar('nome')} />
      <Campo rotulo="Descrição (opcional)" value={f.descricao} onChange={mudar('descricao')} />
      <label>Tipo
        <select style={estilo.campo} value={f.tipo} onChange={mudar('tipo')}>
          <option value="frequencia">Frequência (dias de leitura)</option>
          <option value="livros">Livros (todos leem o mesmo livro)</option>
        </select>
      </label>
      <label>Privacidade
        <select style={estilo.campo} value={f.privacidade} onChange={mudar('privacidade')}>
          <option value="publico">Público</option>
          <option value="privado">Privado</option>
        </select>
      </label>
      {f.tipo === 'frequencia' ? (
        <>
          <Campo rotulo="Início (DD/MM/AAAA)" value={f.inicio} onChange={(e) => setF({ ...f, inicio: mascararData(e.target.value) })} inputMode="numeric" />
          <Campo rotulo="Fim (DD/MM/AAAA)" value={f.fim} onChange={(e) => setF({ ...f, fim: mascararData(e.target.value) })} inputMode="numeric" />
        </>
      ) : (
        <>
          <label>Lista
            <select style={estilo.campo} value={f.lista} onChange={mudar('lista')}>
              <option value="protestante">Protestante (66 livros)</option>
              <option value="catolica">Católica (73 livros)</option>
            </select>
          </label>
          <label>Livro
            <select style={estilo.campo} value={f.livro} onChange={mudar('livro')}>
              {livros.map((l) => <option key={l.id} value={l.id}>{l.nome} ({l.capitulos})</option>)}
            </select>
          </label>
          <Campo rotulo="Duração (dias)" value={f.dias} onChange={mudar('dias')} inputMode="numeric" />
        </>
      )}
      {msg && <p style={estilo.erro}>{msg}</p>}
      <button style={estilo.botao}>Criar clube</button>
    </form>
  );
}

// Gestão de participantes: remover (admin e co-admin) e nomear co-admin (só a administração do clube).
function Participantes({ id, papel, aoMudar }) {
  const usuario = React.useContext(UsuarioCtx);
  const [lista, setLista] = React.useState(null);
  const [msg, setMsg] = React.useState('');
  const carregar = React.useCallback(async () => {
    const r = await chamar(`/clubes/${id}/membros`);
    if (r.ok) setLista(r.dados.membros);
  }, [id]);
  React.useEffect(() => { carregar(); }, [carregar]);
  if (!lista) return null;
  async function acao(caminho, metodo, confirmacao) {
    if (confirmacao && !window.confirm(confirmacao)) return;
    const r = await chamar(caminho, { method: metodo });
    setMsg(r.ok ? '' : r.dados.erro || 'Não foi possível concluir.');
    carregar();
    aoMudar();
  }
  const rotulo = { admin: 'administração', coadmin: 'co-admin', membro: 'participante' };
  const podeRemover = (m) => m.username !== usuario?.username && (usuario?.papel === 'admin' || (papel === 'admin' && m.papel !== 'admin') || (papel === 'coadmin' && m.papel === 'membro'));
  return (
    <div>
      <h4>Participantes</h4>
      {msg && <p style={estilo.erro}>{msg}</p>}
      {lista.map((m) => (
        <p key={m.id}>
          {m.nome} (@{m.username}) · {rotulo[m.papel]}{' '}
          {papel === 'admin' && m.papel === 'membro' && <button onClick={() => acao(`/clubes/${id}/coadmins/${m.id}`, 'POST')}>Nomear co-admin</button>}{' '}
          {papel === 'admin' && m.papel === 'coadmin' && <button onClick={() => acao(`/clubes/${id}/coadmins/${m.id}`, 'DELETE')}>Tirar co-admin</button>}{' '}
          {podeRemover(m) && <button onClick={() => acao(`/clubes/${id}/membros/${m.id}`, 'DELETE', `Remover ${m.nome} do clube?`)}>Remover</button>}
        </p>
      ))}
    </div>
  );
}

function DetalheClube({ id, voltar }) {
  const [aba, setAba] = React.useState('ranking');
  const [d, setD] = React.useState(null);
  const [pedidos, setPedidos] = React.useState([]);
  const [msg, setMsg] = React.useState('');
  const [alvo, setAlvo] = React.useState('');
  const [codigo, setCodigo] = React.useState(null);
  const carregar = React.useCallback(async () => {
    const r = await chamar('/clubes/' + id);
    if (!r.ok) return setD(false);
    setD(r.dados);
    if (r.dados.pendencias > 0) {
      const p = await chamar(`/clubes/${id}/pedidos`);
      if (p.ok) setPedidos(p.dados.pedidos);
    } else setPedidos([]);
  }, [id]);
  React.useEffect(() => {
    carregar();
  }, [carregar]);
  if (d === null) return null;
  if (d === false) return <p>Clube não encontrado. <button onClick={voltar}>Voltar</button></p>;
  const c = d.clube;
  const gestor = d.meuPapel === 'admin' || d.meuPapel === 'coadmin';
  const br = (iso) => iso.split('-').reverse().join('/');
  async function acao(caminho, metodo = 'POST', body) {
    setMsg('');
    const r = await chamar(caminho, { method: metodo, body });
    if (!r.ok) setMsg(r.dados.erro || 'Não foi possível concluir.');
    else if (r.dados.mensagem) setMsg(r.dados.mensagem);
    carregar();
    return r;
  }
  const ranking = (
    <ol style={{ listStyle: 'none', padding: 0 }}>
      {d.ranking.map((x) => (
        <li key={x.username} className="cartao" style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '8px 0', padding: '12px 16px', fontWeight: x.eu ? 800 : 500 }}>
          <span className="redondo" style={{ background: ['var(--amarelo)', 'var(--leve)', 'var(--rosa)'][x.posicao - 1] || 'var(--leve)', flex: 'none', cursor: 'default' }}>{x.posicao}º</span>
          <span style={{ flex: 1 }}>{x.nome} <small>@{x.username}</small>{x.concluiuEm && <><br /><small>Concluiu em {br(x.concluiuEm)}</small></>}</span>
          <span>{x.valor}{c.tipo === 'frequencia' ? ' dia(s)' : ' cap.'}</span>
        </li>
      ))}
      {d.ranking.length === 0 && <p>Ninguém no ranking ainda.</p>}
    </ol>
  );
  return (
    <section>
      <button onClick={voltar}>← Clubes</button>
      <div className={`pastel ${COR_CLUBE[c.id % COR_CLUBE.length]}`} style={{ marginTop: 12 }}>
        <span className="pilula">{c.tipo === 'frequencia' ? 'Frequência' : 'Livros'} · {br(c.inicio)} a {br(c.fim)}</span>
        <h2 style={{ marginBottom: 4 }}>{c.nome} {c.privacidade === 'privado' ? '🔒' : '🌐'}</h2>
        {c.descricao && <p style={{ marginBottom: 6 }}>{c.descricao}</p>}
        <small>{c.tipo === 'frequencia' ? '' : `Livro: ${c.livroNome} (${c.capitulos} cap.) · `}{c.status === 'encerrado' ? 'Encerrado' : c.comecou ? 'Em andamento' : 'Ainda não começou'}</small>
      </div>
      {!d.meuPapel && c.status === 'ativo' && (
        d.pedidoPendente ? <p>Pedido enviado. Aguarde a aprovação.</p> : <button className="primario" onClick={() => acao(`/clubes/${id}/solicitar`)}>Solicitar participação</button>
      )}
      {d.meuPapel ? (
        <div className="alternar">
          {[['ranking', 'Ranking'], ['mural', 'Mural'], ['pessoas', 'Participantes']].map(([k, n]) => <button key={k} onClick={() => setAba(k)} disabled={aba === k}>{n}{k === 'pessoas' && d.pendencias > 0 ? ` (${d.pendencias})` : ''}</button>)}
        </div>
      ) : ranking}
      {msg && <p>{msg}</p>}
      {d.meuPapel && aba === 'ranking' && ranking}
      {d.meuPapel && aba === 'mural' && <Mural id={id} />}
      {d.meuPapel && aba === 'pessoas' && (
        <>
          {c.status === 'ativo' && (
            <div className="cartao">
              <button onClick={async () => { const r = await acao(`/clubes/${id}/codigos`); if (r.ok) setCodigo(r.dados); }}>Gerar código de convite</button>{' '}
              <button onClick={() => confirm('Sair do clube?') && acao(`/clubes/${id}/sair`, 'DELETE').then(voltar)}>Sair do clube</button>
              {codigo && <p style={{ marginTop: 10 }}>Código (guarde, só aparece agora): <b>{codigo.codigo}</b><br />Link: {codigo.link}</p>}
            </div>
          )}
          {gestor && c.status === 'ativo' && (
            <div className="cartao">
              <Campo rotulo="Convidar por @usuário ou e-mail exato" value={alvo} onChange={(e) => setAlvo(e.target.value)} />
              <button className="primario" onClick={() => acao(`/clubes/${id}/convidar`, 'POST', { alvo })}>Enviar convite</button>
            </div>
          )}
          {pedidos.length > 0 && (
            <div className="cartao">
              <h4 style={{ marginTop: 0 }}>Pedidos de participação</h4>
              {pedidos.map((p) => (
                <p key={p.id}>
                  {p.nome} (@{p.username}) <button onClick={() => acao(`/clubes/${id}/pedidos/${p.id}/aceitar`)}>Aceitar</button>{' '}
                  <button onClick={() => acao(`/clubes/${id}/pedidos/${p.id}/recusar`)}>Recusar</button>
                </p>
              ))}
            </div>
          )}
          {gestor && c.status === 'ativo' && <Participantes id={id} papel={d.meuPapel} aoMudar={carregar} />}
          {d.meuPapel === 'admin' && c.status === 'ativo' && (
            <p>
              <button onClick={() => acao(`/clubes/${id}/prorrogar`)}>Prorrogar +1 semana</button>{' '}
              <button onClick={() => confirm('Excluir o clube para todos?') && acao(`/clubes/${id}`, 'DELETE').then(voltar)}>Excluir clube</button>
            </p>
          )}
        </>
      )}
    </section>
  );
}

function Mural({ id }) {
  const [posts, setPosts] = React.useState(null);
  const [texto, setTexto] = React.useState('');
  const [msg, setMsg] = React.useState('');
  const [com, setCom] = React.useState({});
  const carregar = React.useCallback(async () => {
    const r = await chamar(`/clubes/${id}/mural`);
    if (r.ok) setPosts(r.dados.posts);
  }, [id]);
  React.useEffect(() => { carregar(); }, [carregar]);
  async function publicar() {
    const r = await chamar(`/clubes/${id}/mural`, { method: 'POST', body: { texto } });
    if (r.ok) { setTexto(''); setMsg(''); carregar(); } else setMsg(r.dados.erro || 'Erro.');
  }
  async function reagir(p, emoji) { await chamar(`/clubes/${id}/mural/${p}/reacao`, { method: 'PUT', body: { emoji } }); carregar(); }
  async function comentar(p) {
    const r = await chamar(`/clubes/${id}/mural/${p}/comentarios`, { method: 'POST', body: { texto: com[p] || '' } });
    if (r.ok) { setCom({ ...com, [p]: '' }); carregar(); } else setMsg(r.dados.erro || 'Erro.');
  }
  const quando = (iso) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
  return (
    <div>
      <div className="cartao">
        <textarea rows={2} maxLength={500} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Escreva um recado para o clube…" />
        <button className="primario" onClick={publicar} disabled={!texto.trim()}>Publicar</button>
        {msg && <span className="erro"> {msg}</span>}
      </div>
      {posts && posts.length === 0 && <p>Ainda não há recados. Que tal começar?</p>}
      {(posts || []).map((p) => (
        <div key={p.id} className="cartao">
          <strong>{p.nome}</strong> <small>@{p.username} · {quando(p.quando)}</small>
          {p.meu && <button className="sutil" style={{ float: 'right' }} onClick={async () => { await chamar(`/clubes/${id}/mural/${p.id}`, { method: 'DELETE' }); carregar(); }}>apagar</button>}
          <p style={{ margin: '8px 0' }}>{p.texto}</p>
          <div>
            {['❤️', '😢', '🎉'].map((e) => (
              <button key={e} onClick={() => reagir(p.id, e)} style={{ marginRight: 6, background: p.minhas.includes(e) ? 'var(--lavanda)' : undefined }}>{e} {p.reacoes[e] || ''}</button>
            ))}
          </div>
          {p.comentarios.map((k) => (
            <p key={k.id} style={{ margin: '8px 0 0', fontSize: '.88rem' }}><strong>{k.nome}</strong>: {k.texto}{k.meu && <> <button className="sutil" onClick={async () => { await chamar(`/clubes/${id}/mural/${p.id}/comentarios/${k.id}`, { method: 'DELETE' }); carregar(); }}>apagar</button></>}</p>
          ))}
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <input value={com[p.id] || ''} maxLength={300} onChange={(e) => setCom({ ...com, [p.id]: e.target.value })} placeholder="💬 Comentar…" style={{ margin: 0 }} />
            <button onClick={() => comentar(p.id)} disabled={!(com[p.id] || '').trim()}>Enviar</button>
          </div>
        </div>
      ))}
    </div>
  );
}

const COR_CLUBE = ['c-azul', 'c-rosa', 'c-verde', 'c-lavanda', 'c-amarelo', 'c-menta'];
function CartaoClube({ c, i, abrir, extra }) {
  const dias = c.inicio && c.fim ? Math.round((new Date(c.fim) - new Date(c.inicio)) / 86400000) + 1 : null;
  return (
    <button className={`pastel ${COR_CLUBE[i % COR_CLUBE.length]}`} style={{ cursor: 'pointer', fontSize: 'inherit' }} onClick={abrir}>
      <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="pilula">{c.tipo === 'frequencia' ? 'Frequência' : 'Livros'}{dias ? ` · ${dias}d` : ''}</span>
        <span aria-label={c.privacidade === 'privado' ? 'Privado' : 'Público'} style={{ opacity: .7 }}>{c.privacidade === 'privado' ? '🔒' : '🌐'}</span>
      </span>
      <h3 style={{ fontSize: '1.4rem' }}>{c.nome}</h3>
      <small>{extra || (c.papel === 'admin' ? 'Você administra' : 'Participando')}</small>
    </button>
  );
}

function Clubes() {
  const [meus, setMeus] = React.useState({ ativos: [], encerrados: [] });
  const [descobrir, setDescobrir] = React.useState([]);
  const [convites, setConvites] = React.useState([]);
  const [aberto, setAberto] = React.useState(null);
  const [criando, setCriando] = React.useState(false);
  const [codigo, setCodigo] = React.useState(new URLSearchParams(location.search).get('clube') || '');
  const [msg, setMsg] = React.useState('');
  const usuario = React.useContext(UsuarioCtx);
  const carregar = React.useCallback(async () => {
    const [a, b, c] = await Promise.all([chamar('/clubes/meus'), chamar('/clubes/descobrir'), chamar('/clubes/convites-recebidos')]);
    if (a.ok) setMeus(a.dados);
    if (b.ok) setDescobrir(b.dados.clubes);
    if (c.ok) setConvites(c.dados.convites);
  }, []);
  React.useEffect(() => {
    carregar();
  }, [carregar]);
  React.useEffect(() => {
    function ao(e) {
      const m = String(e.detail).match(/^\/clubes\/(\d+)$/);
      if (m) setAberto(Number(m[1]));
      else if (String(e.detail).startsWith('/clubes')) setAberto(null);
      else return;
      carregar();
      setTimeout(() => document.getElementById('secao-clubes')?.scrollIntoView({ behavior: 'smooth' }), 50);
    }
    window.addEventListener('abrir-link', ao);
    return () => window.removeEventListener('abrir-link', ao);
  }, [carregar]);
  if (aberto) return <div id="secao-clubes"><DetalheClube id={aberto} voltar={() => { setAberto(null); carregar(); }} /></div>;
  async function entrar() {
    const r = await chamar('/clubes/entrar', { method: 'POST', body: { codigo } });
    if (r.ok) { setCodigo(''); setAberto(r.dados.id); } else setMsg(r.dados.erro || 'Código inválido.');
  }
  async function responder(id, aceitar) {
    await chamar(`/clubes/convites-recebidos/${id}/${aceitar ? 'aceitar' : 'recusar'}`, { method: 'POST' });
    carregar();
  }
  return (
    <section id="secao-clubes">
      {convites.map((i) => (
        <p key={i.id}>Convite para "{i.nome}" <button onClick={() => responder(i.id, true)}>Aceitar</button> <button onClick={() => responder(i.id, false)}>Recusar</button></p>
      ))}
      {meus.ativos.length === 0 && <p>Você ainda não participa de nenhum clube.</p>}
      {meus.ativos.map((c, i) => <CartaoClube key={c.id} c={c} i={i} abrir={() => setAberto(c.id)} />)}
      {meus.encerrados.length > 0 && (
        <>
          <h4>Histórico</h4>
          <ul>{meus.encerrados.map((c) => <li key={c.id}><button onClick={() => setAberto(c.id)}>{c.nome}</button></li>)}</ul>
        </>
      )}
      <h4>Entrar com código</h4>
      <Campo rotulo="Código do convite" value={codigo} onChange={(e) => setCodigo(e.target.value)} />
      <button onClick={entrar}>Entrar</button> {msg && <span style={estilo.erro}>{msg}</span>}
      <h4>Clubes públicos</h4>
      {descobrir.length === 0 && <p>Nenhum clube público no momento.</p>}
      {descobrir.map((c, i) => <CartaoClube key={c.id} c={{ ...c, privacidade: 'publico' }} i={i + 1} abrir={() => setAberto(c.id)} extra={`${c.membros} participante${c.membros === 1 ? '' : 's'}`} />)}
      {criando ? <CriarClube usuario={usuario} aoCriar={(id) => { setCriando(false); setAberto(id); }} /> : <button className="primario" style={{ width: '100%' }} onClick={() => setCriando(true)}>+ Criar clube</button>}
    </section>
  );
}

function urlBase64ParaUint8(base64) {
  const pad = '='.repeat((4 - (base64.length % 4)) % 4);
  const bruto = atob((base64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...bruto].map((c) => c.charCodeAt(0)));
}

function Avisos({ usuario }) {
  const [p, setP] = React.useState(null);
  const [msg, setMsg] = React.useState('');
  const [push, setPush] = React.useState({ disponivel: false, ativo: false });
  const [chaves, setChaves] = React.useState(null);

  React.useEffect(() => {
    chamar('/eu/preferencias').then((r) => r.ok && setP(r.dados));
    (async () => {
      const k = await chamar('/push/chave');
      const suportado = 'serviceWorker' in navigator && 'PushManager' in window;
      let ativo = false;
      if (suportado) {
        const reg = await navigator.serviceWorker.getRegistration();
        ativo = Boolean(reg && (await reg.pushManager.getSubscription()));
      }
      setPush({ disponivel: suportado && k.ok && k.dados.disponivel, ativo, chave: k.ok ? k.dados.chave : null });
    })();
  }, []);

  async function salvar(parcial) {
    const novo = { ...p, ...parcial };
    setP(novo);
    const r = await chamar('/eu/preferencias', { method: 'PUT', body: parcial });
    setMsg(r.ok ? 'Salvo.' : r.dados.erro || 'Não foi possível salvar.');
  }

  async function ativarPush() {
    setMsg('');
    const permissao = await Notification.requestPermission();
    if (permissao !== 'granted') return setMsg('Permissão negada. Você pode liberar nas configurações do navegador.');
    const reg = await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ParaUint8(push.chave) });
    const r = await chamar('/push/inscrever', { method: 'POST', body: sub.toJSON() });
    if (r.ok) setPush({ ...push, ativo: true });
    else setMsg(r.dados.erro || 'Não foi possível ativar.');
  }

  async function desativarPush() {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg && (await reg.pushManager.getSubscription());
    if (sub) {
      await chamar('/push/cancelar', { method: 'POST', body: { endpoint: sub.endpoint } });
      await sub.unsubscribe();
    }
    setPush({ ...push, ativo: false });
  }

  async function gerarChaves() {
    const r = await chamar('/eu/gerar-chaves-push', { method: 'POST' });
    if (r.ok) setChaves(r.dados);
  }

  if (!p) return null;
  return (
    <section>
      <h2>Avisos</h2>
      <p>
        <label><input type="checkbox" checked={p.lembreteAtivo} onChange={(e) => salvar({ lembreteAtivo: e.target.checked })} /> Lembrete diário de registro (não é enviado se você já registrou o dia)</label>
        <br />
        <label>Horário (Brasília){' '}
          <input type="time" value={p.lembreteHora} onChange={(e) => e.target.value && salvar({ lembreteHora: e.target.value })} />
        </label>
      </p>
      <p>
        <label><input type="checkbox" checked={p.aniversarioEmail} onChange={(e) => salvar({ aniversarioEmail: e.target.checked })} /> Receber e-mail de aniversário</label>
      </p>
      {usuario.papel === 'admin' && (
        <p>
          <label>Avisos de novas contas e pedidos de convite{' '}
            <select value={p.adminAvisos} onChange={(e) => salvar({ adminAvisos: e.target.value })}>
              <option value="cada">Um aviso para cada</option>
              <option value="diario">Resumo diário (de manhã)</option>
              <option value="nenhum">Não avisar</option>
            </select>
          </label>
        </p>
      )}
      <p>
        {push.disponivel ? (
          push.ativo ? <button onClick={desativarPush}>Desativar notificações neste aparelho</button> : <button onClick={ativarPush}>Ativar notificações neste aparelho</button>
        ) : (
          <small>Notificações no aparelho indisponíveis aqui (no iPhone, só com o app instalado na tela de início).</small>
        )}
      </p>
      {msg && <p>{msg}</p>}
      {usuario.papel === 'admin' && !push.chave && (
        <div>
          <button onClick={gerarChaves}>Gerar chaves de push (admin)</button>
          {chaves && (
            <p style={{ wordBreak: 'break-all' }}>
              Copie para as variáveis da API e feche esta tela. Não envie a chave privada a ninguém.
              <br />VAPID_PUBLIC_KEY = <b>{chaves.publicKey}</b>
              <br />VAPID_PRIVATE_KEY = <b>{chaves.privateKey}</b>
              <br />VAPID_SUBJECT = <b>mailto:contato@euescrevi.com</b>
            </p>
          )}
        </div>
      )}
    </section>
  );
}

function PainelMissoes() {
  const [aberto, setAberto] = React.useState(false);
  const [lista, setLista] = React.useState([]);
  const [cat, setCat] = React.useState('palavra');
  const [texto, setTexto] = React.useState('');
  const [msg, setMsg] = React.useState('');
  const carregar = React.useCallback(async () => { const r = await chamar('/admin/missoes'); if (r.ok) setLista(r.dados.missoes); }, []);
  React.useEffect(() => { if (aberto) carregar(); }, [aberto, carregar]);
  if (!aberto) return <p><button onClick={() => setAberto(true)}>Abrir biblioteca de missões (admin)</button></p>;
  async function criar() {
    const r = await chamar('/admin/missoes', { method: 'POST', body: { categoria: cat, texto } });
    if (r.ok) { setTexto(''); setMsg(''); carregar(); } else setMsg(r.dados.erro || 'Erro.');
  }
  async function alternar(m) {
    await chamar(`/admin/missoes/${m.id}`, { method: 'PUT', body: { categoria: m.categoria, texto: m.texto, ativa: !m.ativa } });
    carregar();
  }
  async function editar(m) {
    const novo = window.prompt('Editar proposta:', m.texto);
    if (novo === null || novo.trim() === m.texto) return;
    const r = await chamar(`/admin/missoes/${m.id}`, { method: 'PUT', body: { categoria: m.categoria, texto: novo, ativa: m.ativa } });
    if (r.ok) { setMsg(''); carregar(); } else setMsg(r.dados.erro || 'Erro.');
  }
  return (
    <section>
      <h2>Biblioteca de missões (admin)</h2>
      <select value={cat} onChange={(e) => setCat(e.target.value)}>
        {['palavra', 'gentileza', 'gratidao', 'contemplacao', 'servico', 'bem-estar'].map((c) => <option key={c}>{c}</option>)}
      </select>
      <input style={estilo.campo} value={texto} maxLength={300} onChange={(e) => setTexto(e.target.value)} placeholder="Nova proposta" />
      <button onClick={criar}>Adicionar</button> {msg && <span style={estilo.erro}>{msg}</span>}
      <ul>{lista.map((m) => <li key={m.id} style={{ opacity: m.ativa ? 1 : 0.4 }}>[{m.categoria}] {m.texto} <button onClick={() => editar(m)}>Editar</button> <button onClick={() => alternar(m)}>{m.ativa ? 'Esconder' : 'Reativar'}</button></li>)}</ul>
    </section>
  );
}

const ROTULO_CAT = { livros: 'Livros', musicas: 'Músicas', filmes: 'Vale a pena ver' };
const QUERO = { livros: 'Quero ler', musicas: 'Quero ouvir', filmes: 'Quero assistir' };
const FEITO = { livros: 'Já li', musicas: 'Já ouvi', filmes: 'Já assisti' };
// Livros: título — autor. Filmes e séries: título (ano). Músicas: título — cantor ou banda.
const sufixoObra = (o, cat) => (cat === 'filmes' ? (o.ano ? ` (${o.ano})` : '') : o.autor ? ` — ${o.autor}` : '');
// Abre e rola até uma seção quando uma notificação com link é clicada.
function useAbrirPorLink(rota, abrir, ref) {
  React.useEffect(() => {
    const ao = (e) => {
      if (e.detail !== rota) return;
      abrir();
      setTimeout(() => ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150);
    };
    window.addEventListener('abrir-link', ao);
    return () => window.removeEventListener('abrir-link', ao);
  }, [rota, abrir, ref]);
}
const avisarEstante = () => window.dispatchEvent(new Event('estante-mudou'));

function PreviaPublica() {
  const [cat, setCat] = React.useState(null);
  const [obras, setObras] = React.useState([]);
  async function abrir(c) {
    if (cat === c) return setCat(null);
    setCat(c);
    const r = await chamar(`/publico/descobrir/previa/${c}`);
    setObras(r.ok ? r.dados.obras : []);
  }
  return (
    <section>
      <h2>Descobrir</h2>
      {Object.entries(ROTULO_CAT).map(([c, nome]) => (
        <div key={c}>
          <button onClick={() => abrir(c)}>{nome}</button>
          {cat === c && (
            <div>
              {obras.length === 0 && <p>Ainda sem recomendações.</p>}
              {obras.map((o, i) => <p key={i}><strong>{o.titulo}</strong>{sufixoObra(o, cat)} · {o.ups} UPs · {o.comentarios} comentários</p>)}
              <p><em>Para ver mais, entre ou peça um convite.</em></p>
            </div>
          )}
        </div>
      ))}
    </section>
  );
}

function BuscaObra({ categoria, rotuloAcao, aoEscolher, aoPedir }) {
  const [q, setQ] = React.useState('');
  const [res, setRes] = React.useState(null);
  const [msg, setMsg] = React.useState('');
  async function buscar(e) {
    e?.preventDefault();
    setMsg('');
    const r = await chamar(`/descobrir/buscar?categoria=${categoria}&q=${encodeURIComponent(q)}`);
    if (r.ok) setRes(r.dados.obras); else { setRes(null); setMsg(r.dados.erro || 'Erro.'); }
  }
  return (
    <div>
      <form onSubmit={buscar}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar obra…" /> <button>Buscar</button>
      </form>
      {msg && <p style={estilo.erro}>{msg}</p>}
      {res && res.length === 0 && <p>Nada encontrado.</p>}
      {res && res.map((o) => (
        <p key={o.fonteId}>{o.titulo}{sufixoObra(o, categoria)} {rotuloAcao.map(([rot, fn]) => <button key={rot} onClick={() => fn(o)}>{rot}</button>)}</p>
      ))}
      {res && aoPedir && <p><button onClick={aoPedir}>Não encontrou o que procurava?</button></p>}
    </div>
  );
}

function Descobrir() {
  const [aberto, setAberto] = React.useState(true);
  const topoRef = React.useRef(null);
  useAbrirPorLink('/descobrir', () => setAberto(true), topoRef);
  const [cat, setCat] = React.useState('livros');
  const [ordem, setOrdem] = React.useState('melhores');
  const [obras, setObras] = React.useState([]);
  const [det, setDet] = React.useState(null);
  const [texto, setTexto] = React.useState('');
  const [msg, setMsg] = React.useState('');
  const carregar = React.useCallback(async () => {
    const r = await chamar(`/descobrir/categoria/${cat}`);
    if (r.ok) setObras(r.dados.obras);
  }, [cat]);
  React.useEffect(() => { if (aberto) { carregar(); setDet(null); } }, [aberto, carregar]);
  if (!aberto) return <p ref={topoRef}><button onClick={() => setAberto(true)}>Descobrir</button></p>;

  async function abrirObra(id) {
    const r = await chamar(`/descobrir/obras/${id}`);
    if (r.ok) { setDet(r.dados); setTexto(''); }
  }
  async function recomendar(o) {
    const r = await chamar('/descobrir/recomendar', { method: 'POST', body: { ref: o.ref } });
    if (!r.ok) return setMsg(r.dados.erro || 'Erro.');
    setMsg(r.dados.existente ? 'Esta obra já estava recomendada. Você pode dar UP, comentar ou dizer "Eu também recomendo".' : 'Recomendação publicada!');
    await carregar();
    abrirObra(r.dados.id);
  }
  async function pedir() {
    const t = window.prompt('Qual obra você procurava? (título e autor)');
    if (!t) return;
    const r = await chamar('/descobrir/pedidos', { method: 'POST', body: { categoria: cat, texto: t } });
    setMsg(r.ok ? 'Pedido enviado à administração.' : r.dados.erro || 'Erro.');
  }
  async function up(id) { await chamar(`/descobrir/obras/${id}/up`, { method: 'POST' }); await carregar(); if (det) abrirObra(id); }
  async function tambem(id) {
    const t = window.prompt('Eu também recomendo porque… (opcional)') ?? null;
    if (t === null) return;
    await chamar(`/descobrir/obras/${id}/recomendo`, { method: 'PUT', body: { texto: t } });
    abrirObra(id);
  }
  async function comentar(id) {
    const r = await chamar(`/descobrir/obras/${id}/comentarios`, { method: 'POST', body: { texto } });
    if (r.ok) { setTexto(''); abrirObra(id); carregar(); } else setMsg(r.dados.erro || 'Erro.');
  }
  async function estante(id, colecao) {
    const r = await chamar(`/estante/de-obra/${id}`, { method: 'POST', body: { colecao } });
    setMsg(r.ok ? `Guardado em "${colecao === 'quero' ? QUERO[cat] : FEITO[cat]}" na sua estante.` : r.dados.erro || 'Erro.');
    if (r.ok) { avisarEstante(); carregar(); if (det) abrirObra(id); }
  }
  async function favoritar(id) {
    const r = await chamar(`/estante/favorito/de-obra/${id}`, { method: 'POST' });
    if (r.ok) { setMsg(r.dados.favorito ? 'Adicionado aos seus favoritos.' : 'Removido dos favoritos.'); avisarEstante(); carregar(); if (det) abrirObra(id); }
  }

  return (
    <section ref={topoRef}>
      <div className="pastas">
        {[['livros', 'c-lavanda', 'Confira as recomendações de livros'], ['musicas', 'c-menta', 'Não paro de escutar…'], ['filmes', 'c-amarelo', 'Filmes e séries que ficam com a gente']].map(([c, cor, sub]) => (
          <button key={c} className={`${cor} ${c === cat ? 'sel' : ''}`} onClick={() => setCat(c)}>{ROTULO_CAT[c]}<small>{sub}</small></button>
        ))}
      </div>
      <h3>Recomendar</h3>
      <BuscaObra categoria={cat} rotuloAcao={[['Recomendar', recomendar]]} aoPedir={pedir} />
      {msg && <p>{msg}</p>}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3>{ordem === 'melhores' ? 'Mais recomendados' : 'Recentes'}</h3>
        <button onClick={() => setOrdem(ordem === 'melhores' ? 'recentes' : 'melhores')}>{ordem === 'melhores' ? 'Ver recentes' : 'Ver melhores'}</button>
      </div>
      {obras.length === 0 && <p>Ainda sem recomendações.</p>}
      {[...obras].sort((x, y) => (ordem === 'recentes' ? y.id - x.id : 0)).map((o) => (
        <div key={o.id} className="cartao" style={{ margin: '10px 0' }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <div style={{ flex: 1, cursor: 'pointer' }} onClick={() => abrirObra(o.id)}>
              <strong style={{ fontSize: '1rem' }}>{o.titulo}</strong>
              <br /><small>{sufixoObra(o, cat).replace(/^ — /, '')}</small>
            </div>
            <button className="redondo" onClick={() => favoritar(o.id)} aria-label={o.euFavorito ? 'Remover dos favoritos' : 'Favoritar'} style={{ background: o.euFavorito ? '#ffe49a' : undefined, color: o.euFavorito ? '#8a6500' : undefined }}>{o.euFavorito ? '★' : '☆'}</button>
            <button className="redondo" onClick={() => estante(o.id, 'quero')} disabled={o.minhaColecao === 'quero'} aria-label="Salvar" style={{ background: o.minhaColecao === 'quero' ? '#c6dcf9' : undefined, color: o.minhaColecao === 'quero' ? '#204a87' : undefined, opacity: 1 }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill={o.minhaColecao === 'quero' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="M6 3h12v18l-6-4-6 4z" /></svg>
            </button>
          </div>
          <div style={{ marginTop: 8 }}>
            <button onClick={() => up(o.id)} style={{ background: o.euUp ? 'var(--lavanda)' : undefined }}>🎈 {o.ups} UP</button>{' '}
            <button onClick={() => abrirObra(o.id)}>💬 {o.comentarios}</button>
          </div>
        </div>
      ))}
      {det && (
        <div className="cartao">
          <h3 style={{ marginTop: 0 }}>{det.obra.titulo}{sufixoObra(det.obra, cat)}</h3>
          <p>Recomendada por {det.obra.recomendadaPor ?? 'alguém'} · {det.obra.ups} UPs</p>
          {det.recomendacoes.map((r, i) => <p key={i}>👍 {r.nome}{r.texto ? `: ${r.texto}` : ''}</p>)}
          <p>
            <button onClick={() => tambem(det.obra.id)}>Eu também recomendo</button>{' '}
            <button onClick={() => favoritar(det.obra.id)}>{det.obra.euFavorito ? '♥ Favorito' : '♡ Favoritar'}</button>{' '}
            <button onClick={() => estante(det.obra.id, 'quero')} disabled={det.obra.minhaColecao === 'quero'}>{det.obra.minhaColecao === 'quero' ? `Salvo (${QUERO[cat]})` : `Salvar (${QUERO[cat]})`}</button>{' '}
            <button onClick={() => estante(det.obra.id, 'feito')} disabled={det.obra.minhaColecao === 'feito'}>{FEITO[cat]}</button>
          </p>
          <h4>Comentários</h4>
          {det.comentarios.map((k) => <p key={k.id}><strong>{k.nome}</strong>: {k.texto}{k.meu && <> <button onClick={async () => { await chamar(`/descobrir/comentarios/${k.id}`, { method: 'DELETE' }); abrirObra(det.obra.id); carregar(); }}>Apagar</button></>}</p>)}
          <input value={texto} maxLength={600} onChange={(e) => setTexto(e.target.value)} placeholder="Comentar…" /> <button onClick={() => comentar(det.obra.id)}>Enviar</button>
        </div>
      )}
      <p style={{ fontSize: 12, color: 'var(--suave)' }}>
        Dados de livros: Open Library. Músicas: Deezer e MusicBrainz. Filmes e séries: este produto usa a API do TMDB, mas não é endossado nem certificado pelo TMDB.
      </p>
    </section>
  );
}

function Estante() {
  const [aberto, setAberto] = React.useState(true);
  const [cat, setCat] = React.useState('livros');
  const [dados, setDados] = React.useState(null);
  const [msg, setMsg] = React.useState('');
  const carregar = React.useCallback(async () => { const r = await chamar(`/estante/${cat}`); if (r.ok) setDados(r.dados); }, [cat]);
  React.useEffect(() => { if (aberto) carregar(); }, [aberto, carregar]);
  React.useEffect(() => {
    window.addEventListener('estante-mudou', carregar);
    return () => window.removeEventListener('estante-mudou', carregar);
  }, [carregar]);
  if (!aberto) return <p><button onClick={() => setAberto(true)}>Na sua estante</button></p>;
  async function guardar(o, colecao) {
    const r = await chamar('/estante', { method: 'POST', body: { ref: o.ref, colecao } });
    setMsg(r.ok ? 'Guardado.' : r.dados.erro || 'Erro.');
    carregar();
  }
  return (
    <section>
      <h2>Na sua estante</h2>
      <div className="alternar">{[['livros', 'Livros'], ['filmes', 'Filmes'], ['musicas', 'Músicas']].map(([c, n]) => <button key={c} disabled={c === cat} onClick={() => setCat(c)}>{n}</button>)}</div>
      <BuscaObra categoria={cat} rotuloAcao={[[FEITO[cat], (o) => guardar(o, 'feito')], [QUERO[cat], (o) => guardar(o, 'quero')], ['♡ Favoritar', async (o) => { const r = await chamar('/estante/favorito', { method: 'POST', body: { ref: o.ref } }); setMsg(r.ok ? 'Adicionado aos favoritos.' : r.dados.erro || 'Erro.'); carregar(); }]]} />
      {msg && <p>{msg}</p>}
      {dados && (
        <div>
          <h3>Favoritos ({dados.favoritos.length})</h3>
          {dados.favoritos.map((i) => (
            <p key={i.id}>♥ {i.titulo}{sufixoObra(i, cat)}{' '}
              <button onClick={async () => { await chamar(`/estante/favorito/${i.id}`, { method: 'DELETE' }); carregar(); }}>Remover</button></p>
          ))}
        </div>
      )}
      {dados && dados.colecoes.map((col) => (
        <div key={col.chave}>
          <h3 className="pastel c-lavanda" style={{ borderRadius: 18, padding: '10px 16px', fontSize: '1rem' }}>{col.nome} ({col.itens.length})</h3>
          {col.itens.map((i) => (
            <p key={i.id}>{i.titulo}{sufixoObra(i, cat)}{' '}
              <button onClick={async () => { await chamar(`/estante/item/${i.id}`, { method: 'PUT', body: { colecao: col.chave === 'feito' ? 'quero' : 'feito' } }); carregar(); }}>Mover</button>{' '}
              <button onClick={async () => { await chamar(`/estante/item/${i.id}`, { method: 'DELETE' }); carregar(); }}>Remover</button></p>
          ))}
        </div>
      ))}
    </section>
  );
}

function PainelDescobrir() {
  const [aberto, setAberto] = React.useState(false);
  const [obras, setObras] = React.useState([]);
  const [pedidos, setPedidos] = React.useState([]);
  const [com, setCom] = React.useState(null);
  const [escolhendo, setEscolhendo] = React.useState(null);
  const [msg, setMsg] = React.useState('');
  const carregar = React.useCallback(async () => {
    const [o, p] = await Promise.all([chamar('/admin/descobrir/obras'), chamar('/admin/descobrir/pedidos')]);
    if (o.ok) setObras(o.dados.obras);
    if (p.ok) setPedidos(p.dados.pedidos);
  }, []);
  React.useEffect(() => { if (aberto) carregar(); }, [aberto, carregar]);
  if (!aberto) return <p><button onClick={() => setAberto(true)}>Abrir moderação do Descobrir (admin)</button></p>;
  return (
    <section>
      <h2>Descobrir (admin)</h2>
      <h3>Pedidos de obras ({pedidos.length})</h3>
      {pedidos.map((p) => (
        <div key={p.id}>
          <p>[{p.categoria}] {p.texto} — {p.nome} (@{p.username}){' '}
            <button onClick={() => setEscolhendo(escolhendo === p.id ? null : p.id)}>Buscar e incluir</button>{' '}
            <button onClick={async () => { await chamar(`/admin/descobrir/pedidos/${p.id}/recusar`, { method: 'POST' }); carregar(); }}>Recusar</button></p>
          {escolhendo === p.id && <BuscaObra categoria={p.categoria} rotuloAcao={[['Incluir', async (o) => {
            const r = await chamar(`/admin/descobrir/pedidos/${p.id}/incluir`, { method: 'POST', body: { ref: o.ref } });
            setMsg(r.ok ? 'Incluída.' : r.dados.erro || 'Erro.'); setEscolhendo(null); carregar();
          }]]} />}
        </div>
      ))}
      {msg && <p>{msg}</p>}
      <h3>Obras</h3>
      {obras.map((o) => (
        <p key={o.id} style={{ opacity: o.oculta ? 0.5 : 1 }}>
          [{o.categoria}] {o.titulo}{sufixoObra(o, o.categoria)} · por {o.quem ?? '—'} · {o.comentarios} coment.{' '}
          <button onClick={async () => { await chamar(`/admin/descobrir/obras/${o.id}/oculta`, { method: 'PUT', body: { oculta: !o.oculta } }); carregar(); }}>{o.oculta ? 'Mostrar' : 'Ocultar'}</button>{' '}
          <button onClick={async () => { const r = await chamar(`/admin/descobrir/obras/${o.id}/comentarios`); setCom({ obra: o.id, lista: r.dados.comentarios || [] }); }}>Comentários</button>{' '}
          <button onClick={async () => { if (window.confirm('Remover de vez?')) { await chamar(`/admin/descobrir/obras/${o.id}`, { method: 'DELETE' }); carregar(); } }}>Remover</button>
        </p>
      ))}
      {com && (
        <div>
          <h4>Comentários</h4>
          {com.lista.length === 0 && <p>Nenhum.</p>}
          {com.lista.map((k) => (
            <p key={k.id} style={{ opacity: k.oculto ? 0.5 : 1 }}><strong>{k.nome}</strong>: {k.texto}{' '}
              <button onClick={async () => { await chamar(`/admin/descobrir/comentarios/${k.id}/oculto`, { method: 'PUT', body: { oculto: !k.oculto } }); const r = await chamar(`/admin/descobrir/obras/${com.obra}/comentarios`); setCom({ obra: com.obra, lista: r.dados.comentarios }); }}>{k.oculto ? 'Mostrar' : 'Ocultar'}</button></p>
          ))}
        </div>
      )}
    </section>
  );
}

function PedirConvite() {
  const [aberto, setAberto] = React.useState(false);
  const [f, setF] = React.useState({ email: '', nome: '', sobrenome: '', maiorDeIdade: false, mensagem: '', emailConfirmado: false });
  const [msg, setMsg] = React.useState('');
  const [erro, setErro] = React.useState('');
  if (!aberto) return <p><button onClick={() => setAberto(true)}>Pedir convite</button></p>;
  async function enviar(e) {
    e.preventDefault();
    setErro(''); setMsg('');
    const r = await chamar('/publico/pedido-convite', { method: 'POST', body: { email: f.email, nome: f.nome, sobrenome: f.sobrenome, maiorDeIdade: f.maiorDeIdade, mensagem: f.mensagem || undefined, emailConfirmado: f.emailConfirmado } });
    if (r.ok) setMsg(r.dados.mensagem); else setErro(r.dados.erro || 'Erro.');
  }
  return (
    <form onSubmit={enviar}>
      <h2>Pedir convite</h2>
      <p>O Eu escrevi é por convite. Deixe seu e-mail e a administração avalia.</p>
      <CampoEmail value={f.email} onChange={(e) => setF({ ...f, email: e.target.value, emailConfirmado: false })} confirmado={f.emailConfirmado} aoConfirmar={() => setF({ ...f, emailConfirmado: true })} required />
      <Campo rotulo="Nome" value={f.nome} maxLength={30} onChange={(e) => setF({ ...f, nome: e.target.value })} required />
      <Campo rotulo="Sobrenome" value={f.sobrenome} maxLength={30} onChange={(e) => setF({ ...f, sobrenome: e.target.value })} required />
      <Campo rotulo="Mensagem (opcional)" value={f.mensagem} maxLength={500} onChange={(e) => setF({ ...f, mensagem: e.target.value })} />
      <label style={{ display: 'block', margin: '0 0 14px' }}>
        <input type="checkbox" checked={f.maiorDeIdade} onChange={(e) => setF({ ...f, maiorDeIdade: e.target.checked })} /> Confirmo que tenho 18 anos ou mais
      </label>
      <button style={estilo.botao}>Enviar pedido</button>
      {msg && <p>{msg}</p>}
      {erro && <p style={estilo.erro}>{erro}</p>}
    </form>
  );
}

// Aviso discreto para ativar notificações: aparece depois que a pessoa registra uma leitura, some sozinho e não insiste.
function ConviteNotificacoes() {
  const [visivel, setVisivel] = React.useState(false);
  const [msg, setMsg] = React.useState('');
  React.useEffect(() => {
    async function aoRegistrar() {
      try {
        if (!('serviceWorker' in navigator) || !('PushManager' in window) || typeof Notification === 'undefined') return;
        if (Notification.permission !== 'default') return;
        const ultimo = Number(localStorage.getItem('avisoPushVisto') || 0);
        if (Date.now() - ultimo < 7 * 24 * 3600_000) return;
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg && (await reg.pushManager.getSubscription())) return;
        const k = await chamar('/push/chave');
        if (!k.ok || !k.dados.disponivel) return;
        localStorage.setItem('avisoPushVisto', String(Date.now()));
        setVisivel(true);
        setTimeout(() => setVisivel(false), 14000);
      } catch { /* sem armazenamento ou sem suporte: não mostra */ }
    }
    window.addEventListener('leitura-registrada', aoRegistrar);
    return () => window.removeEventListener('leitura-registrada', aoRegistrar);
  }, []);
  async function ativar() {
    const k = await chamar('/push/chave');
    const permissao = await Notification.requestPermission();
    if (permissao !== 'granted') { setMsg('Tudo bem! Você pode ativar depois, no seu perfil, em Avisos.'); setTimeout(() => setVisivel(false), 4000); return; }
    const reg = await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ParaUint8(k.dados.chave) });
    const r = await chamar('/push/inscrever', { method: 'POST', body: sub.toJSON() });
    setMsg(r.ok ? 'Pronto! Você vai receber seus lembretes.' : 'Não foi possível ativar agora.');
    setTimeout(() => setVisivel(false), 3000);
  }
  if (!visivel) return null;
  return (
    <div role="status" style={{ position: 'fixed', left: 12, right: 12, bottom: 12, maxWidth: 420, margin: '0 auto', background: '#fff', border: '1px solid #ddd', borderRadius: 10, padding: 12, boxShadow: '0 2px 12px rgba(0,0,0,.12)', fontSize: 14 }}>
      {msg ? msg : (
        <>
          Quer receber um lembrete amigo para registrar sua leitura?{' '}
          <button onClick={ativar}>Ativar</button>{' '}
          <button onClick={() => setVisivel(false)}>Agora não</button>
        </>
      )}
    </div>
  );
}

function PainelGeral() {
  const [aberto, setAberto] = React.useState(false);
  const topoRef = React.useRef(null);
  useAbrirPorLink('/admin/geral', () => setAberto(true), topoRef);
  const [pedidos, setPedidos] = React.useState([]);
  const [usuarios, setUsuarios] = React.useState([]);
  const [exclusoes, setExclusoes] = React.useState([]);
  const [clubes, setClubes] = React.useState([]);
  const [msg, setMsg] = React.useState('');
  const carregar = React.useCallback(async () => {
    const [p, u, x, cl] = await Promise.all([chamar('/admin/geral/pedidos-convite'), chamar('/admin/geral/usuarios'), chamar('/admin/geral/exclusoes'), chamar('/admin/geral/clubes')]);
    if (p.ok) setPedidos(p.dados.pedidos);
    if (u.ok) setUsuarios(u.dados.usuarios);
    if (x.ok) setExclusoes(x.dados.pedidos);
    if (cl.ok) setClubes(cl.dados.clubes);
  }, []);
  React.useEffect(() => { if (aberto) carregar(); }, [aberto, carregar]);
  if (!aberto) return <p ref={topoRef}><button onClick={() => setAberto(true)}>Abrir administração geral (admin)</button></p>;
  async function aprovar(p) {
    const r = await chamar(`/admin/geral/pedidos-convite/${p.id}/aprovar`, { method: 'POST' });
    if (!r.ok) return setMsg(r.dados.erro || 'Erro.');
    setMsg(r.dados.emailEnviado ? `Convite enviado para ${p.email}.` : `O e-mail não saiu. Envie este link manualmente para ${p.email}: ${r.dados.link}`);
    carregar();
  }
  async function excluirUsuario(x) {
    if (!window.confirm(`Excluir DEFINITIVAMENTE a conta de ${x.nome} (@${x.username})? Leituras, estante, comentários e tudo da pessoa são apagados. Não dá para desfazer.`)) return;
    if (!window.confirm(`Confirma mesmo? Última chance: ${x.nome}.`)) return;
    const r = await chamar(`/admin/geral/usuarios/${x.id}`, { method: 'DELETE' });
    setMsg(r.ok ? 'Conta excluída.' : r.dados.erro || 'Erro.');
    carregar();
  }
  async function excluirClube(x) {
    if (!window.confirm(`Excluir o clube "${x.nome}" (${x.membros} participante(s))? Não dá para desfazer.`)) return;
    const r = await chamar(`/admin/geral/clubes/${x.id}`, { method: 'DELETE' });
    setMsg(r.ok ? 'Clube excluído.' : r.dados.erro || 'Erro.');
    carregar();
  }
  async function decidirExclusao(x, aprovar) {
    if (aprovar && !window.confirm(`Excluir DEFINITIVAMENTE a conta de ${x.nome} (@${x.username})? Não dá para desfazer.`)) return;
    const r = await chamar(`/admin/geral/exclusoes/${x.id}/${aprovar ? 'aprovar' : 'recusar'}`, { method: 'POST' });
    setMsg(r.ok ? (aprovar ? 'Conta excluída.' : 'Pedido recusado.') : r.dados.erro || 'Erro.');
    carregar();
  }
  async function status(x, novo) {
    let motivo;
    if (novo === 'suspenso') {
      if (!window.confirm(`Suspender ${x.nome}? Ela perde o acesso na hora e recebe um e-mail com 7 dias para contestar em contato@euescrevi.com.`)) return;
      motivo = (window.prompt('Motivo (opcional; vai no e-mail para a pessoa):') || '').trim() || undefined;
    }
    const r = await chamar(`/admin/geral/usuarios/${x.id}/status`, { method: 'PUT', body: { status: novo, motivo } });
    if (!r.ok) setMsg(r.dados.erro || 'Erro.');
    carregar();
  }
  return (
    <section ref={topoRef}>
      <h2>Administração geral</h2>
      {msg && <p style={{ wordBreak: 'break-all' }}>{msg}</p>}
      <h3>Pedidos de exclusão de conta ({exclusoes.length})</h3>
      {exclusoes.map((x) => (
        <p key={x.id}>
          {x.nome} (@{x.username}) · {x.email} · pediu em {new Date(x.em).toLocaleDateString('pt-BR')}{' '}
          <button onClick={() => decidirExclusao(x, true)}>Excluir conta</button>{' '}
          <button onClick={() => decidirExclusao(x, false)}>Recusar</button>
        </p>
      ))}
      <h3>Pedidos de convite ({pedidos.length})</h3>
      {pedidos.map((p) => (
        <p key={p.id}>{p.nome ? `${p.nome} · ` : ''}{p.email}{p.maiorDeIdadeEm ? ` · confirmou 18+ em ${new Date(p.maiorDeIdadeEm).toLocaleString('pt-BR')}` : ''}{p.mensagem ? ` — "${p.mensagem}"` : ''}{' '}
          <button onClick={() => aprovar(p)}>Aprovar e enviar</button>{' '}
          <button onClick={async () => { await chamar(`/admin/geral/pedidos-convite/${p.id}/recusar`, { method: 'POST' }); carregar(); }}>Recusar</button></p>
      ))}
      <h3>Pessoas ({usuarios.length})</h3>
      {usuarios.map((x) => (
        <p key={x.id} style={{ opacity: x.status === 'suspenso' ? 0.5 : 1 }}>
          {x.nomeCompleto || x.nome} (@{x.username}{x.nomeCompleto && x.nome !== x.nomeCompleto ? `, aparece como "${x.nome}"` : ''}) · {x.email}{x.papel === 'admin' ? ' · admin' : ''}{x.status === 'suspenso' ? ' · suspensa' : ''}{' '}
          {x.papel !== 'admin' && (x.status === 'suspenso'
            ? <button onClick={() => status(x, 'ativo')}>Reativar</button>
            : <button onClick={() => status(x, 'suspenso')}>Suspender</button>)}
          {x.papel !== 'admin' && <>{' '}<button onClick={() => excluirUsuario(x)}>Excluir conta</button></>}
        </p>
      ))}
      <h3>Clubes ({clubes.length})</h3>
      {clubes.map((x) => (
        <p key={x.id}>
          {x.nome} · {x.privacidade} · {x.status} · {x.membros} participante(s) · criado por @{x.criador}{' '}
          <button onClick={() => excluirClube(x)}>Excluir clube</button>
        </p>
      ))}
    </section>
  );
}

// Reduz a imagem no navegador (máx. 1600 px, JPEG) antes de enviar: fica leve e dentro do limite de 2 MB.
async function prepararImagem(arquivo) {
  const bmp = await createImageBitmap(arquivo);
  const escala = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * escala);
  canvas.height = Math.round(bmp.height * escala);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', 0.85));
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(bin);
}

async function enviarImagemBlog(arquivo) {
  const dados = await prepararImagem(arquivo);
  return chamar('/admin/blog/imagens', { method: 'POST', body: { nome: arquivo.name.slice(0, 120), dados } });
}

function ImagensBlog() {
  const [lista, setLista] = React.useState([]);
  const [msg, setMsg] = React.useState('');
  const carregar = React.useCallback(async () => { const r = await chamar('/admin/blog/imagens'); if (r.ok) setLista(r.dados.imagens); }, []);
  React.useEffect(() => { carregar(); }, [carregar]);
  async function enviar(e) {
    const arq = e.target.files?.[0];
    if (!arq) return;
    setMsg('Enviando…');
    try {
      const r = await enviarImagemBlog(arq);
      setMsg(r.ok ? 'Imagem enviada. Copie o código abaixo e cole no texto do artigo.' : r.dados.erro || 'Erro.');
    } catch { setMsg('Não consegui ler essa imagem.'); }
    e.target.value = '';
    carregar();
  }
  return (
    <div>
      <h3>Imagens dos artigos</h3>
      <input type="file" accept="image/*" onChange={enviar} /> {msg && <span>{msg}</span>}
      <div>
        {lista.map((i) => (
          <span key={i.id} style={{ display: 'inline-block', margin: 6, verticalAlign: 'top', fontSize: 12 }}>
            <img src={i.url} alt="" style={{ height: 70, display: 'block' }} />
            <button onClick={() => navigator.clipboard?.writeText(i.markdown)}>Copiar código</button>{' '}
            <button onClick={async () => { if (confirm('Apagar esta imagem? Artigos que a usam ficam sem ela.')) { await chamar(`/admin/blog/imagens/${i.id}`, { method: 'DELETE' }); carregar(); } }}>Apagar</button>
          </span>
        ))}
      </div>
    </div>
  );
}

function ModeracaoComentarios() {
  const [lista, setLista] = React.useState([]);
  const carregar = React.useCallback(async () => { const r = await chamar('/admin/blog/comentarios'); if (r.ok) setLista(r.dados.comentarios); }, []);
  React.useEffect(() => { carregar(); }, [carregar]);
  return (
    <div>
      <h3>Comentários recentes</h3>
      {lista.length === 0 && <p>Nenhum ainda.</p>}
      {lista.map((k) => (
        <p key={k.id} style={{ opacity: k.oculto ? 0.5 : 1 }}>
          <strong>{k.nome}</strong> em "{k.artigo}": {k.texto}{' '}
          <button onClick={async () => { await chamar(`/admin/blog/comentarios/${k.id}/oculto`, { method: 'PUT', body: { oculto: !k.oculto } }); carregar(); }}>{k.oculto ? 'Mostrar' : 'Ocultar'}</button>{' '}
          <button onClick={async () => { if (confirm('Apagar de vez?')) { await chamar(`/admin/blog/comentarios/${k.id}`, { method: 'DELETE' }); carregar(); } }}>Apagar</button>
        </p>
      ))}
    </div>
  );
}

function PainelBlog() {
  const [aberto, setAberto] = React.useState(false);
  const topoRef = React.useRef(null);
  const taRef = React.useRef(null);
  useAbrirPorLink('/admin/blog', () => setAberto(true), topoRef);
  const [artigos, setArtigos] = React.useState([]);
  const [cats, setCats] = React.useState([]);
  const [status, setStatus] = React.useState(null);
  const [ed, setEd] = React.useState(null); // artigo em edição
  const [previa, setPrevia] = React.useState('');
  const [msg, setMsg] = React.useState('');
  const [novaCat, setNovaCat] = React.useState('');

  const carregar = React.useCallback(async () => {
    const [a, c, s] = await Promise.all([chamar('/admin/blog/artigos'), chamar('/admin/blog/categorias'), chamar('/admin/blog/status')]);
    if (a.ok) setArtigos(a.dados.artigos);
    if (c.ok) setCats(c.dados.categorias);
    if (s.ok) setStatus(s.dados);
  }, []);
  React.useEffect(() => {
    if (aberto) carregar();
  }, [aberto, carregar]);

  function marcar(antes, depois, exemplo) {
    const ta = taRef.current;
    if (!ta) return;
    const a = ta.selectionStart, b = ta.selectionEnd;
    const sel = ed.corpo.slice(a, b) || exemplo;
    const novo = ed.corpo.slice(0, a) + antes + sel + depois + ed.corpo.slice(b);
    setEd({ ...ed, corpo: novo });
    setTimeout(() => { ta.focus(); ta.setSelectionRange(a + antes.length, a + antes.length + sel.length); }, 0);
  }
  // Blocos (subtítulo, citação…) ficam em parágrafo próprio, onde o cursor estiver.
  function linha(prefixo, exemplo) {
    const ta = taRef.current;
    if (!ta) return;
    const a = ta.selectionStart, b = ta.selectionEnd;
    const sel = ed.corpo.slice(a, b) || exemplo;
    const texto = prefixo === '---' ? '---' : sel.split('\n').map((l) => prefixo + l).join('\n');
    const antes = ed.corpo.slice(0, a), depois = ed.corpo.slice(b);
    const pre = antes === '' || antes.endsWith('\n\n') ? '' : antes.endsWith('\n') ? '\n' : '\n\n';
    const pos = depois === '' || depois.startsWith('\n\n') ? '' : depois.startsWith('\n') ? '\n' : '\n\n';
    setEd({ ...ed, corpo: antes + pre + texto + pos + depois });
    setTimeout(() => ta.focus(), 0);
  }
  if (!aberto) return <p ref={topoRef}><button onClick={() => setAberto(true)}>Abrir painel do blog (admin)</button></p>;

  async function abrirArtigo(id) {
    if (!id) return setEd({ titulo: '', resumo: '', corpo: '', categoriaId: null });
    const r = await chamar('/admin/blog/artigos/' + id);
    if (r.ok) setEd(r.dados.artigo);
    setPrevia('');
  }
  async function salvar() {
    setMsg('');
    const body = { titulo: ed.titulo, resumo: ed.resumo || '', corpo: ed.corpo, categoriaId: ed.categoriaId ? Number(ed.categoriaId) : null };
    const r = ed.id ? await chamar('/admin/blog/artigos/' + ed.id, { method: 'PUT', body }) : await chamar('/admin/blog/artigos', { method: 'POST', body });
    if (!r.ok) return setMsg(r.dados.erro || 'Não foi possível salvar.');
    setMsg('Salvo.');
    if (!ed.id) setEd({ ...ed, id: r.dados.id, status: 'rascunho' });
    carregar();
  }
  async function acao(caminho, metodo = 'POST') {
    const r = await chamar(caminho, { method: metodo });
    setMsg(r.ok ? 'Pronto.' : r.dados.erro || 'Não foi possível concluir.');
    carregar();
    return r;
  }
  async function verPrevia() {
    const r = await chamar('/admin/blog/previa', { method: 'POST', body: { corpo: ed.corpo } });
    if (r.ok) setPrevia(r.dados.html);
  }
  async function criarCategoria() {
    if (!novaCat.trim()) return;
    await chamar('/admin/blog/categorias', { method: 'POST', body: { nome: novaCat } });
    setNovaCat('');
    carregar();
  }

  return (
    <section ref={topoRef}>
      <h2>Painel do blog</h2>
      {status && (
        <p>
          Site: <b>{status.rotulo}</b>
          {!status.configurado && ' (publicação ainda não configurada)'}
          {status.erro && <> · {status.erro} <button onClick={() => acao('/admin/blog/tentar-de-novo')}>Tentar de novo</button></>}{' '}
          <button onClick={() => acao('/admin/blog/enviar-agora')}>Atualizar o site agora</button>
        </p>
      )}
      {ed ? (
        <div>
          <Campo rotulo="Título" value={ed.titulo} onChange={(e) => setEd({ ...ed, titulo: e.target.value })} />
          <Campo rotulo="Resumo (opcional, aparece nas listas e no Google)" value={ed.resumo} onChange={(e) => setEd({ ...ed, resumo: e.target.value })} />
          <label>Categoria
            <select style={estilo.campo} value={ed.categoriaId ?? ''} onChange={(e) => setEd({ ...ed, categoriaId: e.target.value || null })}>
              <option value="">Sem categoria</option>
              {cats.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </label>
          <div style={{ margin: '8px 0 4px' }}>
            Texto:{' '}
            <button type="button" title="Negrito" onClick={() => marcar('**', '**', 'negrito')}><b>N</b></button>{' '}
            <button type="button" title="Itálico" onClick={() => marcar('*', '*', 'itálico')}><i>I</i></button>{' '}
            <button type="button" title="Sublinhado" onClick={() => marcar('++', '++', 'sublinhado')}><u>S</u></button>{' '}
            <button type="button" title="Marca-texto" onClick={() => marcar('==', '==', 'destaque')}><mark>M</mark></button>{' '}
            <button type="button" title="Link" onClick={() => { const u = window.prompt('Endereço do link (https://…)'); if (u) marcar('[', `](${u})`, 'texto do link'); }}>Link</button>{' | '}
            <button type="button" onClick={() => linha('## ', 'Subtítulo')}>Subtítulo</button>{' '}
            <button type="button" onClick={() => linha('> ', 'Citação')}>Citação</button>{' '}
            <button type="button" onClick={() => linha('>> ', 'Frase em destaque')}>Frase em destaque</button>{' '}
            <button type="button" onClick={() => linha('- ', 'Item')}>Lista</button>{' '}
            <button type="button" onClick={() => linha('---', '')}>Linha</button>
          </div>
          <textarea ref={taRef} style={{ ...estilo.campo, height: 280, fontFamily: 'Georgia, serif', marginTop: 0 }} value={ed.corpo} onChange={(e) => setEd({ ...ed, corpo: e.target.value })} />
          <small>Frase em destaque: pode ficar no começo, no meio ou no fim; é só colocar onde quiser. Veja o resultado em "Prévia".</small>
          <p>Inserir imagem no texto: <input type="file" accept="image/*" onChange={async (e) => {
            const arq = e.target.files?.[0];
            if (!arq) return;
            try {
              const r = await enviarImagemBlog(arq);
              if (r.ok) setEd((x) => ({ ...x, corpo: `${x.corpo}\n\n${r.dados.markdown}\n` }));
              else setMsg(r.dados.erro || 'Erro.');
            } catch { setMsg('Não consegui ler essa imagem.'); }
            e.target.value = '';
          }} /> <small>(troque "descreva a imagem" por uma frase curta; ajuda quem usa leitor de tela)</small></p>
          <button style={estilo.botao} onClick={salvar}>Salvar</button>{' '}
          <button onClick={verPrevia}>Prévia</button>{' '}
          {ed.id && ed.status !== 'publicado' && <button onClick={async () => { await salvar(); await acao(`/admin/blog/artigos/${ed.id}/publicar`); setEd({ ...ed, status: 'publicado' }); }}>Publicar</button>}
          {ed.id && ed.status === 'publicado' && <button onClick={async () => { await acao(`/admin/blog/artigos/${ed.id}/despublicar`); setEd({ ...ed, status: 'rascunho' }); }}>Despublicar</button>}{' '}
          {ed.id && <button onClick={async () => { if (confirm('Apagar este artigo?')) { await acao(`/admin/blog/artigos/${ed.id}`, 'DELETE'); setEd(null); } }}>Apagar</button>}{' '}
          <button onClick={() => { setEd(null); setPrevia(''); }}>Fechar</button>
          {msg && <p>{msg}</p>}
          {previa && (
            <>
              <style>{`.previa-blog aside.destaque{font-size:1.5em;line-height:1.35;text-align:center;font-style:italic;margin:1.6em 0;padding:.6em 0;border-top:1px solid #bbb;border-bottom:1px solid #bbb}.previa-blog mark{background:#fff3a8}.previa-blog img{max-width:100%}`}</style>
              <div className="previa-blog" style={{ borderTop: '1px solid #ddd', fontFamily: 'Georgia, serif' }} dangerouslySetInnerHTML={{ __html: previa }} />
            </>
          )}
        </div>
      ) : (
        <>
          <button onClick={() => abrirArtigo(null)}>Novo artigo</button>
          <ul>
            {artigos.map((a) => (
              <li key={a.id}><button onClick={() => abrirArtigo(a.id)}>{a.titulo}</button> · {a.status === 'publicado' ? 'publicado' : 'rascunho'}{a.categoria ? ` · ${a.categoria}` : ''}</li>
            ))}
          </ul>
          <ImagensBlog />
          <ModeracaoComentarios />
          <Campo rotulo="Nova categoria" value={novaCat} onChange={(e) => setNovaCat(e.target.value)} />
          <button onClick={criarCategoria}>Criar categoria</button>
          <p>{cats.map((c) => `${c.nome} (${c.artigos})`).join(' · ')}</p>
        </>
      )}
      {msg && !ed && <p>{msg}</p>}
    </section>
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

const NavCtx = React.createContext({ ir: () => {}, avisar: () => {}, tema: 'claro', setTema: () => {} });
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const CORES_SUAVES = ['var(--menta)', 'var(--lavanda)', 'var(--turquesa)', 'var(--amarelo)', 'var(--lima)'];
const CORES_DIA = ['#75d6b0', '#b99af7', '#75d9d2', '#ffe49a', '#d9e85b', '#ff9b91', '#f4c9d8'];
const SEMANA = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const isoDe = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hojeIso = () => dataParaIso(hojeBr());
const brDeIso = (iso) => iso.split('-').reverse().join('/');
const CORES_AVATAR = ['#b99af7', '#75d6b0', '#ff9b91', '#75d9d2', '#ffe49a', '#f4c9d8'];
const corDoAvatar = (nome = '') => CORES_AVATAR[[...nome].reduce((s, c) => s + c.charCodeAt(0), 0) % CORES_AVATAR.length];

const Icone = ({ nome, tam = 20, traco = 2.2 }) => {
  const p = { width: tam, height: tam, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: traco, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
  switch (nome) {
    case 'blog': return <svg {...p}><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" /></svg>;
    case 'eu': return <svg {...p}><circle cx="12" cy="8" r="4" /><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" /></svg>;
    case 'clubes': return <svg {...p}><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>;
    case 'descobrir': return <svg {...p}><circle cx="12" cy="12" r="9" /><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" /></svg>;
    case 'timer': return <svg {...p}><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2 2" /><path d="M9 2h6" /></svg>;
    case 'missoes': return <svg {...p}><path d="M12 2l2.4 7.4h7.6l-6.2 4.5 2.4 7.4-6.2-4.5-6.2 4.5 2.4-7.4-6.2-4.5h7.6z" /></svg>;
    case 'sino': return <svg {...p}><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>;
    case 'compartilhar': return <svg {...p}><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" /><polyline points="16 6 12 2 8 6" /><line x1="12" y1="2" x2="12" y2="15" /></svg>;
    case 'mais': return <svg {...p} strokeWidth="2.6"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>;
    case 'coracao': return <svg {...p}><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" /></svg>;
    case 'sol': return <svg {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" /></svg>;
    case 'play': return <svg {...p} strokeWidth="1.8"><polygon points="7 5 19 12 7 19 7 5" /></svg>;
    case 'pausa': return <svg {...p} strokeWidth="1.8"><line x1="9" y1="6" x2="9" y2="18" /><line x1="15" y1="6" x2="15" y2="18" /></svg>;
    case 'olho': return <svg {...p}><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></svg>;
    case 'cadeado': return <svg {...p} strokeWidth="2" stroke="#4b4b5f"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>;
    case 'globo': return <svg {...p} strokeWidth="2" stroke="#4b4b5f"><circle cx="12" cy="12" r="9" /><path d="M3.6 9h16.8M3.6 15h16.8M12 3a13.5 13.5 0 0 1 0 18M12 3a13.5 13.5 0 0 0 0 18" /></svg>;
    case 'lapis': return <svg {...p}><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" /></svg>;
    case 'busca': return <svg {...p} strokeWidth="2"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>;
    case 'balao': return <svg {...p} strokeWidth="2.2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>;
    case 'marcador': return <svg {...p} strokeWidth="2.2"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" /></svg>;
    default: return null;
  }
};

/** Cabeçalho de telas internas: botão voltar, título no centro. */
function Cab({ titulo, voltar, direita, subtitulo }) {
  return (
    <div className="cab">
      <button className="redondo g" onClick={voltar} aria-label="Voltar">‹</button>
      <div className="centro"><h1>{titulo}</h1>{subtitulo}</div>
      {direita || <span className="vazio" />}
    </div>
  );
}

/** Topo das telas principais: logo, sino e avatar. */
function TopBar({ extra }) {
  const { ir, usuario } = React.useContext(NavCtx);
  const [naoLidas, setNaoLidas] = React.useState(0);
  React.useEffect(() => {
    let vivo = true;
    const ler = async () => { const r = await chamar('/notificacoes'); if (vivo && r.ok) setNaoLidas(r.dados.naoLidas); };
    ler();
    const t = setInterval(ler, 60000);
    window.addEventListener('notificacoes-mudou', ler);
    return () => { vivo = false; clearInterval(t); window.removeEventListener('notificacoes-mudou', ler); };
  }, []);
  return (
    <div className="topo">
      <a className="marca" href="/">Eu escrevi<i>.</i></a>
      <div className="topo-direita">
        {extra}
        <button className="redondo" onClick={() => ir('avisos')} aria-label={naoLidas > 0 ? `Notificações (${naoLidas} novas)` : 'Notificações'}>
          <Icone nome="sino" tam={18} />
          {naoLidas > 0 && <span className="ponto" />}
        </button>
        <button className="redondo avatar" style={{ background: corDoAvatar(usuario?.nome) }} onClick={() => ir('perfil')} aria-label="Configurações">{(usuario?.nome || '?').trim()[0]?.toUpperCase()}</button>
      </div>
    </div>
  );
}

function Esqueleto() {
  return (
    <div className="tela">
      <div className="esqueleto" style={{ height: 32, width: '66%' }} />
      <div className="grade2"><div className="esqueleto" style={{ height: 80 }} /><div className="esqueleto" style={{ height: 80 }} /></div>
      <div className="esqueleto" style={{ height: 112 }} />
      <div className="esqueleto" style={{ height: 80 }} />
    </div>
  );
}

function ErroCarregar({ tentar }) {
  return (
    <div className="pastel g sobre" style={{ background: 'var(--coral-suave)', textAlign: 'center', marginTop: 24 }}>
      <div style={{ fontSize: '1.8rem' }}>🌤️</div>
      <h2 style={{ margin: '6px 0' }}>Ops, não conseguimos carregar agora</h2>
      <p style={{ opacity: .8, fontSize: '.75rem' }}>Tudo bem, suas leituras continuam salvas. Tente novamente em instantes.</p>
      <button style={{ background: 'var(--coral)', color: '#303044', borderRadius: 16, padding: '10px 20px', fontWeight: 800 }} onClick={tentar}>Tentar de novo</button>
    </div>
  );
}

/** Calendário do mês: marca os dias lidos; se selecionável, escolhe um dia (não permite o futuro). */
function Calendario({ selecionavel, selecionado, aoEscolher, versao, compacto }) {
  const hoje = hojeIso();
  const [ref, setRef] = React.useState(() => { const [a, m] = hoje.split('-'); return { a: Number(a), m: Number(m) }; });
  const [lidos, setLidos] = React.useState(new Set());
  React.useEffect(() => {
    chamar(`/leituras/dias?mes=${ref.a}-${String(ref.m).padStart(2, '0')}`).then((r) => r.ok && setLidos(new Set(r.dados.dias)));
  }, [ref, versao]);
  const primeiro = new Date(ref.a, ref.m - 1, 1);
  const vazios = (primeiro.getDay() + 6) % 7;
  const total = new Date(ref.a, ref.m, 0).getDate();
  const mover = (n) => { const d = new Date(ref.a, ref.m - 1 + n, 1); setRef({ a: d.getFullYear(), m: d.getMonth() + 1 }); };
  return (
    <div>
      <div className="linha-entre" style={{ marginTop: 8 }}>
        <button onClick={() => mover(-1)}>‹ Anterior</button>
        <strong style={{ fontSize: '.75rem' }}>{MESES[ref.m - 1]} {ref.a}</strong>
        <button onClick={() => mover(1)}>Próximo ›</button>
      </div>
      <div className="mes">
        {SEMANA.map((x) => <div key={x} className="cabd">{x}</div>)}
        {Array.from({ length: vazios }, (_, i) => <div key={`v${i}`} />)}
        {Array.from({ length: total }, (_, i) => {
          const d = i + 1;
          const iso = `${ref.a}-${String(ref.m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
          const lido = lidos.has(iso);
          const sel = selecionado === iso;
          const futuro = iso > hoje;
          return (
            <button key={iso} className={`dia ${lido ? 'lido' : ''}`} disabled={!selecionavel || futuro} onClick={() => aoEscolher?.(iso)}
              style={{ background: sel ? 'var(--lima)' : lido ? CORES_SUAVES[i % 5] : 'none', color: sel || lido ? '#303044' : undefined, outline: sel ? '2px solid #303044' : 'none', opacity: sel || lido ? 1 : futuro ? 0.35 : 0.8 }}>{d}</button>
          );
        })}
      </div>
    </div>
  );
}

function Toast({ msg }) {
  if (!msg) return null;
  return <div className="toast" role="status"><i />{msg}</div>;
}

/** Arte vertical 9:16 para Stories: gerada no próprio aparelho, sem enviar nada para o servidor. */
function gerarStory(linhas) {
  const c = document.createElement('canvas');
  c.width = 1080; c.height = 1920;
  const g = c.getContext('2d');
  const fundo = g.createLinearGradient(0, 0, 400, 1920);
  fundo.addColorStop(0, '#e9dfff'); fundo.addColorStop(0.55, '#d4f3e5'); fundo.addColorStop(1, '#d9e85b');
  g.fillStyle = fundo; g.fillRect(0, 0, 1080, 1920);
  g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.roundRect(80, 120, 300, 80, 40); g.fill();
  g.fillStyle = '#303044'; g.font = '800 34px system-ui, sans-serif'; g.fillText('EU ESCREVI', 120, 172);
  g.font = '700 32px system-ui, sans-serif'; g.globalAlpha = .75; g.fillText('Conquista', 820, 172); g.globalAlpha = 1;
  let y = 560;
  linhas.forEach((t) => {
    g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.roundRect(80, y, 920, 200, 48); g.fill();
    g.fillStyle = '#303044'; g.font = '800 56px system-ui, sans-serif'; g.fillText(t, 130, y + 120, 820);
    y += 240;
  });
  g.fillStyle = '#303044'; g.globalAlpha = .75; g.font = '700 34px system-ui, sans-serif'; g.fillText('No seu ritmo · Sem cobrança', 80, 1780); g.globalAlpha = 1;
  return new Promise((res) => c.toBlob(res, 'image/png'));
}

function StoryModal({ itens, fechar }) {
  const { avisar } = React.useContext(NavCtx);
  async function compartilhar() {
    const blob = await gerarStory(itens.map((i) => i.texto));
    const arquivo = new File([blob], 'eu-escrevi-story.png', { type: 'image/png' });
    try {
      if (navigator.canShare?.({ files: [arquivo] })) await navigator.share({ files: [arquivo] });
      else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = 'eu-escrevi-story.png'; a.click();
        avisar('Arte vertical gerada para compartilhar!');
      }
    } catch { /* a pessoa cancelou */ }
    fechar();
  }
  return (
    <div className="modal-fundo" onClick={fechar}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="linha-entre" style={{ marginBottom: 12 }}>
          <small style={{ fontWeight: 800, letterSpacing: '.05em', textTransform: 'uppercase' }}>Pronto para Stories (9:16)</small>
          <button className="redondo" onClick={fechar} aria-label="Fechar">✕</button>
        </div>
        <div className="sobre" style={{ background: 'linear-gradient(160deg, var(--lavanda) 0%, var(--menta) 55%, var(--lima) 100%)', borderRadius: 28, padding: 24, minHeight: 380, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div className="linha-entre"><span className="pilula" style={{ fontWeight: 800 }}>EU ESCREVI</span><small style={{ fontWeight: 700 }}>Conquista</small></div>
          <div style={{ display: 'grid', gap: 12, margin: '16px 0' }}>
            {itens.map((i) => <div key={i.chave} style={{ background: 'rgba(255,255,255,.8)', borderRadius: 16, padding: 14, fontWeight: 800 }}>{i.texto}</div>)}
          </div>
          <small style={{ fontWeight: 700 }}>No seu ritmo · Sem cobrança</small>
        </div>
        <button className="lima" style={{ marginTop: 14 }} onClick={compartilhar}>Baixar / Compartilhar</button>
      </div>
    </div>
  );
}

function Leitura({ usuario, irLog }) {
  const { ir, avisar } = React.useContext(NavCtx);
  const [resumo, setResumo] = React.useState(null);
  const [dias, setDias] = React.useState([]);
  const [falhou, setFalhou] = React.useState(false);
  const [mes, setMes] = React.useState(false);
  const [escolhendo, setEscolhendo] = React.useState(false);
  const [escolhidos, setEscolhidos] = React.useState(['dias', 'capitulos']);
  const [story, setStory] = React.useState(false);
  const [versao, setVersao] = React.useState(0);

  const carregar = React.useCallback(async () => {
    const hoje = new Date();
    const mesAtual = isoDe(hoje).slice(0, 7);
    const anterior = isoDe(new Date(hoje.getFullYear(), hoje.getMonth() - 1, 15)).slice(0, 7);
    const [a, m1, m2] = await Promise.all([chamar('/leituras/resumo'), chamar(`/leituras/dias?mes=${mesAtual}`), chamar(`/leituras/dias?mes=${anterior}`)]);
    if (!a.ok) { setFalhou(true); return; }
    setFalhou(false);
    setResumo(a.dados);
    setDias([...(m2.ok ? m2.dados.dias : []), ...(m1.ok ? m1.dados.dias : [])]);
    setVersao((v) => v + 1);
  }, []);
  React.useEffect(() => { carregar(); }, [carregar]);
  React.useEffect(() => {
    window.addEventListener('leitura-registrada', carregar);
    return () => window.removeEventListener('leitura-registrada', carregar);
  }, [carregar]);

  async function euLi() {
    const r = await chamar('/leituras', { method: 'POST', body: { data: hojeIso() } });
    if (!r.ok) return avisar(r.dados.erro || 'Não foi possível marcar o dia.');
    avisar('Dia marcado como lido! Constância atualizada.');
    window.dispatchEvent(new Event('leitura-registrada'));
  }

  if (falhou) return <ErroCarregar tentar={carregar} />;
  if (!resumo) return <Esqueleto />;

  const lidoSet = new Set(dias);
  const hoje = new Date();
  const ini = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - ((hoje.getDay() + 6) % 7));
  const semana = Array.from({ length: 7 }, (_, i) => new Date(ini.getFullYear(), ini.getMonth(), ini.getDate() + i));
  const celebrados = semana.filter((d) => lidoSet.has(isoDe(d))).length;
  const marca = (k) => (escolhendo ? (
    <span role="button" onClick={(e) => { e.stopPropagation(); setEscolhidos(escolhidos.includes(k) ? escolhidos.filter((x) => x !== k) : [...escolhidos, k]); }} style={{ position: 'absolute', top: 10, right: 10, width: 24, height: 24, borderRadius: '50%', background: escolhidos.includes(k) ? 'var(--lima)' : '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: '.75rem', cursor: 'pointer' }}>{escolhidos.includes(k) ? '✓' : '+'}</span>
  ) : null);
  const itensStory = [
    ['dias', `Eu li em ${resumo.diasLidos} ${resumo.diasLidos === 1 ? 'dia' : 'dias'} ✨`],
    ['capitulos', `Eu li ${resumo.capitulosLidos} capítulos 📖`],
    ['biblia', `Já passei por ${resumo.percentualBiblia}% da Bíblia`],
  ].filter(([k]) => escolhidos.includes(k) || (escolhidos.length === 0 && k === 'dias')).map(([chave, texto]) => ({ chave, texto }));

  return (
    <>
      <div className="linha-entre" style={{ alignItems: 'flex-start' }}>
        <div><h1>Oi, {usuario.nome.split(' ')[0]}!</h1><small style={{ fontWeight: 500 }}>Eu · Diário</small></div>
        <button className="redondo" onClick={() => setEscolhendo(!escolhendo)} aria-label="Compartilhar"><Icone nome="compartilhar" tam={17} traco={2.1} /></button>
      </div>
      {escolhendo && (
        <div className="sobre linha-entre" style={{ background: 'var(--lavanda)', borderRadius: 16, padding: 14 }}>
          <span style={{ fontSize: '.75rem', fontWeight: 700 }}>Toque nos + para montar seu Story</span>
          <button className="lima" style={{ width: 'auto', padding: '6px 14px', fontSize: '.75rem' }} onClick={() => setStory(true)}>Gerar arte</button>
        </div>
      )}
      {story && <StoryModal itens={itensStory} fechar={() => { setStory(false); setEscolhendo(false); }} />}

      <div className="grade2">
        <button className="acao-leitura" style={{ background: 'var(--menta)' }} onClick={euLi}>
          <div style={{ fontSize: '1rem' }}>Eu li ✓</div><small>1 clique · frequência</small>
        </button>
        <button className="acao-leitura" style={{ background: 'var(--lima)' }} onClick={irLog}>
          <div style={{ fontSize: '1rem' }}>+ Capítulos</div><small>livro + vários cap.</small>
        </button>
      </div>

      <div className="cartao g">
        <div className="linha-entre" onClick={() => setMes(!mes)} style={{ cursor: 'pointer' }}>
          <div><h2 style={{ fontSize: '.9rem' }}>Sua semana</h2><small>{celebrados} {celebrados === 1 ? 'dia celebrado' : 'dias celebrados'} · toque para {mes ? 'recolher' : 'expandir mês'}</small></div>
          <span style={{ fontSize: '.75rem', fontWeight: 700, padding: '4px 10px', borderRadius: 999, background: 'var(--leve)' }}>{mes ? '▲' : '▼ Mês'}</span>
        </div>
        {!mes ? (
          <div className="semana">
            {semana.map((d, i) => {
              const lido = lidoSet.has(isoDe(d));
              return <div key={i}><div className={`bolha ${lido ? 'lido' : ''} ${isoDe(d) === hojeIso() ? 'hoje' : ''}`} style={lido ? { background: CORES_DIA[i] } : undefined}>{lido ? '✓' : ''}</div>{SEMANA[i]}</div>;
            })}
          </div>
        ) : <Calendario versao={versao} />}
      </div>

      <div className="grade2">
        <div className="pastel" style={{ position: 'relative', background: 'var(--menta)' }}>{marca('dias')}<div className="numero">{resumo.diasLidos}</div><div className="sub-numero">dias lidos</div></div>
        <div className="pastel" style={{ position: 'relative', background: 'var(--lavanda)' }}>{marca('capitulos')}<div className="numero">{resumo.capitulosLidos}</div><div className="sub-numero">capítulos</div></div>
      </div>

      <button className="pastel" style={{ background: 'var(--turquesa)', cursor: 'pointer' }} onClick={() => ir('missoes')}>
        <span className="linha-entre">
          <span style={{ fontSize: '.9rem', fontWeight: 800 }}>Missões</span>
          <span className="mini-badges">
            <span style={{ background: '#f4c9d8' }}><Icone nome="coracao" tam={13} /></span>
            <span style={{ background: '#e9dfff' }}><Icone nome="blog" tam={13} /></span>
            <span style={{ background: '#bfe3ec' }}><Icone nome="sol" tam={13} /></span>
          </span>
        </span>
      </button>

      <Rankings />

      <details className="cartao-rank cartao">
        <summary>Minha leitura · Bíblia {resumo.percentualBiblia}%</summary>
        <div className="miolo-rank"><HistoricoLeitura aoMudar={carregar} /></div>
      </details>
    </>
  );
}

/** Histórico recente: apagar leitura e desmarcar dias "Eu li". */
function HistoricoLeitura({ aoMudar }) {
  const [recentes, setRecentes] = React.useState([]);
  const [manuais, setManuais] = React.useState([]);
  const carregar = React.useCallback(async () => {
    const hoje = new Date();
    const mesAtual = isoDe(hoje).slice(0, 7);
    const anterior = isoDe(new Date(hoje.getFullYear(), hoje.getMonth() - 1, 15)).slice(0, 7);
    const [b, m1, m2] = await Promise.all([chamar('/leituras'), chamar(`/leituras/dias?mes=${mesAtual}`), chamar(`/leituras/dias?mes=${anterior}`)]);
    if (b.ok) setRecentes(b.dados.leituras);
    setManuais([...(m2.ok ? m2.dados.manuais : []), ...(m1.ok ? m1.dados.manuais : [])]);
  }, []);
  React.useEffect(() => { carregar(); }, [carregar]);
  async function apagar(id) { await chamar('/leituras/' + id, { method: 'DELETE' }); await carregar(); aoMudar(); }
  async function desmarcar(iso) {
    if (!window.confirm(`Desmarcar o dia ${brDeIso(iso)}? Capítulos registrados nesse dia continuam valendo.`)) return;
    await chamar(`/leituras/dia/${iso}`, { method: 'DELETE' });
    await carregar(); aoMudar();
  }
  if (recentes.length === 0 && manuais.length === 0) return <p style={{ margin: 0 }}>Quando você registrar uma leitura, ela aparecerá aqui.</p>;
  return (
    <div>
      {manuais.length > 0 && (
        <p>Dias marcados com "Eu li": {manuais.map((d) => <span key={d} style={{ marginRight: 8 }}>{brDeIso(d)} <button onClick={() => desmarcar(d)}>desmarcar</button></span>)}</p>
      )}
      {recentes.slice(0, 15).map((l) => (
        <div key={l.id} className="linha-entre" style={{ padding: '6px 0', fontSize: '.8rem' }}>
          <span><strong>{brDeIso(l.data).slice(0, 5)}</strong> · {l.nome} {l.capitulo}</span>
          <button onClick={() => apagar(l.id)}>apagar</button>
        </div>
      ))}
    </div>
  );
}

function TelaLog({ usuario, voltar }) {
  const { avisar } = React.useContext(NavCtx);
  const [livros, setLivros] = React.useState([]);
  const [livro, setLivro] = React.useState('');
  const [sel, setSel] = React.useState([]);
  const [data, setData] = React.useState(hojeIso());
  const [abreCal, setAbreCal] = React.useState(false);
  const [msg, setMsg] = React.useState('');
  React.useEffect(() => {
    chamar('/biblia/livros?lista=' + usuario.lista).then((r) => {
      if (r.ok) { setLivros(r.dados.livros); setLivro(String(r.dados.livros[0]?.id ?? '')); }
    });
  }, [usuario.lista]);
  const atual = livros.find((l) => String(l.id) === livro);
  async function salvar() {
    setMsg('');
    if (sel.length === 0) return setMsg('Toque nos capítulos que você leu.');
    const r = await chamar('/leituras', { method: 'POST', body: { data, livro: Number(livro), capitulos: sel } });
    if (!r.ok) return setMsg(r.dados.erro || 'Não foi possível registrar.');
    avisar(`Leitura salva! +${r.dados.registrados} cap. registrados.`);
    window.dispatchEvent(new Event('leitura-registrada'));
    setSel([]);
    voltar();
  }
  return (
    <div className="tela">
      <Cab titulo="Registrar capítulos" voltar={voltar} />
      <div className="cartao g" style={{ padding: 14 }}>
        <div className="linha-entre" onClick={() => setAbreCal(!abreCal)} style={{ cursor: 'pointer' }}>
          <strong style={{ fontSize: '.9rem' }}>{data === hojeIso() ? 'Hoje, ' : ''}{brDeIso(data)}</strong>
          <span style={{ fontSize: '.75rem', fontWeight: 700, padding: '4px 10px', borderRadius: 999, background: 'var(--leve)' }}>{abreCal ? '▲' : '▼'}</span>
        </div>
        {abreCal && <Calendario selecionavel selecionado={data} aoEscolher={(iso) => { setData(iso); setAbreCal(false); }} />}
      </div>
      <label>Livro{usuario.lista === 'catolica' ? ' (inclui livros católicos)' : ''}
        <select value={livro} onChange={(e) => { setLivro(e.target.value); setSel([]); }}>
          {livros.map((l) => <option key={l.id} value={l.id}>{l.nome} ({l.capitulos})</option>)}
        </select>
      </label>
      <div>
        <div className="linha-entre" style={{ marginBottom: 8 }}>
          <label style={{ margin: 0 }}>Capítulos</label>
          <span className="sobre" style={{ fontSize: '.75rem', fontWeight: 700, padding: '2px 10px', borderRadius: 999, background: 'var(--menta)' }}>{sel.length} cap.</span>
        </div>
        <div className="caps">
          {Array.from({ length: atual?.capitulos ?? 0 }, (_, i) => i + 1).map((n) => (
            <button key={n} className={sel.includes(n) ? 'on' : ''} onClick={() => setSel(sel.includes(n) ? sel.filter((x) => x !== n) : [...sel, n].sort((a, b) => a - b))}>{n}</button>
          ))}
        </div>
      </div>
      {msg && <p className="erro">{msg}</p>}
      <button className="lima" style={{ padding: 16, fontSize: '1rem' }} onClick={salvar}>Salvar leitura ({sel.length || 1} cap.)</button>
    </div>
  );
}

const ROTULO_PERIODO = { semana: 'Semana', mes: 'Mês', ano: 'Ano' };
function RankingCard({ tipo, titulo, opt, mudar }) {
  const [periodo, setPeriodo] = React.useState('semana');
  const [d, setD] = React.useState(null);
  React.useEffect(() => { chamar(`/rankings/${tipo}?periodo=${periodo}`).then((r) => setD(r.ok ? r.dados : null)); }, [tipo, periodo, opt]);
  const participa = opt ? opt[tipo] : true;
  const pos = d?.minhaPosicao?.posicao ?? d?.podio?.find((x) => x.eu)?.posicao;
  const unidade = tipo === 'frequencia' ? 'dia(s)' : 'cap.';
  return (
    <details className="cartao-rank cartao">
      <summary>
        <div style={{ fontSize: '.9rem', fontWeight: 800 }}>{titulo}</div>
        <small>{pos ? `Você está em ${pos}º` : 'Sem posição ainda'} · {participa ? 'Participando' : 'Oculto'}</small>
      </summary>
      <div className="miolo-rank">
        <div className="pill-grupo" style={{ gridTemplateColumns: 'repeat(3, 1fr)', marginBottom: 10 }}>
          {Object.entries(ROTULO_PERIODO).map(([k, n]) => <button key={k} className={periodo === k ? 'sel' : ''} onClick={() => setPeriodo(k)}>{n}</button>)}
        </div>
        {d && (
          <>
            <small>{brDeIso(d.inicio)} a {brDeIso(d.fim)} {d.aberto ? '(em andamento)' : '(encerrado)'} · Meu total: <b>{d.meuValor}</b></small>
            {d.oculto ? <p style={{ marginTop: 8 }}>O ranking anual aparece em 1º de janeiro. Os seus totais ficam sempre visíveis.</p> : (
              <div style={{ marginTop: 8 }}>
                {d.podio.length === 0 && <p>Ninguém no ranking neste período ainda.</p>}
                {d.podio.map((x) => <div key={x.username} className="linha-entre" style={{ fontSize: '.75rem', fontWeight: 700, padding: '4px 0' }}><span>{x.posicao}º {x.nome}{x.eu ? ' (Você)' : ''}</span><span>{x.valor} {unidade}</span></div>)}
                {d.minhaPosicao && d.minhaPosicao.posicao > 3 && <div className="linha-entre" style={{ fontSize: '.75rem', fontWeight: 800 }}><span>{d.minhaPosicao.posicao}º Você</span><span>{d.minhaPosicao.valor} {unidade}</span></div>}
                {!d.aberto && d.destaque?.length > 0 && <small>Destaque: {d.destaque.join(', ')}</small>}
              </div>
            )}
          </>
        )}
        {opt && <button style={{ width: '100%', marginTop: 10, borderRadius: 12, padding: 8 }} onClick={() => mudar(tipo, !participa)}>{participa ? 'Ocultar minha participação' : 'Participar deste ranking'}</button>}
      </div>
    </details>
  );
}

function Rankings() {
  const [opt, setOpt] = React.useState(null);
  React.useEffect(() => { chamar('/rankings/participacao').then((r) => r.ok && setOpt(r.dados)); }, []);
  async function mudar(campo, valor) {
    const novo = { ...opt, [campo]: valor };
    setOpt(novo);
    await chamar('/rankings/participacao', { method: 'PUT', body: novo });
  }
  return (
    <>
      <RankingCard tipo="frequencia" titulo="Ranking global de Frequência" opt={opt} mudar={mudar} />
      <RankingCard tipo="livros" titulo="Ranking global de Livros" opt={opt} mudar={mudar} />
    </>
  );
}

function Timer({ t, setT, voltar }) {
  const total = Math.max(1, t.min) * 60;
  const mm = String(Math.floor(t.resta / 60)).padStart(2, '0');
  const ss = String(t.resta % 60).padStart(2, '0');
  const r = 112;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - Math.min(1, Math.max(0, t.resta / total)));
  const definir = (v) => { const m = Math.min(180, Math.max(1, parseInt(v, 10) || 1)); setT({ min: m, resta: m * 60, rodando: false }); };
  return (
    <div className="tela">
      <Cab titulo="Timer" voltar={voltar} />
      <div style={{ display: 'flex', justifyContent: 'center', padding: '16px 0' }}>
        <div style={{ position: 'relative', width: 256, height: 256, filter: 'drop-shadow(0 12px 24px rgba(143, 168, 232, .35))' }}>
          <svg viewBox="0 0 256 256" style={{ width: '100%', height: '100%', transform: 'rotate(-90deg)' }}>
            <circle cx="128" cy="128" r={r} fill="none" stroke="rgba(143,168,232,.18)" strokeWidth="6" />
            <circle cx="128" cy="128" r={r} fill="none" stroke="#8fa8e8" strokeWidth="6" strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={offset} style={{ transition: 'stroke-dashoffset .8s linear' }} />
          </svg>
          <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <span style={{ fontSize: 46, fontWeight: 300, letterSpacing: '-.02em', fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>{mm}:{ss}</span>
            <button className="redondo g" style={{ background: 'transparent' }} onClick={() => setT({ ...t, resta: t.resta <= 0 ? total : t.resta, rodando: !t.rodando })} aria-label={t.rodando ? 'Pausar' : 'Iniciar'}>
              <Icone nome={t.rodando ? 'pausa' : 'play'} tam={22} traco={1.8} />
            </button>
          </div>
        </div>
      </div>
      <div className="cartao">
        <div className="grade2" style={{ gridTemplateColumns: 'repeat(4, 1fr)', marginBottom: 12 }}>
          {[5, 10, 15, 20].map((m) => <button key={m} style={{ borderRadius: 12, background: t.min === m ? 'var(--lima)' : 'var(--leve)', color: '#303044' }} onClick={() => definir(m)}>{m}m</button>)}
        </div>
        <div className="linha-entre">
          <label style={{ margin: 0, flex: 'none' }}>Personalizado (min):</label>
          <input type="number" min="1" max="180" value={t.min} onChange={(e) => definir(e.target.value)} style={{ margin: 0, textAlign: 'center', fontWeight: 700, padding: '8px 12px' }} />
        </div>
      </div>
    </div>
  );
}

const CATEGORIAS_BADGE = [['palavra', 'Palavra'], ['gentileza', 'Gentileza'], ['gratidao', 'Gratidão'], ['contemplacao', 'Contemplação'], ['servico', 'Serviço'], ['bem-estar', 'Bem-estar']];

function Missoes({ voltar }) {
  const { avisar } = React.useContext(NavCtx);
  const [atual, setAtual] = React.useState(undefined);
  const [proposta, setProposta] = React.useState(null);
  const [concluida, setConcluida] = React.useState(false);
  const [badge, setBadge] = React.useState(null);
  const [con, setCon] = React.useState(null);
  const [virada, setVirada] = React.useState(null);
  const [msg, setMsg] = React.useState('');

  const sortear = React.useCallback(async (excluir) => {
    const r = await chamar('/missoes/sortear', { method: 'POST', body: { excluir: excluir ?? null } });
    if (r.ok) setProposta(r.dados.proposta); else setMsg(r.dados.erro || 'Erro.');
  }, []);
  const carregar = React.useCallback(async () => {
    const [a, c] = await Promise.all([chamar('/missoes/atual'), chamar('/missoes/conquistas')]);
    if (c.ok) setCon(c.dados);
    if (a.ok) { setAtual(a.dados.missao); if (!a.dados.missao) sortear(null); }
  }, [sortear]);
  React.useEffect(() => { carregar(); }, [carregar]);

  async function aceitar() {
    const r = await chamar('/missoes/aceitar', { method: 'POST', body: { id: proposta.id } });
    if (r.ok) { setAtual(r.dados.missao); setProposta(null); setMsg(''); } else setMsg(r.dados.erro || 'Erro.');
  }
  async function concluir() {
    const r = await chamar('/missoes/concluir', { method: 'POST' });
    if (!r.ok) return setMsg(r.dados.erro || 'Erro.');
    setAtual(null); setConcluida(true); setBadge(r.dados.badge);
    avisar('Missão Concluída! ✨');
    const c = await chamar('/missoes/conquistas');
    if (c.ok) setCon(c.dados);
  }
  async function desistir() {
    await chamar('/missoes/desistir', { method: 'POST' });
    setAtual(null); setMsg(''); sortear(null);
  }
  async function outra() { setConcluida(false); setBadge(null); setProposta(null); sortear(null); }

  const porCategoria = CATEGORIAS_BADGE.map(([cat, nome]) => {
    const b = (con?.badges || []).filter((x) => x.categoria === cat);
    const ouro = b.find((x) => x.marco === 2 && x.conquistada);
    const prata = b.find((x) => x.marco === 1 && x.conquistada);
    const ganha = ouro || prata;
    return { cat, nome, marco: ouro ? 2 : 1, conquistada: !!ganha, em: ganha?.em };
  });

  return (
    <div className="tela">
      <Cab titulo="Missões" voltar={voltar} />
      <div style={{ textAlign: 'center', padding: '8px 12px' }}>
        {concluida ? (
          <>
            {badge && <div className="nova-moeda" style={{ display: 'flex', justifyContent: 'center', marginBottom: 8 }}><img src={`/badges/${badge.categoria}-${badge.marco}.webp`} alt="" style={{ width: 140, height: 140, borderRadius: '50%' }} /></div>}
            <p style={{ fontSize: '1.1rem', fontWeight: 800 }}>Missão Concluída! ✨</p>
            {badge && <small>Nova conquista: {badge.rotuloCategoria}, marco {badge.marco}</small>}
            <div style={{ marginTop: 12 }}><button className="sobre" style={{ background: 'var(--lavanda)', padding: '12px 32px', border: '2px solid #fff', fontWeight: 800 }} onClick={outra}>Sortear outra</button></div>
          </>
        ) : atual ? (
          <>
            <span className="pilula" style={{ background: 'var(--leve)' }}>Em andamento</span>
            <h2 style={{ fontSize: '1.4rem', lineHeight: 1.25, margin: '12px 0' }}>{atual.texto}</h2>
            <div style={{ display: 'grid', gap: 8, justifyItems: 'center' }}>
              <button className="sobre" style={{ background: 'var(--menta)', padding: '12px 32px', border: '2px solid #fff', fontWeight: 800 }} onClick={concluir}>Concluir Missão</button>
              <button className="sutil" onClick={desistir}>Desistir</button>
            </div>
          </>
        ) : proposta ? (
          <>
            <h2 style={{ fontSize: '1.4rem', lineHeight: 1.25, margin: '4px 0 12px' }}>{proposta.texto}</h2>
            <div style={{ display: 'grid', gap: 8, justifyItems: 'center' }}>
              <button className="sobre" style={{ background: 'var(--menta)', padding: '12px 32px', border: '2px solid #fff', fontWeight: 800 }} onClick={aceitar}>Aceitar Missão</button>
              <button className="sutil" onClick={() => sortear(proposta.id)}>Pular</button>
            </div>
          </>
        ) : atual === undefined ? <div className="esqueleto" style={{ height: 120 }} /> : <p className="suave">{msg || 'Ainda não há propostas.'}</p>}
        {msg && (atual || proposta) && <p className="erro" style={{ marginTop: 8 }}>{msg}</p>}
      </div>
      <div style={{ borderTop: '1px solid var(--linha)', paddingTop: 16 }}>
        <h3 style={{ marginBottom: 12 }}>Badges de Missões</h3>
        <div className="grade3" style={{ textAlign: 'center' }}>
          {porCategoria.map((b) => (
            <button key={b.cat} className={`badge-cena ${b.conquistada ? '' : 'trancada'}`}
              onClick={() => { if (b.conquistada) { setVirada(b.cat); setTimeout(() => setVirada(null), 2800); } else avisar(`Complete uma missão de ${b.nome} para desbloquear`); }}>
              <div className={`moeda ${virada === b.cat ? 'virada' : ''}`}>
                <div className="face frente"><img src={`/badges/${b.cat}-${b.marco}.webp`} alt="" loading="lazy" /></div>
                <div className="face verso"><span style={{ fontSize: 10, fontWeight: 800, lineHeight: 1.1 }}>{b.nome}</span><span style={{ fontSize: 9, opacity: .7, marginTop: 2 }}>{b.em ? brDeIso(b.em.slice(0, 10)) : '—'}</span></div>
              </div>
              <span style={{ fontSize: 11, fontWeight: 600, color: b.conquistada ? 'var(--tinta)' : 'var(--suave)' }}>{b.nome}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

const FLUTUANTES = [
  ['12%', '8%', '18px', '#8e82c9', 700], ['20%', '62%', '22px', '#7f9e8d', 800], ['34%', '10%', '15px', '#90a2d4', 600], ['66%', '12%', '19px', '#8e82c9', 700],
  ['74%', '54%', '15px', '#7f9e8d', 600], ['84%', '24%', '17px', '#90a2d4', 700], ['60%', '60%', '14px', '#a99ce0', 600],
];
const REFS_PADRAO = ['Filipenses 4:6–7', 'Salmos 23', 'João 15:1–8', 'Romanos 8:28', 'Mateus 6:25–34', 'Isaías 41:10', 'Provérbios 3:5–6'];

function OQueLer({ voltar }) {
  const [ref, setRef] = React.useState('');
  const [flut, setFlut] = React.useState(REFS_PADRAO);
  const [embaralhando, setEmbaralhando] = React.useState(false);
  const [sorteou, setSorteou] = React.useState(false);
  const [msg, setMsg] = React.useState('');
  async function sortear() {
    setEmbaralhando(true); setMsg('');
    const [r] = await Promise.all([chamar('/ferramentas/o-que-ler', { method: 'POST' }), new Promise((ok) => setTimeout(ok, 750))]);
    setEmbaralhando(false);
    if (r.ok) { setRef(r.dados.referencia); if (r.dados.flutuantes?.length) setFlut(r.dados.flutuantes); setSorteou(true); } else setMsg(r.dados.erro || 'Erro.');
  }
  return (
    <div className="tela">
      <Cab titulo="O que ler hoje?" voltar={voltar} />
      <div className="palco-ler">
        {FLUTUANTES.map(([top, left, size, cor, peso], i) => {
          const dx = (i % 2 === 0 ? 1 : -1) * 28;
          const dy = (i % 3 === 0 ? -1 : 1) * 22;
          return <span key={i} className="flut" style={{ top, left, fontSize: size, color: cor, fontWeight: peso, opacity: embaralhando ? 0.78 : 0.32, transform: embaralhando ? `translate(${dx}px, ${dy}px) rotate(${i % 2 === 0 ? 6 : -6}deg)` : 'none' }}>{flut[i % flut.length]}</span>;
        })}
        <div style={{ position: 'relative', zIndex: 1, textAlign: 'center', color: '#303044' }}>
          {sorteou && !embaralhando && (
            <>
              <div style={{ fontSize: '1.9rem', fontWeight: 800, marginBottom: 4 }}>{ref}</div>
              <div style={{ fontSize: '.75rem', fontWeight: 600, color: '#5e5e76', marginBottom: 16 }}>Abra na sua Bíblia</div>
            </>
          )}
          <button disabled={embaralhando} onClick={sortear} style={{ background: '#fff', color: '#303044', border: '1.5px solid #d9e85b', boxShadow: '0 8px 20px -10px rgba(48,48,68,.18)', padding: '12px 32px', fontWeight: 800, fontSize: '.85rem' }}>{embaralhando ? 'Embaralhando...' : sorteou ? 'Sortear novamente?' : 'Sortear'}</button>
          {msg && <p className="erro" style={{ marginTop: 8 }}>{msg}</p>}
        </div>
      </div>
    </div>
  );
}

function TelaAvisos({ usuario, voltar }) {
  const { ir } = React.useContext(NavCtx);
  const [dados, setDados] = React.useState(null);
  const carregar = React.useCallback(async () => { const r = await chamar('/notificacoes'); if (r.ok) setDados(r.dados); }, []);
  React.useEffect(() => { carregar(); }, [carregar]);
  async function lerTudo() {
    await chamar('/notificacoes/lidas', { method: 'POST', body: {} });
    await carregar();
    window.dispatchEvent(new Event('notificacoes-mudou'));
  }
  const quando = (iso) => { try { return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }); } catch { return ''; } };
  return (
    <div className="tela">
      <Cab titulo="Notificações" voltar={voltar} direita={<button className="sutil" onClick={lerTudo}>Ler tudo</button>} />
      <div style={{ display: 'grid', gap: 8 }}>
        {dados && dados.notificacoes.length === 0 && <p className="suave" style={{ textAlign: 'center', padding: 16 }}>Nada por aqui. 🫧</p>}
        {(dados?.notificacoes || []).map((n) => {
          const texto = `${n.titulo}${n.corpo ? `: ${n.corpo}` : ''}`;
          return (
            <div key={n.id} className={n.lida ? 'cartao' : 'pastel c-lavanda'} style={{ borderRadius: 16, padding: 14, fontSize: '.75rem', display: 'flex', justifyContent: 'space-between', gap: 8, cursor: n.link ? 'pointer' : 'default' }}
              onClick={() => n.link && window.dispatchEvent(new CustomEvent('abrir-link', { detail: n.link }))}>
              <span style={{ fontWeight: 700 }}>{texto}</span>
              <span style={{ opacity: .7, flex: 'none' }}>{n.criadaEm ? quando(n.criadaEm) : ''}</span>
            </div>
          );
        })}
        {dados?.notificacoes.length > 0 && <button className="sutil" onClick={async () => { await chamar('/notificacoes', { method: 'DELETE' }); carregar(); window.dispatchEvent(new Event('notificacoes-mudou')); }}>Limpar notificações</button>}
      </div>
      <Avisos usuario={usuario} />
    </div>
  );
}

function TelaPerfil({ usuario, aoMudar, sair, voltar, admAberto, setAdmAberto }) {
  const { tema, setTema } = React.useContext(NavCtx);
  const [opt, setOpt] = React.useState(null);
  React.useEffect(() => { chamar('/rankings/participacao').then((r) => r.ok && setOpt(r.dados)); }, []);
  async function mudar(campo) {
    const novo = { ...opt, [campo]: !opt[campo] };
    setOpt(novo);
    await chamar('/rankings/participacao', { method: 'PUT', body: novo });
  }
  return (
    <div className="tela">
      <Cab titulo="Configurações" voltar={voltar} />
      <div className="cartao g linha-entre" style={{ justifyContent: 'flex-start', gap: 14 }}>
        <div className="redondo avatar" style={{ width: 56, height: 56, fontSize: '1.25rem', background: corDoAvatar(usuario.nome) }}>{usuario.nome.trim()[0]?.toUpperCase()}</div>
        <div><div style={{ fontSize: '1rem', fontWeight: 800 }}>{usuario.nome}</div><small>@{usuario.username}{usuario.papel === 'admin' ? ' · administração' : ''}</small></div>
      </div>
      <div className="cartao g linhas" style={{ padding: 0, overflow: 'hidden' }}>
        <button onClick={() => setTema(tema === 'escuro' ? 'claro' : 'escuro')}><span>Aparência</span><span>{tema === 'escuro' ? '🌙 Escuro' : '☀️ Claro'}</span></button>
        {opt && <button onClick={() => mudar('frequencia')}><span>Ranking global de frequência</span><span>{opt.frequencia ? 'Participando' : 'Fora'}</span></button>}
        {opt && <button onClick={() => mudar('livros')}><span>Ranking global de livros</span><span>{opt.livros ? 'Participando' : 'Fora'}</span></button>}
        <button onClick={sair} style={{ color: 'var(--coral)', fontWeight: 800 }}><span>Sair da conta</span><span>⎋</span></button>
      </div>
      <Perfil usuario={usuario} aoSalvar={aoMudar} />
      <Convites />
      <ExcluirConta usuario={usuario} aoMudar={aoMudar} />
      {usuario.papel === 'admin' && (
        <details open={admAberto} onToggle={(e) => setAdmAberto(e.currentTarget.open)}>
          <summary>Administração</summary>
          <EmailTeste />
          <PainelBlog />
          <PainelGeral />
          <PainelMissoes />
          <PainelDescobrir />
        </details>
      )}
      <p className="rodape">O Eu escrevi está em fase inicial: se encontrar algo estranho, nos avise. <a href="https://euescrevi.com/faq/">Ajuda, regras da comunidade e contato</a></p>
    </div>
  );
}

const ARCO = [
  ['timer', 'Timer', 'e', 'var(--lavanda)'],
  ['missoes', 'Missões', 'c', 'var(--menta)'],
  ['ler', 'O que ler?', 'd', 'var(--amarelo)'],
];
const NAV_ATIVO = { eu: ['eu', 'log', 'avisos', 'perfil', 'timer', 'missoes', 'ler'], clubes: ['clubes'], descobrir: ['descobrir', 'estante'], entrar: ['entrar'] };

function Menus({ tela, ir, logado }) {
  const [arco, setArco] = React.useState(false);
  const ativo = (k) => (NAV_ATIVO[k].includes(tela) ? 'ativo' : '');
  const botao = (id, nome, alvo) => (
    <button className={`nav-btn ${ativo(alvo || id)}`} onClick={() => { setArco(false); ir(id); }} aria-label={nome} aria-current={ativo(alvo || id) ? 'page' : undefined}>
      <span className="nav-icone"><Icone nome={id === 'entrar' ? 'eu' : id} /></span>
    </button>
  );
  const blog = <a className="nav-btn" href="https://euescrevi.com/" aria-label="Blog"><span className="nav-icone"><Icone nome="blog" /></span></a>;
  return (
    <>
      <div className={`arco-fundo ${arco ? 'aberto' : ''}`} onClick={() => setArco(false)} />
      <div className={`arco ${arco ? 'aberto' : ''}`} role="menu">
        {ARCO.map(([id, nome, pos, cor]) => (
          <button key={id} className={`arco-item ${pos}`} role="menuitem" tabIndex={arco ? 0 : -1} onClick={() => { setArco(false); ir(id); }}>
            <span className="arco-circulo" style={{ background: cor }}><Icone nome={id === 'ler' ? 'blog' : id} tam={22} /></span>
            <span className="arco-rotulo">{nome}</span>
          </button>
        ))}
      </div>
      <nav className="menu-baixo" aria-label="Menu">
        {blog}
        {logado ? (
          <>
            {botao('eu', 'Eu')}
            <button className={`fab ${arco ? 'aberto' : ''}`} onClick={() => setArco(!arco)} aria-label="Ferramentas" aria-expanded={arco}><Icone nome="mais" tam={24} /></button>
            {botao('clubes', 'Clubes')}
            {botao('descobrir', 'Descobrir')}
          </>
        ) : (
          <>
            {botao('descobrir', 'Descobrir')}
            {botao('entrar', 'Entrar')}
          </>
        )}
      </nav>
    </>
  );
}

const TELAS_MEMBRO = ['eu', 'log', 'clubes', 'descobrir', 'estante', 'timer', 'missoes', 'ler', 'avisos', 'perfil'];
const abaDoLink = (l) => (l.startsWith('/clubes') ? 'clubes' : l.startsWith('/descobrir') ? 'descobrir' : l.startsWith('/estante') ? 'estante' : l.startsWith('/missoes') ? 'missoes' : l.startsWith('/ferramentas') ? 'ler' : l.startsWith('/admin') ? 'perfil' : 'eu');

function App() {
  const [usuario, setUsuario] = React.useState(undefined);
  const [esqueci, setEsqueci] = React.useState(false);
  const [tela, setTela] = React.useState(() => location.hash.slice(1) || 'eu');
  const [admAberto, setAdmAberto] = React.useState(false);
  const [modo, setModo] = React.useState(new URLSearchParams(location.search).get('convite') ? 'cadastro' : 'entrar');
  const [aviso, setAviso] = React.useState('');
  const [timer, setTimer] = React.useState({ min: 10, resta: 600, rodando: false });
  const [tema, setTema] = React.useState(() => { try { return localStorage.getItem('tema') || (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro'); } catch { return 'claro'; } });
  React.useEffect(() => {
    document.documentElement.dataset.tema = tema;
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', tema === 'escuro' ? '#252638' : '#ffffff');
    try { localStorage.setItem('tema', tema); } catch { /* sem armazenamento */ }
  }, [tema]);
  const avisar = React.useCallback((msg) => { setAviso(msg); clearTimeout(window.__avisoT); window.__avisoT = setTimeout(() => setAviso(''), 2600); }, []);
  const carregar = React.useCallback(async () => {
    const r = await chamar('/eu');
    setUsuario(r.ok ? r.dados.usuario : r.status === 401 ? null : false);
  }, []);
  React.useEffect(() => { carregar(); }, [carregar]);
  const ir = React.useCallback((id) => {
    setTela(id);
    history.replaceState(null, '', `#${id}`);
    window.scrollTo({ top: 0 });
  }, []);
  React.useEffect(() => {
    function ao(e) {
      const l = String(e.detail);
      setTela(abaDoLink(l));
      if (l.startsWith('/admin')) setAdmAberto(true);
    }
    window.addEventListener('abrir-link', ao);
    return () => window.removeEventListener('abrir-link', ao);
  }, []);
  // O cronômetro continua correndo mesmo quando a pessoa troca de tela.
  React.useEffect(() => {
    if (!timer.rodando) return undefined;
    const i = setInterval(() => {
      setTimer((t) => {
        if (t.resta > 1) return { ...t, resta: t.resta - 1 };
        try { navigator.vibrate?.([300, 100, 300]); } catch { /* sem vibração */ }
        return { ...t, resta: 0, rodando: false };
      });
    }, 1000);
    return () => clearInterval(i);
  }, [timer.rodando]);
  const primeiraVez = React.useRef(true);
  React.useEffect(() => { if (timer.resta === 0 && !timer.rodando && !primeiraVez.current) avisar('Momento concluído!'); primeiraVez.current = false; }, [timer.resta, timer.rodando, avisar]);

  async function sair() {
    await chamar('/auth/sair', { method: 'POST' });
    setUsuario(null);
    ir('eu');
    avisar('Você saiu da conta');
  }
  const ctx = React.useMemo(() => ({ ir, avisar, tema, setTema, usuario }), [ir, avisar, tema, usuario]);

  if (new URLSearchParams(location.search).get('redefinir')) {
    return (
      <NavCtx.Provider value={ctx}>
        <div className="app"><div className="tela entrada"><div className="logo">Eu escrevi<i>.</i></div><Redefinir /></div></div>
      </NavCtx.Provider>
    );
  }

  const logado = !!usuario;
  const atual = logado ? (TELAS_MEMBRO.includes(tela) ? tela : 'eu') : (tela === 'descobrir' ? 'descobrir' : 'entrar');
  const voltarEu = () => ir('eu');
  return (
    <NavCtx.Provider value={ctx}>
      <UsuarioCtx.Provider value={usuario || null}>
        <div className="app">
          <Toast msg={aviso} />
          {usuario === undefined && <Esqueleto />}
          {usuario === false && <div className="tela"><ErroCarregar tentar={carregar} /></div>}

          {usuario === null && (
            <>
              <div className="tela" hidden={atual !== 'entrar'}>
                <div className="entrada">
                  <div className="topo"><span className="marca">Eu escrevi<i>.</i></span></div>
                  <div style={{ marginTop: 28 }}>
                    <h1 style={{ fontSize: '1.75rem' }}>{modo === 'cadastro' ? 'Criar conta' : 'Entrar'}</h1>
                    <p className="frase" style={{ margin: '4px 0 18px' }}>Leia sua Bíblia. Registre aqui. Caminhe com amigos.</p>
                  </div>
                  <div className="pill-grupo redondo-total" style={{ gridTemplateColumns: '1fr 1fr', marginBottom: 18 }}>
                    <button className={modo === 'entrar' && !esqueci ? 'sel' : ''} onClick={() => { setModo('entrar'); setEsqueci(false); }}>Entrar</button>
                    <button className={modo === 'cadastro' ? 'sel' : ''} onClick={() => setModo('cadastro')}>Criar conta</button>
                  </div>
                  {esqueci ? <EsqueciSenha voltar={() => setEsqueci(false)} /> : modo === 'entrar' ? (
                    <>
                      <Entrar aoEntrar={carregar} />
                      <p style={{ marginTop: 10 }}><button type="button" className="btn-texto" onClick={() => setEsqueci(true)}>Esqueci minha senha</button></p>
                    </>
                  ) : <Cadastro aoEntrar={carregar} />}
                  <div style={{ marginTop: 14 }}><PedirConvite /></div>
                  <p className="rodape" style={{ marginTop: 24 }}>O Eu escrevi está em fase inicial: se encontrar algo estranho, nos avise. <a href="https://euescrevi.com/faq/">Ajuda, regras da comunidade e contato</a></p>
                </div>
              </div>
              <div className="tela" hidden={atual !== 'descobrir'}>
                <div className="topo"><span className="marca">Eu escrevi<i>.</i></span></div>
                <PreviaPublica />
              </div>
            </>
          )}

          {usuario && (
            <>
              <div className="tela" hidden={atual !== 'eu'}>
                <TopBar />
                <Leitura usuario={usuario} key={usuario.lista} irLog={() => ir('log')} />
              </div>
              {atual === 'log' && <TelaLog usuario={usuario} voltar={voltarEu} />}
              {atual === 'timer' && <Timer t={timer} setT={setTimer} voltar={voltarEu} />}
              {atual === 'missoes' && <Missoes voltar={voltarEu} />}
              {atual === 'ler' && <OQueLer voltar={voltarEu} />}
              {atual === 'avisos' && <TelaAvisos usuario={usuario} voltar={voltarEu} />}
              {atual === 'perfil' && <TelaPerfil usuario={usuario} aoMudar={carregar} sair={sair} voltar={voltarEu} admAberto={admAberto} setAdmAberto={setAdmAberto} />}
              <div className="tela" hidden={atual !== 'clubes'}>
                <TopBar />
                <h1>Clubes</h1>
                <ClubeAno />
                <Clubes />
              </div>
              <div className="tela" hidden={atual !== 'descobrir'}>
                <TopBar />
                <div className="linha-entre"><h1>Descobrir</h1><button className="sobre" style={{ background: 'var(--lavanda)' }} onClick={() => ir('estante')}>Na sua estante</button></div>
                <Descobrir />
              </div>
              {atual === 'estante' && <div className="tela"><Cab titulo="Na sua estante" voltar={() => ir('descobrir')} /><Estante /></div>}
              <ConviteNotificacoes />
            </>
          )}
          <Menus tela={atual} ir={ir} logado={logado} />
        </div>
      </UsuarioCtx.Provider>
    </NavCtx.Provider>
  );
}

createRoot(document.getElementById('root')).render(<App />);
