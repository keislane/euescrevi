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

const CORES_PERFIL = ['#b99af7', '#75d6b0', '#ff9b91', '#75d9d2', '#ffe49a', '#f4c9d8', '#d9e85b', '#a9c4f5'];

/** Escolha da cor do ícone (a bolinha com a inicial) que aparece para você e para os outros. */
function SeletorCor({ valor, aoMudar, inicial = '?' }) {
  return (
    <div style={{ margin: '0 0 14px' }}>
      <div style={{ fontSize: '.8rem', fontWeight: 700, marginBottom: 8 }}>Cor do seu ícone</div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }} role="radiogroup" aria-label="Cor do seu ícone">
        {CORES_PERFIL.map((c) => (
          <button type="button" key={c} role="radio" aria-checked={valor === c} aria-label={`Cor ${c}`} onClick={() => aoMudar(c)}
            style={{ width: 34, height: 34, borderRadius: '50%', padding: 0, background: c, color: '#303044', fontWeight: 800, border: valor === c ? '3px solid var(--tinta)' : '3px solid transparent', boxShadow: '0 0 0 1px rgba(48,48,68,.12)' }}>{valor === c ? inicial : ''}</button>
        ))}
      </div>
    </div>
  );
}

function Cadastro({ aoEntrar }) {
  const codigoDaUrl = new URLSearchParams(location.search).get('convite') || '';
  const [f, setF] = React.useState({ codigo: codigoDaUrl, username: '', nome: '', sobrenome: '', email: '', senha: '', nascimento: '', maiorDeIdade: false, emailConfirmado: false, cor: CORES_PERFIL[0] });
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
      <SeletorCor valor={f.cor} aoMudar={(c) => setF({ ...f, cor: c })} inicial={(f.nome || '?').trim()[0]?.toUpperCase()} />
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
  const [cor, setCor] = React.useState(usuario.cor || corDoAvatar(usuario.nome));
  const [msg, setMsg] = React.useState('');
  async function salvar(e) {
    e.preventDefault();
    setMsg('');
    const r = await chamar('/eu', { method: 'PATCH', body: { nome, lista, cor } });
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
      <SeletorCor valor={cor} aoMudar={setCor} inicial={(nome || '?').trim()[0]?.toUpperCase()} />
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

// Gestão de participantes: remover (admin e co-admin) e nomear co-admin (só a administração do clube).
const COR_CLUBE = ['#d3dffa', '#f6cbd9', '#d4f0e0', '#e9dfff', '#ffe49a', '#d4f3e5'];
const CARTOES_MURAL = ['#f6cbd9', '#d4f3e5', '#ffe49a', '#e9dfff', '#d3dffa'];
const CORES_AVATAR_CLUBE = ['#e9dfff', '#d4f3e5', '#ffe4c4', '#dce8fa', '#f9dce7'];
const duracao = (c) => (c.inicio && c.fim ? Math.round((new Date(c.fim) - new Date(c.inicio)) / 86400000) + 1 : null);

function PilhaAvatares({ iniciais = [], cores = [], pequeno }) {
  return (
    <span style={{ display: 'inline-flex' }}>
      {iniciais.slice(0, 3).map((n, i) => (
        <span key={i} style={{ width: pequeno ? 20 : 28, height: pequeno ? 20 : 28, fontSize: pequeno ? 9 : 11, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, border: '2px solid #fff', background: cores[i] || CORES_AVATAR_CLUBE[i % 5], color: '#303044', marginLeft: i ? -6 : 0 }}>{n}</span>
      ))}
    </span>
  );
}

function CartaoClube({ c, i, abrir, extra, children }) {
  const dias = duracao(c);
  const cor = c.cor || COR_CLUBE[i % COR_CLUBE.length];
  return (
    <div className="pastel g" style={{ background: cor, cursor: 'pointer', boxShadow: '0 12px 26px -14px rgba(48, 48, 68, .16)' }} onClick={abrir}>
      <div className="linha-entre" style={{ marginBottom: 8 }}>
        <span className="pilula">{c.tipo === 'frequencia' ? 'Frequência' : 'Livros'}{dias ? ` · ${dias}d` : ''}</span>
        <Icone nome={c.privacidade === 'privado' ? 'cadeado' : 'globo'} tam={15} traco={2} />
      </div>
      <div style={{ fontSize: '1.25rem', fontWeight: 800 }}>{c.nome}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6 }}>
        {c.iniciais && <PilhaAvatares iniciais={c.iniciais} cores={c.cores} pequeno />}
        <span style={{ fontSize: 11, fontWeight: 600, opacity: .7 }}>{c.membros ? `${c.membros} participante${c.membros === 1 ? '' : 's'}` : extra}</span>
      </div>
      {c.descricao && <div style={{ fontSize: '.75rem', fontWeight: 500, opacity: .75, marginTop: 8 }}>{c.descricao}</div>}
      {children}
    </div>
  );
}

function CalendarioPeriodo({ inicio, fim, definir }) {
  const hoje = hojeIso();
  const [ref, setRef] = React.useState(() => { const [a, m] = hoje.split('-'); return { a: Number(a), m: Number(m) }; });
  const vazios = (new Date(ref.a, ref.m - 1, 1).getDay() + 6) % 7;
  const total = new Date(ref.a, ref.m, 0).getDate();
  const mover = (n) => { const d = new Date(ref.a, ref.m - 1 + n, 1); setRef({ a: d.getFullYear(), m: d.getMonth() + 1 }); };
  function escolher(iso) {
    if (!inicio || (inicio && fim) || iso < inicio) definir(iso, '');
    else definir(inicio, iso);
  }
  return (
    <div>
      <div className="linha-entre" style={{ marginTop: 8 }}>
        <button onClick={() => mover(-1)}>‹</button><strong style={{ fontSize: '.75rem' }}>{MESES[ref.m - 1]} {ref.a}</strong><button onClick={() => mover(1)}>›</button>
      </div>
      <div className="mes">
        {SEMANA.map((x) => <div key={x} className="cabd">{x}</div>)}
        {Array.from({ length: vazios }, (_, i) => <div key={`v${i}`} />)}
        {Array.from({ length: total }, (_, i) => {
          const iso = `${ref.a}-${String(ref.m).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`;
          const passado = iso < hoje;
          const dentro = inicio && iso >= inicio && iso <= (fim || inicio);
          return <button type="button" key={iso} className="dia" disabled={passado} onClick={() => escolher(iso)} style={{ background: dentro ? (iso === inicio || iso === fim ? 'var(--lima)' : 'var(--lavanda)') : 'none', color: dentro ? '#303044' : undefined, opacity: passado ? 0.3 : 1 }}>{i + 1}</button>;
        })}
      </div>
      <small>{inicio ? `Início ${brDeIso(inicio)}` : 'Toque no dia de início'}{inicio && !fim ? ' · agora toque no dia final' : ''}{fim ? ` · fim ${brDeIso(fim)}` : ''}</small>
    </div>
  );
}

function CriarClube({ usuario, aoCriar, voltar }) {
  const [livros, setLivros] = React.useState([]);
  const [f, setF] = React.useState({ nome: '', descricao: '', privacidade: 'privado', tipo: 'frequencia', inicio: '', fim: '', livro: '', dias: '14', lista: usuario.lista, cor: COR_CLUBE[0], extras: [] });
  const [dica, setDica] = React.useState(false);
  const [calAberto, setCalAberto] = React.useState(false);
  const [msg, setMsg] = React.useState('');
  React.useEffect(() => {
    chamar('/biblia/livros?lista=' + f.lista).then((r) => {
      if (r.ok) { setLivros(r.dados.livros); setF((x) => ({ ...x, livro: String(r.dados.livros[0]?.id ?? ''), extras: [] })); }
    });
  }, [f.lista]);
  const mudar = (k) => (e) => setF({ ...f, [k]: e.target.value });
  async function criar() {
    setMsg('');
    const body = { nome: f.nome, descricao: f.descricao, privacidade: f.privacidade, tipo: f.tipo, cor: f.cor };
    if (f.tipo === 'frequencia') { body.inicio = f.inicio; body.fim = f.fim; } else { body.livros = [Number(f.livro), ...f.extras.map(Number)].filter(Boolean); body.dias = Number(f.dias); body.lista = f.lista; }
    const r = await chamar('/clubes', { method: 'POST', body });
    if (!r.ok) return setMsg(r.dados.erro || 'Não foi possível criar.');
    aoCriar(r.dados.id);
  }
  const par = (a, b, sel, set, cor) => (
    <div className="grade2">
      {[a, b].map(([k, n, c]) => <button key={k} type="button" onClick={() => set(k)} style={{ borderRadius: 16, padding: 10, background: sel === k ? (c || 'var(--lima)') : 'var(--leve)', color: '#303044' }}>{n}</button>)}
    </div>
  );
  return (
    <div className="tela">
      <Cab titulo="Criar clube" voltar={voltar} />
      <input placeholder="Nome do clube" value={f.nome} maxLength={60} onChange={mudar('nome')} />
      <textarea rows={2} placeholder="Descrição (opcional)" value={f.descricao} maxLength={500} onChange={mudar('descricao')} />
      {par(['publico', 'Público'], ['privado', 'Privado'], f.privacidade, (v) => setF({ ...f, privacidade: v }))}
      {par(['frequencia', 'Frequência', 'var(--menta)'], ['livros', 'Livros', 'var(--lavanda)'], f.tipo, (v) => setF({ ...f, tipo: v }))}
      {f.tipo === 'frequencia' ? (
        <div className="cartao g" style={{ padding: 14 }}>
          <div className="linha-entre" onClick={() => setCalAberto(!calAberto)} style={{ cursor: 'pointer' }}>
            <strong style={{ fontSize: '.9rem' }}>{f.inicio && f.fim ? `Período · ${brDeIso(f.inicio)} a ${brDeIso(f.fim)}` : 'Escolher período'}</strong>
            <span style={{ fontSize: '.75rem', fontWeight: 700, padding: '4px 10px', borderRadius: 999, background: 'var(--leve)' }}>{calAberto ? '▲' : '▼'}</span>
          </div>
          {calAberto && <CalendarioPeriodo inicio={f.inicio} fim={f.fim} definir={(i, fm) => setF({ ...f, inicio: i, fim: fm })} />}
        </div>
      ) : (
        <>
          <select value={f.lista} onChange={mudar('lista')}><option value="protestante">Lista protestante (66 livros)</option><option value="catolica">Lista católica (73 livros)</option></select>
          <div style={{ display: 'grid', gap: 8 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', position: 'relative' }}>
              <select value={f.livro} onChange={mudar('livro')} style={{ margin: 0 }}>{livros.map((l) => <option key={l.id} value={l.id}>{l.nome} ({l.capitulos})</option>)}</select>
              {f.extras.length < 3 && (
                <>
                  <button type="button" aria-label="Adicionar mais livros" onMouseEnter={() => setDica(true)} onMouseLeave={() => setDica(false)} onFocus={() => setDica(true)} onBlur={() => setDica(false)}
                    onClick={() => setF({ ...f, extras: [...f.extras, String(livros.find((l) => ![f.livro, ...f.extras].includes(String(l.id)))?.id ?? '')] })}
                    style={{ flex: 'none', width: 30, height: 30, borderRadius: '50%', background: 'var(--leve)', color: 'var(--suave)', padding: 0, fontSize: 16, lineHeight: 1 }}>+</button>
                  {dica && <span role="tooltip" style={{ position: 'absolute', right: 0, top: -30, background: '#303044', color: '#fff', fontSize: 11, padding: '4px 10px', borderRadius: 10, whiteSpace: 'nowrap' }}>Adicionar mais livros</span>}
                </>
              )}
            </div>
            {f.extras.map((ex, i) => (
              <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <select value={ex} onChange={(e) => setF({ ...f, extras: f.extras.map((x, k) => (k === i ? e.target.value : x)) })} style={{ margin: 0 }}>{livros.map((l) => <option key={l.id} value={l.id}>{l.nome} ({l.capitulos})</option>)}</select>
                <button type="button" aria-label="Tirar este livro" onClick={() => setF({ ...f, extras: f.extras.filter((_, k) => k !== i) })} style={{ flex: 'none', width: 30, height: 30, borderRadius: '50%', background: 'var(--leve)', color: 'var(--suave)', padding: 0 }}>−</button>
              </div>
            ))}
          </div>
          <label>Duração (dias)<input value={f.dias} inputMode="numeric" onChange={mudar('dias')} /></label>
        </>
      )}
      <div>
        <small style={{ fontWeight: 700 }}>Escolher cor do card</small>
        <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
          {COR_CLUBE.map((hex) => <button key={hex} type="button" aria-label={`Cor ${hex}`} onClick={() => setF({ ...f, cor: hex })} style={{ width: 36, height: 36, padding: 0, borderRadius: '50%', background: hex, outline: f.cor === hex ? '2.5px solid var(--tinta)' : 'none', outlineOffset: 2, border: '1px solid rgba(48,48,68,.12)' }} />)}
        </div>
      </div>
      {msg && <p className="erro">{msg}</p>}
      <button className="lima" onClick={criar}>Criar clube</button>
    </div>
  );
}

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
  const rotulo = { admin: ' (Admin)', coadmin: ' (Co-admin)', membro: '' };
  const podeRemover = (m) => m.username !== usuario?.username && (usuario?.papel === 'admin' || (papel === 'admin' && m.papel !== 'admin') || (papel === 'coadmin' && m.papel === 'membro'));
  const mini = { padding: '5px 10px', fontSize: 11, fontWeight: 700, borderRadius: 999, background: 'var(--leve)', color: 'var(--tinta)', whiteSpace: 'nowrap' };
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      {msg && <p className="erro">{msg}</p>}
      {lista.map((m) => (
        <div key={m.id} className="cartao linha-entre" style={{ borderRadius: 16, padding: '12px 14px', gap: 8 }}>
          <div style={{ fontSize: '.82rem', fontWeight: 700, minWidth: 0 }}>{m.nome}{m.username === usuario?.username ? ' (Você)' : rotulo[m.papel]}<small style={{ display: 'block' }}>@{m.username}</small></div>
          <div style={{ display: 'flex', gap: 6, flex: 'none' }}>
            {papel === 'admin' && m.papel === 'membro' && <button style={mini} onClick={() => acao(`/clubes/${id}/coadmins/${m.id}`, 'POST')}>Nomear co-admin</button>}
            {papel === 'admin' && m.papel === 'coadmin' && <button style={mini} onClick={() => acao(`/clubes/${id}/coadmins/${m.id}`, 'DELETE')}>Tirar co-admin</button>}
            {podeRemover(m) && <button style={mini} onClick={() => acao(`/clubes/${id}/membros/${m.id}`, 'DELETE', `Remover ${m.nome} do clube?`)}>Remover</button>}
          </div>
        </div>
      ))}
    </div>
  );
}

function Mural({ id }) {
  const [posts, setPosts] = React.useState(null);
  const [texto, setTexto] = React.useState('');
  const [msg, setMsg] = React.useState('');
  const [com, setCom] = React.useState({});
  const [abertos, setAbertos] = React.useState({});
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
  const pill = { background: 'rgba(255,255,255,.75)', color: '#303044', padding: '4px 10px', fontSize: 11 };
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div className="cartao">
        <textarea rows={2} maxLength={500} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Compartilhe um versículo ou um recado com o clube…" style={{ background: 'var(--leve)' }} />
        <button className="sobre" style={{ background: 'var(--lavanda)', width: '100%', padding: 14, borderRadius: 20, fontWeight: 800, fontSize: '.85rem' }} onClick={publicar} disabled={!texto.trim()}>Publicar no mural</button>
        {msg && <p className="erro" style={{ marginTop: 8 }}>{msg}</p>}
      </div>
      {posts && posts.length === 0 && <p className="suave" style={{ textAlign: 'center' }}>Ainda não há recados. Que tal começar? 🫧</p>}
      {(posts || []).map((p, i) => (
        <div key={p.id} className="pastel g" style={{ background: CARTOES_MURAL[i % CARTOES_MURAL.length], padding: 16 }}>
          <div className="linha-entre" style={{ fontSize: '.75rem', fontWeight: 800 }}>
            <span>{p.nome} · {quando(p.quando)}</span>
            {p.meu && <button className="sutil" style={{ color: '#303044' }} onClick={async () => { await chamar(`/clubes/${id}/mural/${p.id}`, { method: 'DELETE' }); carregar(); }}>apagar</button>}
          </div>
          <p style={{ fontSize: '.85rem', fontWeight: 500, margin: '8px 0 10px' }}>{p.texto}</p>
          <div className="linha-entre">
            <div style={{ display: 'flex', gap: 6 }}>
              {['❤️', '😢', '🎉'].map((e) => <button key={e} onClick={() => reagir(p.id, e)} style={{ ...pill, outline: p.minhas.includes(e) ? '2px solid #303044' : 'none' }}>{e} {p.reacoes[e] || 0}</button>)}
            </div>
            <button className="redondo" style={{ background: 'rgba(255,255,255,.8)', color: '#303044', width: 32, height: 32 }} onClick={() => setAbertos({ ...abertos, [p.id]: !abertos[p.id] })} aria-label="Comentários"><Icone nome="balao" tam={15} /></button>
          </div>
          {(abertos[p.id] || p.comentarios.length > 0) && (
            <div style={{ marginTop: 10, display: 'grid', gap: 6 }}>
              {p.comentarios.map((k) => (
                <div key={k.id} style={{ background: 'rgba(255,255,255,.55)', borderRadius: 12, padding: '6px 12px', fontSize: 11 }}>
                  <strong>{k.nome}</strong>: {k.texto}{k.meu && <> <button className="sutil" style={{ color: '#303044', fontSize: 10 }} onClick={async () => { await chamar(`/clubes/${id}/mural/${p.id}/comentarios/${k.id}`, { method: 'DELETE' }); carregar(); }}>apagar</button></>}
                </div>
              ))}
              {abertos[p.id] && (
                <div style={{ display: 'flex', gap: 6 }}>
                  <input value={com[p.id] || ''} maxLength={300} onChange={(e) => setCom({ ...com, [p.id]: e.target.value })} placeholder="Escreva um comentário..." style={{ margin: 0, background: 'rgba(255,255,255,.9)', padding: '8px 12px', fontSize: 12 }} />
                  <button className="escuro" onClick={() => comentar(p.id)} disabled={!(com[p.id] || '').trim()}>Enviar</button>
                </div>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/** Marcos, João e Mateus */
const listaEPontuada = (nomes) => (nomes.length <= 1 ? nomes.join('') : `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`);

function DetalheClube({ id, voltar }) {
  const { avisar } = React.useContext(NavCtx);
  const [aba, setAba] = React.useState('ranking');
  const [d, setD] = React.useState(null);
  const [pedidos, setPedidos] = React.useState([]);
  const [msg, setMsg] = React.useState('');
  const [alvo, setAlvo] = React.useState('');
  const [codigo, setCodigo] = React.useState(null);
  const [editando, setEditando] = React.useState(false);
  const [desc, setDesc] = React.useState('');
  const carregar = React.useCallback(async () => {
    const r = await chamar('/clubes/' + id);
    if (!r.ok) return setD(false);
    setD(r.dados);
    setDesc(r.dados.clube.descricao || '');
    if (r.dados.pendencias > 0) {
      const p = await chamar(`/clubes/${id}/pedidos`);
      if (p.ok) setPedidos(p.dados.pedidos);
    } else setPedidos([]);
  }, [id]);
  React.useEffect(() => { carregar(); }, [carregar]);
  if (d === null) return <div className="tela"><Esqueleto /></div>;
  if (d === false) return <div className="tela"><Cab titulo="Clube" voltar={voltar} /><p>Clube não encontrado.</p></div>;
  const c = d.clube;
  const gestor = d.meuPapel === 'admin' || d.meuPapel === 'coadmin';
  async function acao(caminho, metodo = 'POST', body) {
    setMsg('');
    const r = await chamar(caminho, { method: metodo, body });
    if (!r.ok) setMsg(r.dados.erro || 'Não foi possível concluir.');
    else if (r.dados.mensagem) setMsg(r.dados.mensagem);
    carregar();
    return r;
  }
  async function salvarDesc() {
    const r = await chamar(`/clubes/${id}`, { method: 'PATCH', body: { descricao: desc } });
    setEditando(false);
    avisar(r.ok ? 'Descrição atualizada!' : r.dados.erro || 'Erro.');
    carregar();
  }
  const unidade = c.tipo === 'frequencia' ? 'dia(s)' : 'cap.';
  const ranking = (
    <div style={{ display: 'grid', gap: 10 }}>
      {d.ranking.map((x) => (
        <div key={x.username} className="linha-entre" style={{ borderRadius: 16, padding: 14, background: x.eu ? 'var(--lavanda)' : 'var(--cartao)', border: '1px solid var(--linha)', color: x.eu ? '#303044' : 'var(--tinta)' }}>
          <span style={{ fontSize: '.85rem', fontWeight: 700 }}>{x.posicao}º {x.nome}{x.eu ? ' (Você)' : ''}{x.concluiuEm && <small style={{ display: 'block', color: 'inherit', opacity: .7 }}>Concluiu em {brDeIso(x.concluiuEm)}</small>}</span>
          <span style={{ fontSize: '.75rem', fontWeight: 800, padding: '4px 10px', borderRadius: 999, background: 'rgba(255,255,255,.7)', color: '#303044' }}>{x.valor} {unidade}</span>
        </div>
      ))}
      {d.ranking.length === 0 && <p className="suave" style={{ textAlign: 'center' }}>Ninguém no ranking ainda.</p>}
    </div>
  );
  const dur = duracao(c);
  return (
    <div className="tela">
      <Cab titulo={c.nome} voltar={voltar} subtitulo={<><small style={{ display: 'block', fontWeight: 700 }}>{c.tipo === 'frequencia' ? 'Frequência' : `Livro: ${c.livroNome}`}{dur ? ` · ${dur} dias` : ''} · {c.status === 'encerrado' ? 'Encerrado' : c.comecou ? 'Em andamento' : 'Ainda não começou'}</small>{c.descricao && <small style={{ display: 'block' }}>{c.descricao}</small>}</>} />
      {!d.meuPapel && c.status === 'ativo' && (d.pedidoPendente ? <p>Pedido enviado. Aguarde a aprovação.</p> : <button className="lima" onClick={() => acao(`/clubes/${id}/solicitar`)}>Pedir para participar</button>)}
      {d.meuPapel ? (
        <div className="pill-grupo" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
          {[['ranking', 'Ranking'], ['mural', 'Mural'], ['pessoas', 'Participantes']].map(([k, n]) => <button key={k} className={aba === k ? 'sel' : ''} onClick={() => setAba(k)}>{n}{k === 'pessoas' && d.pendencias > 0 ? ` (${d.pendencias})` : ''}</button>)}
        </div>
      ) : ranking}
      {msg && <p>{msg}</p>}
      {d.meuPapel && aba === 'ranking' && ranking}
      {d.meuPapel && aba === 'mural' && <Mural id={id} />}
      {d.meuPapel && aba === 'pessoas' && (
        <div style={{ display: 'grid', gap: 10, minHeight: 460, alignContent: 'start' }}>
          <div className="cartao" style={{ borderRadius: 16, padding: 14 }}>
            <div className="linha-entre"><small style={{ fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.05em' }}>Descrição do clube</small>{gestor && <button className="redondo" style={{ width: 28, height: 28 }} onClick={() => setEditando(!editando)} aria-label="Editar descrição"><Icone nome="lapis" tam={13} /></button>}</div>
            {c.livros?.length > 0 && <p style={{ fontSize: '.75rem', fontWeight: 700, margin: '8px 0 0' }}>{c.livros.length === 1 ? 'Livro' : 'Leitura'}: {listaEPontuada(c.livros.map((l) => l.nome))}</p>}
            {!editando ? <p style={{ fontSize: '.75rem', fontWeight: 500, margin: '6px 0 0' }}>{c.descricao || 'Sem descrição ainda.'}</p> : (
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}><input value={desc} maxLength={500} onChange={(e) => setDesc(e.target.value)} style={{ margin: 0, padding: '8px 12px', fontSize: 12 }} /><button className="sobre" style={{ background: 'var(--lima)' }} onClick={salvarDesc}>Salvar</button></div>
            )}
          </div>
          {c.status === 'ativo' && !codigo && <button className="lima" style={{ padding: 12, fontSize: '.8rem' }} onClick={async () => { const r = await acao(`/clubes/${id}/codigos`); if (r.ok) setCodigo(r.dados); }}>+ Convidar amigo para o clube</button>}
          {codigo && (
            <div className="pastel c-lavanda linha-entre" style={{ borderRadius: 16, padding: 14 }}>
              <div style={{ minWidth: 0 }}><small style={{ fontWeight: 700, textTransform: 'uppercase', color: 'inherit', opacity: .7 }}>Código de convite</small><div style={{ fontSize: '1rem', fontWeight: 800, letterSpacing: '.05em', wordBreak: 'break-all' }}>{codigo.codigo}</div><small style={{ color: 'inherit', opacity: .7 }}>Guarde: só aparece agora.</small></div>
              <button className="escuro" onClick={async () => { try { await navigator.clipboard.writeText(codigo.link || codigo.codigo); avisar('Link de convite copiado!'); } catch { avisar('Copie o código manualmente.'); } }}>Copiar</button>
            </div>
          )}
          {gestor && c.status === 'ativo' && (
            <div className="cartao" style={{ borderRadius: 16, padding: 14 }}>
              <input placeholder="Convidar por @usuário ou e-mail exato" value={alvo} onChange={(e) => setAlvo(e.target.value)} />
              <button className="escuro" onClick={() => acao(`/clubes/${id}/convidar`, 'POST', { alvo })}>Enviar convite</button>
            </div>
          )}
          {pedidos.length > 0 && (
            <div className="cartao" style={{ borderRadius: 16, padding: 14 }}>
              <h4>Pedidos de participação</h4>
              {pedidos.map((p) => (
                <div key={p.id} className="linha-entre" style={{ padding: '6px 0', fontSize: '.8rem' }}>
                  <span>{p.nome} <small>@{p.username}</small></span>
                  <span><button onClick={() => acao(`/clubes/${id}/pedidos/${p.id}/aceitar`)}>Aceitar</button> <button onClick={() => acao(`/clubes/${id}/pedidos/${p.id}/recusar`)}>Recusar</button></span>
                </div>
              ))}
            </div>
          )}
          <Participantes id={id} papel={d.meuPapel} aoMudar={carregar} />
          {d.meuPapel === 'admin' && c.status === 'ativo' && (
            <div style={{ display: 'flex', gap: 10, marginTop: 36 }}>
              <button style={{ flex: 1, background: '#fff1bd', color: '#6b5200', borderRadius: 16, padding: 12, fontWeight: 700 }} onClick={() => acao(`/clubes/${id}/prorrogar`)}>Prorrogar +1 semana</button>
              <button style={{ flex: 1, background: '#ffe0dd', color: '#9a2f26', borderRadius: 16, padding: 12, fontWeight: 700 }} onClick={() => confirm('Excluir o clube para todos?') && acao(`/clubes/${id}`, 'DELETE').then(voltar)}>Excluir clube</button>
            </div>
          )}
          {c.status === 'ativo' && <button className="perigo" style={{ marginTop: 6 }} onClick={() => confirm('Sair do clube?') && acao(`/clubes/${id}/sair`, 'DELETE').then(() => { avisar(`Você saiu do clube ${c.nome}`); voltar(); })}>Sair do clube</button>}
        </div>
      )}
    </div>
  );
}

function DetalheClubeAno({ voltar }) {
  const { avisar } = React.useContext(NavCtx);
  const [d, setD] = React.useState(null);
  const [aba, setAba] = React.useState('ranking');
  const carregar = React.useCallback(async () => { const r = await chamar('/clubes/biblia-em-1-ano'); setD(r.ok ? r.dados : false); }, []);
  React.useEffect(() => { carregar(); }, [carregar]);
  if (d === null) return <div className="tela"><Esqueleto /></div>;
  if (d === false) return <div className="tela"><Cab titulo="A Bíblia em Um ano" voltar={voltar} /><ErroCarregar tentar={carregar} /></div>;
  async function alternar() {
    if (d.participando && !window.confirm('Sair do clube? Seu progresso continua salvo se voltar.')) return;
    await chamar('/clubes/biblia-em-1-ano/participar', { method: d.participando ? 'DELETE' : 'POST' });
    avisar(d.participando ? 'Você saiu do clube.' : 'Bem-vinda ao clube!');
    carregar();
  }
  return (
    <div className="tela">
      <Cab titulo="A Bíblia em Um ano" voltar={voltar} subtitulo={<><small style={{ display: 'block', fontWeight: 700 }}>Clube oficial · {d.ano}</small><small style={{ display: 'block' }}>Só contam capítulos lidos em {d.ano}. Sem metas diárias: é só acompanhamento.</small></>} />
      {d.participando && d.meu && (
        <div className="pastel c-amarelo">
          <div style={{ fontSize: '.75rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.05em', opacity: .7 }}>Meu progresso</div>
          <div style={{ background: 'rgba(255,255,255,.6)', height: 14, borderRadius: 7, margin: '10px 0' }}><div style={{ background: 'var(--turquesa)', height: 14, borderRadius: 7, width: `${d.meu.percentual}%` }} /></div>
          <div style={{ fontSize: '.8rem', fontWeight: 700 }}>{d.meu.percentual}% · {d.meu.lidos} de {d.meu.total} capítulos (trilha de {d.meu.trilha} livros){d.meu.concluiuEm && <> · Concluiu em {brDeIso(d.meu.concluiuEm)}</>}</div>
        </div>
      )}
      <div className="pill-grupo" style={{ gridTemplateColumns: `repeat(${d.participando ? 3 : 2}, 1fr)` }}>
        {[['ranking', 'Ranking'], ['pessoas', 'Participantes'], ...(d.participando ? [['mural', 'Mural']] : [])].map(([k, n]) => <button key={k} className={aba === k ? 'sel' : ''} onClick={() => setAba(k)}>{n}</button>)}
      </div>
      {aba === 'mural' && d.participando && <Mural id="ano" />}
      {aba === 'ranking' && (
        <div style={{ display: 'grid', gap: 10 }}>
          {d.ranking.map((x) => (
            <div key={x.username} className="linha-entre" style={{ borderRadius: 16, padding: 14, background: x.eu ? 'var(--lavanda)' : 'var(--cartao)', border: '1px solid var(--linha)', color: x.eu ? '#303044' : 'var(--tinta)' }}>
              <span style={{ fontSize: '.85rem', fontWeight: 700 }}>{x.posicao}º {x.nome}{x.eu ? ' (Você)' : ''}{x.concluiuEm && <small style={{ display: 'block', color: 'inherit', opacity: .7 }}>Concluiu em {brDeIso(x.concluiuEm)}</small>}</span>
              <span style={{ fontSize: '.75rem', fontWeight: 800, padding: '4px 10px', borderRadius: 999, background: 'rgba(255,255,255,.7)', color: '#303044' }}>{x.percentual}%</span>
            </div>
          ))}
          {d.ranking.length === 0 && <p className="suave" style={{ textAlign: 'center' }}>Ninguém registrou capítulos ainda.</p>}
        </div>
      )}
      {aba === 'pessoas' && (
        <div style={{ display: 'grid', gap: 8 }}>
          {d.ranking.map((x) => <div key={x.username} className="cartao" style={{ borderRadius: 16, padding: 14, fontSize: '.85rem', fontWeight: 700 }}>{x.nome}{x.eu ? ' (Você)' : ''} <small>@{x.username}</small></div>)}
          <small style={{ textAlign: 'center' }}>{d.participantes} participante{d.participantes === 1 ? '' : 's'}</small>
        </div>
      )}
      <button className={d.participando ? 'perigo' : 'lima'} style={{ marginTop: 6 }} onClick={alternar}>{d.participando ? 'Sair do clube' : 'Participar do clube'}</button>
    </div>
  );
}

const fmtDataPonto = (iso) => iso.split('-').reverse().join('.');

/** O que a pessoa leu e quando: dias desta semana soltos; semana passada e meses anteriores em listas recolhidas. */
function HistoricoDesempenho({ dias }) {
  if (!dias) return null;
  const hoje = new Date();
  const seg = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - ((hoje.getDay() + 6) % 7));
  const iniSemana = isoDe(seg);
  const iniPassada = isoDe(new Date(seg.getFullYear(), seg.getMonth(), seg.getDate() - 7));
  const recentes = dias.filter((d) => d.data >= iniSemana);
  const passada = dias.filter((d) => d.data >= iniPassada && d.data < iniSemana);
  const meses = [];
  dias.filter((d) => d.data < iniPassada).forEach((d) => {
    const k = d.data.slice(0, 7);
    let g = meses.find((m) => m.k === k);
    if (!g) { g = { k, itens: [] }; meses.push(g); }
    g.itens.push(d);
  });
  const linha = (d) => <div key={d.data} className="linha-hist"><b>{fmtDataPonto(d.data)}</b><span>{d.itens.length ? d.itens.join(' · ') : 'Dia marcado'}</span></div>;
  return (
    <details className="hist-principal">
      <summary>Histórico</summary>
      <div style={{ display: 'grid', gap: 2, marginTop: 8 }}>
        {dias.length === 0 && <small>Quando você registrar uma leitura, ela aparece aqui.</small>}
        {recentes.map(linha)}
        {passada.length > 0 && <details className="hist-sub"><summary>Semana passada</summary>{passada.map(linha)}</details>}
        {meses.map((m) => { const [a, mm] = m.k.split('-'); return <details key={m.k} className="hist-sub"><summary>{MESES[Number(mm) - 1]} de {a}</summary>{m.itens.map(linha)}</details>; })}
      </div>
    </details>
  );
}

function Clubes() {
  const { avisar } = React.useContext(NavCtx);
  const usuario = React.useContext(UsuarioCtx);
  const [meus, setMeus] = React.useState(null);
  const [descobrir, setDescobrir] = React.useState([]);
  const [convites, setConvites] = React.useState([]);
  const [aberto, setAberto] = React.useState(null);
  const [criando, setCriando] = React.useState(false);
  const [codigo, setCodigo] = React.useState(new URLSearchParams(location.search).get('clube') || '');
  const [msg, setMsg] = React.useState('');
  const [modo, setModo] = React.useState(() => { try { const m = localStorage.getItem('clubesModo'); return ['compacto', 'carrossel', 'rankings', 'desempenho'].includes(m) ? m : 'compacto'; } catch { return 'compacto'; } });
  const [menu, setMenu] = React.useState(false);
  const [idx, setIdx] = React.useState(0);
  const [expandido, setExpandido] = React.useState(null);
  const [rankings, setRankings] = React.useState({});
  const [resumo, setResumo] = React.useState(null);
  const [globais, setGlobais] = React.useState({});
  const [historico, setHistorico] = React.useState(null);
  const [biblia, setBiblia] = React.useState(null);
  const [story, setStory] = React.useState(null);
  const toque = React.useRef(0);
  const carregar = React.useCallback(async () => {
    const [a, b, c, d] = await Promise.all([chamar('/clubes/meus'), chamar('/clubes/descobrir'), chamar('/clubes/convites-recebidos'), chamar('/clubes/biblia-em-1-ano')]);
    if (a.ok) setMeus(a.dados);
    if (b.ok) setDescobrir(b.dados.clubes);
    if (c.ok) setConvites(c.dados.convites);
    if (d.ok) setBiblia(d.dados);
  }, []);
  React.useEffect(() => { carregar(); }, [carregar]);
  React.useEffect(() => {
    if (!meus || modo === 'compacto') return;
    meus.ativos.forEach(async (c) => { const r = await chamar('/clubes/' + c.id); if (r.ok) setRankings((x) => ({ ...x, [c.id]: r.dados })); });
    if (modo === 'desempenho') {
      chamar('/leituras/resumo').then((r) => r.ok && setResumo(r.dados));
      chamar('/leituras/historico').then((r) => r.ok && setHistorico(r.dados.dias));
    }
    if (modo === 'desempenho' || modo === 'rankings') {
      ['frequencia', 'livros'].forEach((t) => chamar(`/rankings/${t}?periodo=semana`).then((r) => r.ok && setGlobais((x) => ({ ...x, [t]: r.dados }))));
    }
  }, [meus, modo]);
  React.useEffect(() => {
    function ao(e) {
      const m = String(e.detail).match(/^\/clubes\/(\d+|ano)$/);
      if (m) setAberto(m[1] === 'ano' ? 'ano' : Number(m[1]));
      else if (String(e.detail).startsWith('/clubes')) setAberto(null);
      else return;
      carregar();
    }
    window.addEventListener('abrir-link', ao);
    return () => window.removeEventListener('abrir-link', ao);
  }, [carregar]);
  const trocarModo = (m) => { setModo(m); setMenu(false); setIdx(0); try { localStorage.setItem('clubesModo', m); } catch { /* sem armazenamento */ } };

  if (typeof aberto === 'string' && aberto.startsWith('rk-')) return <DetalheRanking tipo={aberto.slice(3)} voltar={() => setAberto(null)} />;
  if (aberto === 'ano') return <DetalheClubeAno voltar={() => { setAberto(null); carregar(); }} />;
  if (aberto) return <DetalheClube id={aberto} voltar={() => { setAberto(null); carregar(); }} />;
  if (criando) return <CriarClube usuario={usuario} voltar={() => setCriando(false)} aoCriar={(id) => { setCriando(false); setAberto(id); carregar(); }} />;

  async function entrar() {
    const r = await chamar('/clubes/entrar', { method: 'POST', body: { codigo } });
    if (r.ok) { setCodigo(''); avisar('Código enviado! Bem-vinda ao clube.'); setAberto(r.dados.id); } else setMsg(r.dados.erro || 'Código inválido.');
  }
  async function responder(id, aceitar) {
    await chamar(`/clubes/convites-recebidos/${id}/${aceitar ? 'aceitar' : 'recusar'}`, { method: 'POST' });
    carregar();
  }
  async function pedir(id) {
    const r = await chamar(`/clubes/${id}/solicitar`, { method: 'POST' });
    avisar(r.ok ? 'Solicitação enviada ao admin!' : r.dados.erro || 'Erro.');
    setExpandido(null);
  }

  // O clube oficial é um cartão como os outros, sempre o primeiro da lista.
  const itemBiblia = biblia && {
    id: 'ano', nome: 'A Bíblia em Um ano', tipo: 'livros', privacidade: 'publico', cor: '#ffe49a', inicio: `${biblia.ano}-01-01`, fim: `${biblia.ano}-12-31`,
    descricao: `Só contam capítulos lidos em ${biblia.ano}.`, membros: biblia.participantes, iniciais: biblia.iniciais || [], cores: biblia.cores || [],
    ranking: biblia.ranking.map((x) => ({ posicao: x.posicao, nome: x.nome, username: x.username, valor: x.percentual, eu: x.eu })), unidade: '%',
  };
  const ativos = [...(itemBiblia ? [itemBiblia] : []), ...(meus?.ativos || []).map((c) => ({ ...c, ranking: rankings[c.id]?.ranking, unidade: c.tipo === 'frequencia' ? 'dias' : 'cap.' }))];
  const atual = ativos.length ? ativos[idx % ativos.length] : null;
  const passar = (d) => setIdx((i) => (i + d + ativos.length) % ativos.length);
  const posicaoDe = (c) => c.ranking?.find((x) => x.eu)?.posicao;

  const linhasDesempenho = [
    ...ativos.map((c) => ({ nome: c.nome, pos: posicaoDe(c), abrir: () => setAberto(c.id) })),
    { nome: 'Ranking global de Frequência', pos: globais.frequencia?.minhaPosicao?.posicao ?? globais.frequencia?.podio?.find((x) => x.eu)?.posicao },
    { nome: 'Ranking global de Livros', pos: globais.livros?.minhaPosicao?.posicao ?? globais.livros?.podio?.find((x) => x.eu)?.posicao },
  ];
  const compartilharDesempenho = () => setStory([
    { tipo: 'titulo', texto: 'Meu desempenho' },
    { tipo: 'lista', itens: linhasDesempenho.filter((l) => l.pos).map((l) => ({ rotulo: l.nome, valor: `${l.pos}º lugar`, eu: false })) },
  ]);

  return (
    <div className="tela">
      <TopBar />
      <div className="linha-entre" style={{ position: 'relative' }}>
        <h1>Clubes</h1>
        <button className="redondo sobre" style={{ background: 'var(--lavanda)' }} onClick={() => setMenu(!menu)} aria-label="Modo de visualização"><Icone nome="olho" tam={18} /></button>
        {menu && (
          <div style={{ position: 'absolute', right: 0, top: 44, zIndex: 30, display: 'flex', gap: 4, padding: 6, borderRadius: 16, background: 'var(--cartao)', border: '1px solid var(--linha)', boxShadow: '0 20px 25px -5px rgba(0,0,0,.14)' }}>
            {[['compacto', '☰', 'Cartões'], ['carrossel', '▭', 'Um clube por vez'], ['rankings', '★', 'Rankings globais'], ['desempenho', '⊞', 'Desempenho']].map(([k, s, t]) => <button key={k} aria-label={t} title={t} onClick={() => trocarModo(k)} style={{ width: 40, height: 40, borderRadius: 12, background: modo === k ? 'var(--lima)' : 'transparent', color: modo === k ? '#303044' : 'var(--tinta)', padding: 0, fontSize: '1rem' }}>{s}</button>)}
          </div>
        )}
      </div>

      {convites.map((i) => (
        <div key={i.id} className="pastel c-lavanda"><div style={{ fontWeight: 800, marginBottom: 8 }}>Convite para "{i.nome}"</div><button className="escuro" onClick={() => responder(i.id, true)}>Aceitar</button> <button onClick={() => responder(i.id, false)}>Recusar</button></div>
      ))}

      {meus === null && <><div className="esqueleto" style={{ height: 120 }} /><div className="esqueleto" style={{ height: 120 }} /></>}

      {modo === 'compacto' && ativos.map((c, i) => <CartaoClube key={c.id} c={c} i={i} abrir={() => setAberto(c.id)} />)}

      {modo === 'carrossel' && atual && (
        <div style={{ display: 'grid', gap: 12 }}>
          <div className="pastel g" style={{ background: atual.cor || COR_CLUBE[idx % 6], position: 'relative', cursor: 'pointer', boxShadow: '0 22px 40px -16px rgba(48,48,68,.3)', touchAction: 'pan-y', padding: 14 }}
            onClick={() => setAberto(atual.id)}
            onTouchStart={(e) => { toque.current = e.touches[0].clientX; }}
            onTouchEnd={(e) => { const dx = e.changedTouches[0].clientX - toque.current; if (Math.abs(dx) > 45) passar(dx < 0 ? 1 : -1); }}>
            <div className="linha-entre" style={{ marginBottom: 10 }}>
              <span className="pilula">{atual.tipo === 'frequencia' ? 'Frequência' : 'Livros'}{duracao(atual) ? ` · ${duracao(atual)}d` : ''}</span>
              <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Icone nome={atual.privacidade === 'privado' ? 'cadeado' : 'globo'} tam={15} /><span className="pilula">{(idx % ativos.length) + 1}/{ativos.length}</span></span>
            </div>
            <div style={{ fontSize: '1.5rem', fontWeight: 800, lineHeight: 1.15 }}>{atual.nome}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '8px 0 12px' }}><PilhaAvatares iniciais={atual.iniciais} cores={atual.cores} /><span style={{ fontSize: '.78rem', fontWeight: 600, opacity: .75 }}>{atual.membros} participante{atual.membros === 1 ? '' : 's'}</span></div>
            <div style={{ position: 'relative' }}>
              <button aria-label="Clube anterior" onClick={(e) => { e.stopPropagation(); passar(-1); }} className="seta-carrossel" style={{ left: -6 }}>‹</button>
              <button aria-label="Próximo clube" onClick={(e) => { e.stopPropagation(); passar(1); }} className="seta-carrossel" style={{ right: -6 }}>›</button>
              <div className="painel-carrossel">
                <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.05em', opacity: .55, margin: '0 6px 6px' }}>Ranking em destaque</div>
                {[0, 1, 2, 3, 4].map((i) => {
                  const x = atual.ranking?.[i];
                  return (
                    <div key={i} className="linha-rank" style={{ background: x?.eu ? '#f4f0ff' : 'none' }}>
                      <span style={{ opacity: .55, fontSize: '.78rem' }}>{x ? `${x.posicao}º` : `${i + 1}º`}</span>
                      {x ? <span className="avatar-mini" style={{ background: x.cor || corDoAvatar(x.nome) }}>{(x.nome || '?')[0].toUpperCase()}</span> : <span />}
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x ? x.nome : ''}</span>
                      <span>{x ? <b className="valor-rank">{x.valor}{atual.unidade === '%' ? '%' : ` ${unid(x.valor, atual.unidade)}`}</b> : ''}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 6 }}>
            {ativos.map((_, k) => <span key={k} style={{ height: 6, borderRadius: 3, width: k === idx % ativos.length ? 18 : 6, background: k === idx % ativos.length ? 'var(--tinta)' : 'var(--linha-forte)', transition: 'all .2s' }} />)}
          </div>
        </div>
      )}

      {modo === 'rankings' && (
        <div style={{ display: 'grid', gap: 12 }}>
          {['frequencia', 'livros'].map((t, i) => {
            const d = globais[t];
            const pos = d?.minhaPosicao?.posicao ?? d?.podio?.find((x) => x.eu)?.posicao;
            const info = INFO_RANKING[t];
            return (
              <CartaoEu key={t} chave={t} cor={i === 0 ? '#d4f3e5' : '#ffd9c4'} titulo={info.nome} sub={pos ? `Você está em ${pos}º lugar` : 'Sem posição ainda'} aoEntrar={() => setAberto(`rk-${t}`)}>
                {!d ? <div className="esqueleto" style={{ height: 40 }} /> : d.podio.length === 0 ? <small>Ninguém no ranking ainda.</small> : d.podio.slice(0, 5).map((x) => <div key={x.username} className="linha-entre" style={{ fontSize: '.75rem', fontWeight: 700, padding: '4px 0' }}><span>{x.posicao}º {x.nome}{x.eu ? ' (Você)' : ''}</span><span>{x.valor} {unid(x.valor, info.unidade)}</span></div>)}
              </CartaoEu>
            );
          })}
          {biblia && (
            <CartaoEu chave="ano" cor="#ffe49a" titulo="A Bíblia em Um ano" sub={biblia.participando ? `Você está em ${biblia.ranking.find((x) => x.eu)?.posicao ?? '–'}º lugar` : 'Você ainda não participa'} aoEntrar={() => setAberto('ano')}>
              {biblia.ranking.length === 0 ? <small>Ninguém registrou capítulos ainda.</small> : biblia.ranking.slice(0, 5).map((x) => <div key={x.username} className="linha-entre" style={{ fontSize: '.75rem', fontWeight: 700, padding: '4px 0' }}><span>{x.posicao}º {x.nome}{x.eu ? ' (Você)' : ''}</span><span>{x.percentual}%</span></div>)}
            </CartaoEu>
          )}
        </div>
      )}

      {modo === 'desempenho' && (
        <div style={{ display: 'grid', gap: 10 }}>
          <div className="linha-entre"><h3>Desempenho</h3><button className="sobre" style={{ background: 'var(--lavanda)', padding: '6px 14px', fontSize: '.75rem', fontWeight: 800 }} onClick={compartilharDesempenho}>Compartilhar</button></div>
          <div className="grade2">
            <div className="pastel c-menta"><div className="sub-numero">Frequência geral</div><div className="numero">{resumo ? `${resumo.diasLidos} ${resumo.diasLidos === 1 ? 'dia' : 'dias'}` : '–'}</div></div>
            <div className="pastel c-lavanda"><div className="sub-numero">Capítulos lidos</div><div className="numero">{resumo ? resumo.capitulosLidos : '–'} cap.</div></div>
          </div>
          {linhasDesempenho.map((l) => (
            <div key={l.nome} className="cartao linha-entre" style={{ borderRadius: 16, cursor: l.abrir ? 'pointer' : 'default' }} onClick={l.abrir}>
              <div style={{ fontSize: '.85rem', fontWeight: 800 }}>{l.nome}</div>
              <span className="sobre" style={{ background: l.pos ? 'var(--lima)' : 'var(--leve)', padding: '4px 12px', borderRadius: 999, fontSize: '.75rem', fontWeight: 800 }}>{l.pos ? `${l.pos}º lugar` : '–'}</span>
            </div>
          ))}
        </div>
      )}
      {modo === 'desempenho' && <HistoricoDesempenho dias={historico} />}
      {story && <StoryModal blocos={story} fechar={() => setStory(null)} />}

      {modo === 'compacto' && descobrir.map((c, i) => (
        <CartaoClube key={c.id} c={c} i={i + 1} abrir={() => setExpandido(expandido === c.id ? null : c.id)}>
          {expandido === c.id && (
            <div onClick={(e) => e.stopPropagation()} style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid rgba(48,48,68,.12)', display: 'flex', gap: 8 }}>
              <button className="escuro" style={{ flex: 1 }} onClick={() => pedir(c.id)}>Pedir para participar</button>
              <button style={{ flex: 1, background: 'rgba(255,255,255,.85)', color: '#303044', borderRadius: 12 }} onClick={() => document.getElementById('campo-codigo')?.focus()}>Eu tenho um código</button>
            </div>
          )}
        </CartaoClube>
      ))}

      <div className="cartao" style={{ borderRadius: 16 }}>
        <small style={{ fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.05em' }}>Tenho um código de convite</small>
        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
          <input id="campo-codigo" placeholder="Digite o código do clube" value={codigo} onChange={(e) => setCodigo(e.target.value)} style={{ margin: 0 }} />
          <button className="escuro" onClick={entrar}>Entrar</button>
        </div>
        {msg && <p className="erro" style={{ marginTop: 6 }}>{msg}</p>}
      </div>

      <button className="lima" onClick={() => setCriando(true)}>+ Criar clube</button>

      {meus?.encerrados.length > 0 && (
        <details>
          <summary>Clubes encerrados</summary>
          {meus.encerrados.map((c, i) => <div key={c.id} style={{ marginTop: 8 }}><CartaoClube c={c} i={i} abrir={() => setAberto(c.id)} /></div>)}
        </details>
      )}
    </div>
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

const PASTAS = [
  ['livros', 'Livros', 'Confira as recomendações de livros', 'var(--lavanda)'],
  ['musicas', 'Músicas', 'Não paro de escutar...', 'var(--menta)'],
  ['filmes', 'Vale a pena ver', 'Filmes e séries que ficam com a gente', 'var(--amarelo)'],
  ['estante', 'Na sua estante', 'Seus livros, filmes e músicas salvas', 'var(--rosa)'],
];

const CREDITOS = {
  livros: 'Dados de livros: Open Library. Todos os direitos reservados.',
  musicas: 'Músicas: Deezer e MusicBrainz.',
  filmes: 'Este produto usa a API do TMDB, mas não é endossado nem certificado pelo TMDB.',
};
const Credito = ({ cat }) => (CREDITOS[cat] ? <p style={{ fontSize: 9.5, color: 'var(--suave)', opacity: .75, textAlign: 'center', margin: '18px 0 0', lineHeight: 1.4 }}>{CREDITOS[cat]}</p> : null);

/** Abas em pasta. Um toque abre o cartão com os 3 mais curtidos; "Mais" leva à lista completa. */
function Pastas({ aoEscolher, aberta, obras, aoMais }) {
  return (
    <div className="pastas">
      {PASTAS.map(([k, nome, sub, cor]) => (
        <div key={k} role="button" tabIndex={0} onClick={() => aoEscolher(k)} onKeyDown={(e) => e.key === 'Enter' && aoEscolher(k)} style={{ background: cor }}>
          <div className="linha-entre" style={{ alignItems: 'flex-start' }}>
            <div><div className="t">{nome}</div><div className="s">{sub}</div></div>
            {aberta === k && <span style={{ fontWeight: 800, opacity: .6, fontSize: '1.2rem', lineHeight: 1 }}>–</span>}
          </div>
          {aberta === k && (
            <div onClick={(e) => e.stopPropagation()} style={{ marginTop: 14, borderTop: '1px solid rgba(48,48,68,.12)', paddingTop: 10 }}>
              {obras === null && <div className="esqueleto" style={{ height: 70, opacity: .5 }} />}
              {obras?.length === 0 && <div style={{ fontSize: '.75rem', fontWeight: 600, opacity: .7 }}>Ainda sem recomendações. Seja a primeira pessoa!</div>}
              {obras?.slice(0, 3).map((o, i) => (
                <div key={i} className="linha-entre" style={{ padding: '6px 0', gap: 10 }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '.78rem', fontWeight: 800, lineHeight: 1.25 }}>{i + 1}. {o.titulo}</div>
                    <div style={{ fontSize: 10.5, fontWeight: 600, opacity: .55, marginLeft: 14 }}>{(sufixoObra(o, k) || '').replace(/^ — /, '').replace(/^\((.*)\)$/, '$1')}</div>
                  </div>
                  <span style={{ flex: 'none', fontSize: '.72rem', fontWeight: 800 }}>🎈 {o.ups}</span>
                </div>
              ))}
              <button onClick={aoMais} style={{ width: '100%', marginTop: 8, background: 'rgba(255,255,255,.85)', color: '#303044', borderRadius: 14, padding: 9, fontSize: '.75rem', fontWeight: 800 }}>Mais</button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function PreviaPublica() {
  const { ir } = React.useContext(NavCtx);
  const [cat, setCat] = React.useState(null);
  const [obras, setObras] = React.useState(null);
  async function abrir(c) {
    if (c === 'estante') { ir('entrar'); return; }
    if (cat === c) return setCat(null);
    setCat(c); setObras(null);
    const r = await chamar(`/publico/descobrir/previa/${c}`);
    setObras(r.ok ? r.dados.obras : []);
  }
  return (
    <>
      <h1>Descobrir</h1>
      <Pastas aoEscolher={abrir} aberta={cat} obras={obras} aoMais={() => ir('entrar')} />
      {cat && <p style={{ fontSize: '.75rem', textAlign: 'center' }}>Para ver mais, entre ou peça um convite.</p>}
    </>
  );
}

function BuscaObra({ categoria, rotuloAcao, aoPedir }) {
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
      <form onSubmit={buscar} style={{ display: 'flex', gap: 8 }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={categoria === 'musicas' ? 'Nome da música ou cantor…' : categoria === 'filmes' ? 'Nome do filme ou série…' : 'Nome do livro ou autor…'} style={{ margin: 0 }} />
        <button className="escuro">Buscar</button>
      </form>
      {msg && <p className="erro" style={{ marginTop: 8 }}>{msg}</p>}
      {res && res.length === 0 && <p className="suave" style={{ marginTop: 8 }}>Nada encontrado.</p>}
      {res && res.map((o) => (
        <div key={o.fonteId} className="cartao" style={{ borderRadius: 16, padding: 12, marginTop: 8 }}>
          <div style={{ fontSize: '.85rem', fontWeight: 800 }}>{o.titulo}</div>
          <small>{sufixoObra(o, categoria).replace(/^ — /, '')}</small>
          <div style={{ marginTop: 8, display: 'flex', gap: 6, flexWrap: 'wrap' }}>{rotuloAcao.map(([rot, fn]) => <button key={rot} className={rot === 'Recomendar' ? 'escuro' : ''} onClick={() => fn(o)}>{rot}</button>)}</div>
        </div>
      ))}
      {res && aoPedir && <p style={{ marginTop: 8 }}><button className="sutil" onClick={aoPedir}>Não encontrou o que procurava?</button></p>}
    </div>
  );
}

function Descobrir() {
  const { ir, avisar } = React.useContext(NavCtx);
  const [cat, setCat] = React.useState(null);
  const [ordem, setOrdem] = React.useState('melhores');
  const [obras, setObras] = React.useState([]);
  const [det, setDet] = React.useState(null);
  const [texto, setTexto] = React.useState('');
  const [form, setForm] = React.useState(false);
  const [busca, setBusca] = React.useState(false);
  const [filtro, setFiltro] = React.useState('');
  const [previa, setPrevia] = React.useState({ cat: null, obras: null });
  const topoRef = React.useRef(null);
  React.useEffect(() => {
    const ao = (e) => { if (e.detail === '/descobrir') setCat(null); };
    window.addEventListener('abrir-link', ao);
    return () => window.removeEventListener('abrir-link', ao);
  }, []);
  const carregar = React.useCallback(async () => {
    if (!cat) return;
    const r = await chamar(`/descobrir/categoria/${cat}`);
    if (r.ok) setObras(r.dados.obras);
  }, [cat]);
  React.useEffect(() => { setDet(null); setForm(false); setBusca(false); setFiltro(''); carregar(); }, [cat, carregar]);

  async function abrirObra(id) {
    const r = await chamar(`/descobrir/obras/${id}`);
    if (r.ok) { setDet(r.dados); setTexto(''); }
  }
  async function recomendar(o) {
    const r = await chamar('/descobrir/recomendar', { method: 'POST', body: { ref: o.ref } });
    if (!r.ok) return avisar(r.dados.erro || 'Erro.');
    avisar(r.dados.existente ? 'Esta obra já estava recomendada. Dê UP, comente ou diga "Eu também recomendo".' : 'Recomendação adicionada!');
    setForm(false);
    await carregar();
    abrirObra(r.dados.id);
  }
  async function pedir() {
    const t = window.prompt('Qual obra você procurava? (título e autor)');
    if (!t) return;
    const r = await chamar('/descobrir/pedidos', { method: 'POST', body: { categoria: cat, texto: t } });
    avisar(r.ok ? 'Pedido enviado à administração.' : r.dados.erro || 'Erro.');
  }
  async function up(id) { await chamar(`/descobrir/obras/${id}/up`, { method: 'POST' }); await carregar(); if (det?.obra.id === id) abrirObra(id); }
  async function tambem(id) {
    const t = window.prompt('Eu também recomendo porque… (opcional)') ?? null;
    if (t === null) return;
    await chamar(`/descobrir/obras/${id}/recomendo`, { method: 'PUT', body: { texto: t } });
    abrirObra(id);
  }
  async function comentar(id) {
    const r = await chamar(`/descobrir/obras/${id}/comentarios`, { method: 'POST', body: { texto } });
    if (r.ok) { setTexto(''); abrirObra(id); carregar(); } else avisar(r.dados.erro || 'Erro.');
  }
  async function estante(id, colecao) {
    const r = await chamar(`/estante/de-obra/${id}`, { method: 'POST', body: { colecao } });
    avisar(r.ok ? (colecao === 'quero' ? 'Salvo na sua estante!' : `Guardado em "${FEITO[cat]}".`) : r.dados.erro || 'Erro.');
    if (r.ok) { avisarEstante(); carregar(); if (det?.obra.id === id) abrirObra(id); }
  }
  async function favoritar(id) {
    const r = await chamar(`/estante/favorito/de-obra/${id}`, { method: 'POST' });
    if (r.ok) { avisar(r.dados.favorito ? 'Salvo nos favoritos!' : 'Removido dos favoritos'); avisarEstante(); carregar(); if (det?.obra.id === id) abrirObra(id); }
  }

  if (!cat) {
    return (
      <div className="tela" ref={topoRef}>
        <TopBar />
        <div className="linha-entre"><h1>Descobrir</h1></div>
        <Pastas aberta={previa.cat} obras={previa.obras} aoMais={() => setCat(previa.cat)}
          aoEscolher={async (k) => {
            if (k === 'estante') return ir('estante');
            if (previa.cat === k) return setPrevia({ cat: null, obras: null });
            setPrevia({ cat: k, obras: null });
            const r = await chamar(`/descobrir/categoria/${k}`);
            setPrevia({ cat: k, obras: r.ok ? r.dados.obras : [] });
          }} />
      </div>
    );
  }
  const lista = obras
    .filter((o) => !filtro.trim() || `${o.titulo} ${o.autor || ''}`.toLowerCase().includes(filtro.toLowerCase()))
    .sort((x, y) => (ordem === 'recentes' ? y.id - x.id : 0));
  return (
    <div className="tela" ref={topoRef}>
      <div className="cab">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><button className="redondo" onClick={() => setCat(null)} aria-label="Voltar">‹</button><h1 style={{ fontSize: '1.25rem' }}>{ROTULO_CAT[cat]}</h1></div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button className="redondo sobre" style={{ background: '#eef4c8' }} onClick={() => setForm(!form)} aria-label="Recomendar"><Icone nome="mais" tam={17} traco={2.2} /></button>
          <button className="redondo" onClick={() => setBusca(!busca)} aria-label="Buscar"><Icone nome="busca" tam={17} /></button>
        </div>
      </div>
      {form && (
        <div className="cartao g">
          <div style={{ fontSize: '.75rem', fontWeight: 800, marginBottom: 10 }}>Nova recomendação em {ROTULO_CAT[cat]}</div>
          <BuscaObra categoria={cat} rotuloAcao={[['Recomendar', recomendar]]} aoPedir={pedir} />
        </div>
      )}
      {busca && <input placeholder={`Buscar em ${ROTULO_CAT[cat]}...`} value={filtro} onChange={(e) => setFiltro(e.target.value)} />}
      <div style={{ display: 'flex', justifyContent: 'center', gap: 24, borderBottom: '1px solid var(--linha)', paddingBottom: 8 }}>
        {[['melhores', 'Melhores'], ['recentes', 'Recentes']].map(([k, n]) => <button key={k} onClick={() => setOrdem(k)} style={{ background: 'none', borderRadius: 0, padding: '0 0 6px', fontWeight: 800, fontSize: '.75rem', color: ordem === k ? 'var(--tinta)' : 'var(--suave)', borderBottom: ordem === k ? '2px solid var(--tinta)' : '2px solid transparent' }}>{n}</button>)}
      </div>
      {lista.length === 0 && <p className="suave" style={{ textAlign: 'center' }}>Ainda sem recomendações. 🫧</p>}
      {lista.map((o) => (
        <div key={o.id} className="cartao g" style={{ padding: 16 }}>
          <div className="linha-entre" style={{ alignItems: 'flex-start' }}>
            <div style={{ cursor: 'pointer', minWidth: 0 }} onClick={() => abrirObra(o.id)}>
              <div style={{ fontSize: '.85rem', fontWeight: 800 }}>{o.titulo}</div>
              <small>{sufixoObra(o, cat).replace(/^ — /, '')}</small>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button className="redondo" onClick={() => favoritar(o.id)} aria-label={o.euFavorito ? 'Remover dos favoritos' : 'Favoritar'} style={{ background: o.euFavorito ? 'var(--amarelo)' : 'var(--cartao)', color: o.euFavorito ? '#8a6500' : 'var(--suave)', fontSize: '1rem', width: 36, height: 36, boxShadow: o.euFavorito ? '0 6px 14px -6px rgba(214,160,20,.7), inset 0 0 0 1px rgba(214,160,20,.25)' : '0 4px 12px -4px rgba(48,48,68,.22), inset 0 0 0 1px var(--linha)', transition: 'all .2s' }}>{o.euFavorito ? '★' : '☆'}</button>
              <button className="redondo" onClick={() => estante(o.id, 'quero')} disabled={o.minhaColecao === 'quero'} aria-label="Salvar na estante" style={{ width: 36, height: 36, opacity: 1, background: o.minhaColecao === 'quero' ? '#c6dcf9' : 'var(--cartao)', color: o.minhaColecao === 'quero' ? '#204a87' : 'var(--suave)', boxShadow: o.minhaColecao === 'quero' ? '0 6px 14px -6px rgba(32,74,135,.55), inset 0 0 0 1px rgba(32,74,135,.2)' : '0 4px 12px -4px rgba(48,48,68,.22), inset 0 0 0 1px var(--linha)', transition: 'all .2s' }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill={o.minhaColecao === 'quero' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2.2"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" /></svg>
              </button>
            </div>
          </div>
          <div style={{ marginTop: 10, display: 'flex', gap: 8 }}>
            <button onClick={() => up(o.id)} style={{ background: o.euUp ? 'var(--lavanda)' : 'var(--leve)', color: o.euUp ? '#303044' : undefined }}>🎈 {o.ups}</button>
            <button onClick={() => (det?.obra.id === o.id ? setDet(null) : abrirObra(o.id))} style={{ color: 'var(--suave)' }}>💬 {o.comentarios}</button>
          </div>
          {det?.obra.id === o.id && (
            <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--linha)', display: 'grid', gap: 6 }}>
              <small>Recomendada por {det.obra.recomendadaPor ?? 'alguém'}</small>
              {det.recomendacoes.map((r, i) => <p key={i} style={{ margin: 0, fontSize: '.8rem' }}>👍 <strong>{r.nome}</strong>{r.texto ? `: ${r.texto}` : ''}</p>)}
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button onClick={() => tambem(o.id)}>Eu também recomendo</button>
                <button onClick={() => estante(o.id, 'feito')} disabled={det.obra.minhaColecao === 'feito'}>{FEITO[cat]}</button>
              </div>
              {det.comentarios.map((k) => <div key={k.id} style={{ background: 'var(--leve)', borderRadius: 12, padding: '6px 12px', fontSize: 11 }}><strong>{k.nome}</strong>: {k.texto}{k.meu && <> <button className="sutil" style={{ fontSize: 10 }} onClick={async () => { await chamar(`/descobrir/comentarios/${k.id}`, { method: 'DELETE' }); abrirObra(o.id); carregar(); }}>apagar</button></>}</div>)}
              <div style={{ display: 'flex', gap: 6 }}>
                <input value={texto} maxLength={600} onChange={(e) => setTexto(e.target.value)} placeholder="Escrever comentário..." style={{ margin: 0, padding: '8px 12px', fontSize: 12 }} />
                <button className="sobre" style={{ background: 'var(--lima)' }} onClick={() => comentar(o.id)} disabled={!texto.trim()}>Enviar</button>
              </div>
            </div>
          )}
        </div>
      ))}
      <button className="lima" onClick={() => { setForm(true); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>+ Recomendar</button>
      <Credito cat={cat} />
    </div>
  );
}

const ABREV = (t = '') => t.split(/\s+/).filter((p) => p.length > 2 || /^\d/.test(p)).slice(0, 2).map((p) => p[0].toUpperCase()).join('') || (t[0] || '?').toUpperCase();
const FUNDOS_TILE = ['var(--lavanda)', 'var(--menta)', 'var(--amarelo)', '#dde6f9', 'var(--rosa)'];

function Estante() {
  const { ir, avisar } = React.useContext(NavCtx);
  const [cat, setCat] = React.useState('livros');
  const [dados, setDados] = React.useState(null);
  const [aberto, setAberto] = React.useState({});
  const [adicionando, setAdicionando] = React.useState(false);
  const [viradoId, setViradoId] = React.useState(null);
  // O cartão virado volta sozinho depois de alguns segundos sem ação.
  React.useEffect(() => {
    if (viradoId == null) return undefined;
    const t = setTimeout(() => setViradoId(null), 4500);
    return () => clearTimeout(t);
  }, [viradoId]);
  const carregar = React.useCallback(async () => { const r = await chamar(`/estante/${cat}`); if (r.ok) setDados(r.dados); }, [cat]);
  React.useEffect(() => { setDados(null); carregar(); }, [carregar]);
  React.useEffect(() => {
    window.addEventListener('estante-mudou', carregar);
    return () => window.removeEventListener('estante-mudou', carregar);
  }, [carregar]);
  async function guardar(o, colecao) {
    const r = await chamar('/estante', { method: 'POST', body: { ref: o.ref, colecao } });
    avisar(r.ok ? 'Salvo na sua estante!' : r.dados.erro || 'Erro.');
    if (r.ok) setAdicionando(false); // volta para a lista, sem confirmação extra
    carregar();
  }
  async function mover(i, destino) { await chamar(`/estante/item/${i.id}`, { method: 'PUT', body: { colecao: destino } }); carregar(); }
  async function remover(i) { await chamar(`/estante/item/${i.id}`, { method: 'DELETE' }); avisar('Removido da estante'); carregar(); }
  const tile = (i, k, col) => {
    const virado = viradoId === i.id;
    const botao = { width: '100%', padding: '7px 6px', fontSize: 11, fontWeight: 800, borderRadius: 12, background: 'rgba(255,255,255,.85)', color: '#303044' };
    const atualCol = col.chave;
    return (
      <div key={i.id} style={{ perspective: 900, minHeight: 144 }}>
        <div style={{ position: 'relative', minHeight: 144, height: '100%', transformStyle: 'preserve-3d', transition: 'transform .5s', transform: virado ? 'rotateY(180deg)' : 'none' }}>
          <div role="button" tabIndex={0} onClick={() => setViradoId(i.id)} onKeyDown={(e) => e.key === 'Enter' && setViradoId(i.id)} style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden', background: FUNDOS_TILE[(k + 1) % 5], color: '#303044', borderRadius: 20, padding: 10, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minHeight: 144, height: '100%', cursor: 'pointer' }}>
            <div style={{ height: 56, borderRadius: 16, background: 'rgba(255,255,255,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: '1.1rem' }}>{ABREV(i.titulo)}</div>
            <div style={{ marginTop: 8 }}>
              <div style={{ fontSize: 11, fontWeight: 800, lineHeight: 1.15, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{i.titulo}</div>
              <div style={{ fontSize: 9, opacity: .75, marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{(sufixoObra(i, cat) || '').replace(/^ — /, '')}</div>
            </div>
          </div>
          <div onClick={() => setViradoId(null)} style={{ position: 'absolute', inset: 0, backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden', transform: 'rotateY(180deg)', background: FUNDOS_TILE[(k + 1) % 5], borderRadius: 20, padding: 8, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 6 }}>
            <button style={{ ...botao, outline: atualCol === 'feito' ? '2px solid #303044' : 'none' }} onClick={(e) => { e.stopPropagation(); setViradoId(null); if (atualCol !== 'feito') mover(i, 'feito'); }}>{FEITO[cat]}</button>
            <button style={{ ...botao, outline: atualCol === 'quero' ? '2px solid #303044' : 'none' }} onClick={(e) => { e.stopPropagation(); setViradoId(null); if (atualCol !== 'quero') mover(i, 'quero'); }}>{QUERO[cat]}</button>
            <button style={{ ...botao, background: '#ffe0dd', color: '#9a2f26' }} onClick={(e) => { e.stopPropagation(); setViradoId(null); remover(i); }}>Excluir</button>
          </div>
        </div>
      </div>
    );
  };
  const vazio = (k) => <button key={`v${k}`} onClick={() => setAdicionando(true)} style={{ height: 144, borderRadius: 22, border: '1px dashed var(--linha-forte)', background: 'var(--leve)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><span style={{ width: 32, height: 32, borderRadius: '50%', background: '#fff', color: '#303044', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 1px 2px rgba(0,0,0,.06)' }}>+</span></button>;
  const ano = new Date().getFullYear();
  const titulosCol = { livros: { feito: `Livros que li em ${ano}`, quero: 'Quero ler' }, filmes: { feito: 'Já assisti', quero: 'Quero assistir' }, musicas: { feito: 'Minhas músicas', quero: 'Quero ouvir' } }[cat];
  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}><button className="sobre" style={{ background: 'var(--lima)', fontWeight: 800 }} onClick={() => setAdicionando(!adicionando)}>+ Adicionar</button></div>
      <div className="pill-grupo redondo-total" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
        {[['livros', 'Livros'], ['filmes', 'Filmes e séries'], ['musicas', 'Músicas']].map(([c, n]) => <button key={c} className={cat === c ? 'sel' : ''} style={{ fontSize: 12 }} onClick={() => { setCat(c); setAdicionando(false); setViradoId(null); }}>{n}</button>)}
      </div>
      {adicionando && (
        <div className="cartao g">
          <BuscaObra key={cat} categoria={cat} rotuloAcao={[[FEITO[cat], (o) => guardar(o, 'feito')], [QUERO[cat], (o) => guardar(o, 'quero')], ['♡ Favoritar', async (o) => { const r = await chamar('/estante/favorito', { method: 'POST', body: { ref: o.ref } }); avisar(r.ok ? 'Salvo nos favoritos!' : r.dados.erro || 'Erro.'); carregar(); }]]} />
        </div>
      )}
      {!dados && <div className="esqueleto" style={{ height: 160 }} />}
      {dados && dados.colecoes.map((col, ci) => {
        const aberta = aberto[col.chave] !== false;
        const total = Math.max(3, Math.ceil((col.itens.length + 1) / 3) * 3);
        return (
          <div key={col.chave} style={{ display: 'grid', gap: 10 }}>
            <button className="sobre" onClick={() => setAberto({ ...aberto, [col.chave]: !aberta })} style={{ background: ci === 0 ? 'var(--lavanda)' : 'var(--menta)', borderRadius: 18, padding: '12px 16px', textAlign: 'left', fontWeight: 800, fontSize: '.85rem', width: '100%' }}>{titulosCol[col.chave] || col.nome} <small style={{ color: 'inherit', opacity: .7 }}>({col.itens.length})</small></button>
            {aberta && <div className="grade3" style={{ gap: 10 }}>{col.itens.map((i, k) => tile(i, k + ci, col))}{Array.from({ length: total - col.itens.length }, (_, k) => vazio(k))}</div>}
          </div>
        );
      })}
      {dados && dados.favoritos.length > 0 && (
        <div>
          <h3 style={{ marginBottom: 8 }}>Favoritos ({dados.favoritos.length})</h3>
          {dados.favoritos.map((i) => (
            <div key={i.id} className="pastel c-amarelo linha-entre" style={{ borderRadius: 20, marginBottom: 8, padding: 14 }}>
              <span><strong style={{ fontSize: '.85rem' }}>★ {i.titulo}</strong><small style={{ display: 'block', color: 'inherit', opacity: .75 }}>{(sufixoObra(i, cat) || '').replace(/^ — /, '')}</small></span>
              <button className="sutil" style={{ color: '#303044' }} onClick={async () => { await chamar(`/estante/favorito/${i.id}`, { method: 'DELETE' }); carregar(); }}>Remover</button>
            </div>
          ))}
        </div>
      )}
      <Credito cat={cat} />
    </>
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
  const { usuario } = React.useContext(NavCtx);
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
    if (!id) return setEd({ titulo: '', resumo: '', corpo: '', categoriaId: null, autor: usuario?.nome || '', cor: '#d9e85b', temRefs: false, referencias: '' });
    const r = await chamar('/admin/blog/artigos/' + id);
    if (r.ok) setEd({ ...r.dados.artigo, cor: r.dados.artigo.cor || '#d9e85b', temRefs: (r.dados.artigo.referencias || '').length > 0 });
    setPrevia('');
  }
  async function salvar() {
    setMsg('');
    const body = { titulo: ed.titulo, resumo: ed.resumo || '', corpo: ed.corpo, categoriaId: ed.categoriaId ? Number(ed.categoriaId) : null, autor: ed.autor || '', cor: ed.cor || null, referencias: ed.temRefs ? ed.referencias || '' : '' };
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
          <div style={{ margin: '10px 0' }}>
            <small style={{ fontWeight: 700 }}>Cor de destaque do artigo (aspas, marca-texto e sublinhado)</small>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginTop: 8 }}>
              {CORES_ARTIGO.map((hex) => <button key={hex} type="button" aria-label={`Cor ${hex}`} onClick={() => setEd({ ...ed, cor: hex })} style={{ width: 34, height: 34, padding: 0, borderRadius: '50%', background: hex, border: '1px solid rgba(48,48,68,.15)', outline: ed.cor === hex ? '2.5px solid var(--tinta)' : 'none', outlineOffset: 2 }} />)}
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>outra cor <input type="color" value={ed.cor || '#d9e85b'} onChange={(e) => setEd({ ...ed, cor: e.target.value })} style={{ width: 36, height: 30, padding: 0, border: 0, background: 'none' }} /></label>
            </div>
          </div>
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
            <label title="Frase em destaque com outra cor nas aspas" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12 }}>com outra cor
              <input type="color" defaultValue="#b99af7" style={{ width: 28, height: 24, padding: 0, border: 0, background: 'none' }} onChange={(e) => linha(`>>${e.target.value} `, 'Frase em destaque')} />
            </label>{' '}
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
          <Campo rotulo="Autor do texto (aparece embaixo do título)" value={ed.autor || ''} maxLength={80} onChange={(e) => setEd({ ...ed, autor: e.target.value })} />
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '10px 0' }}>
            <input type="checkbox" checked={!!ed.temRefs} onChange={(e) => setEd({ ...ed, temRefs: e.target.checked })} style={{ width: 'auto', margin: 0 }} />
            Incluir referências bíblicas no fim do texto
          </label>
          {ed.temRefs && (
            <label>Referências (uma por linha, ex.: João 3:16). Cada uma vira um link para uma Bíblia online.
              <textarea style={{ ...estilo.campo, height: 90 }} maxLength={800} value={ed.referencias || ''} onChange={(e) => setEd({ ...ed, referencias: e.target.value })} placeholder={'Provérbios 3:5-6\nSalmos 37:5'} />
            </label>
          )}
          <button style={estilo.botao} onClick={salvar}>Salvar</button>{' '}
          <button onClick={verPrevia}>Prévia</button>{' '}
          {ed.id && ed.status !== 'publicado' && <button onClick={async () => { await salvar(); await acao(`/admin/blog/artigos/${ed.id}/publicar`); setEd({ ...ed, status: 'publicado' }); }}>Publicar</button>}
          {ed.id && ed.status === 'publicado' && <button onClick={async () => { await acao(`/admin/blog/artigos/${ed.id}/despublicar`); setEd({ ...ed, status: 'rascunho' }); }}>Despublicar</button>}{' '}
          {ed.id && <button onClick={async () => { if (confirm('Apagar este artigo?')) { await acao(`/admin/blog/artigos/${ed.id}`, 'DELETE'); setEd(null); } }}>Apagar</button>}{' '}
          <button onClick={() => { setEd(null); setPrevia(''); }}>Fechar</button>
          {msg && <p>{msg}</p>}
          {previa && (
            <>
              <style>{`.previa-blog{--acento:${ed.cor || '#d9e85b'}}.previa-blog aside.destaque{--q:var(--acento);font-family:Fraunces Variable,Georgia,serif;font-size:1.3em;line-height:1.4;font-style:italic;font-weight:600;margin:1.6em 0;padding:1.2em 1.2em 1.4em;background:var(--leve);border-radius:24px;border-left:8px solid var(--q)}.previa-blog mark{background:color-mix(in srgb,var(--acento) 70%,transparent)}.previa-blog img{max-width:100%}`}</style>
              <div className="previa-blog" style={{ borderTop: '1px solid #ddd', fontFamily: 'Plus Jakarta Sans Variable, sans-serif' }} dangerouslySetInnerHTML={{ __html: previa }} />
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
const CORES_ARTIGO = ['#d9e85b', '#b99af7', '#75d6b0', '#ffe49a', '#f4c9d8', '#75d9d2', '#ff9b91', '#303044'];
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
    case 'ajuda': return <svg {...p} strokeWidth="2.1"><circle cx="12" cy="12" r="9" /><path d="M9.5 9.2a2.6 2.6 0 0 1 5 1c0 1.7-2.5 2.2-2.5 3.8" /><circle cx="12" cy="17.3" r=".6" fill="currentColor" /></svg>;
    case 'seta': return <svg {...p} strokeWidth="2.6"><path d="m9 18 6-6-6-6" /></svg>;
    case 'link': return <svg {...p} strokeWidth="2.1"><rect x="9" y="9" width="12" height="12" rx="3" /><path d="M5 15V6a3 3 0 0 1 3-3h9" /></svg>;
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
        <button className="redondo avatar" style={{ background: usuario?.cor || corDoAvatar(usuario?.nome) }} onClick={() => ir('perfil')} aria-label="Configurações">{(usuario?.nome || '?').trim()[0]?.toUpperCase()}</button>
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
function Calendario({ selecionavel, selecionado, aoEscolher, versao, compacto, editavel, aoEditar }) {
  const { avisar } = React.useContext(NavCtx);
  const [manuais, setManuais] = React.useState(new Set());
  const hoje = hojeIso();
  const [ref, setRef] = React.useState(() => { const [a, m] = hoje.split('-'); return { a: Number(a), m: Number(m) }; });
  const [lidos, setLidos] = React.useState(new Set());
  React.useEffect(() => {
    chamar(`/leituras/dias?mes=${ref.a}-${String(ref.m).padStart(2, '0')}`).then((r) => { if (r.ok) { setLidos(new Set(r.dados.dias)); setManuais(new Set(r.dados.manuais)); } });
  }, [ref, versao]);
  async function alternarDia(iso) {
    if (lidos.has(iso)) {
      // Antes de apagar, avisa o que está ligado a esse dia.
      let itens = [];
      { const d = await chamar(`/leituras/dia/${iso}`); if (d.ok) itens = d.dados.itens; }
      const texto = itens.length
        ? `Tem certeza que deseja deletar o dia ${brDeIso(iso)}? Se você apagar, vai eliminar a leitura de ${itens.join('; ')} ligada a esse dia.`
        : `Tem certeza que deseja desmarcar o dia ${brDeIso(iso)}?`;
      if (!window.confirm(texto)) return;
      const r = await chamar(`/leituras/dia/${iso}?tudo=1`, { method: 'DELETE' });
      if (!r.ok) return avisar(r.dados.erro || 'Não foi possível apagar.');
    } else {
      const r = await chamar('/leituras', { method: 'POST', body: { data: iso } });
      if (!r.ok) return avisar(r.dados.erro || 'Não foi possível alterar.');
    }
    aoEditar?.();
  }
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
            <button key={iso} className={`dia ${lido ? 'lido' : ''}`} disabled={(!selecionavel && !editavel) || futuro} onClick={() => (editavel ? alternarDia(iso) : aoEscolher?.(iso))}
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

/* ---------- Tela "Eu": cartões reordenáveis e compartilháveis ---------- */

const PALETAS_STORY = [
  ['#e9dfff', '#d4f3e5', '#d9e85b'],
  ['#f6cbd9', '#e9dfff', '#ffe49a'],
  ['#d3dffa', '#d4f3e5', '#e9dfff'],
  ['#ffe49a', '#f6cbd9', '#d9e85b'],
  ['#75d9d2', '#e9dfff', '#f6cbd9'],
];
const ORDEM_PADRAO = ['missoes', 'favoritos', 'biblia', 'rank-frequencia', 'rank-livros'];
const ROTULO_FAV = { livros: 'Livro', musicas: 'Música', filmes: 'Vale a pena ver' };

function carregarImagem(src) {
  return new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
}

/** Arte vertical 9:16 para Stories, desenhada no próprio aparelho. `blocos` descreve o conteúdo. */
async function gerarStory(blocos, paleta) {
  try { await Promise.all([document.fonts.load("800 40px 'Plus Jakarta Sans Variable'"), document.fonts.load("700 40px 'Plus Jakarta Sans Variable'")]); } catch { /* usa a fonte padrão */ }
  const FAM = "'Plus Jakarta Sans Variable', 'Plus Jakarta Sans', system-ui, sans-serif";
  const imagens = {};
  await Promise.all(blocos.filter((b) => b.tipo === 'badges').flatMap((b) => b.itens).map(async (it) => { imagens[it] = await carregarImagem(`/badges/${it}.webp`); }));
  const c = document.createElement('canvas');
  c.width = 1080; c.height = 1920;
  const g = c.getContext('2d');
  const [c1, c2, c3] = paleta;
  const fundo = g.createLinearGradient(0, 0, 1080, 1920);
  fundo.addColorStop(0, c1); fundo.addColorStop(0.52, c2); fundo.addColorStop(1, c3);
  g.fillStyle = fundo; g.fillRect(0, 0, 1080, 1920);
  // formas suaves ao fundo
  g.fillStyle = 'rgba(255,255,255,.32)'; g.beginPath(); g.arc(960, 430, 300, 0, 7); g.fill();
  g.fillStyle = 'rgba(255,255,255,.22)'; g.beginPath(); g.arc(80, 1480, 340, 0, 7); g.fill();
  g.strokeStyle = 'rgba(48,48,68,.07)'; g.lineWidth = 3; g.beginPath(); g.arc(200, 330, 150, 0, 7); g.stroke(); g.beginPath(); g.arc(900, 1300, 110, 0, 7); g.stroke();

  // logo no topo
  g.font = `700 46px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
  const lw = g.measureText('Eu escrevi').width + g.measureText('.').width + 90;
  g.fillStyle = '#303044'; g.beginPath(); g.roundRect((1080 - lw) / 2, 110, lw, 100, 50); g.fill();
  g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText('Eu escrevi', (1080 - lw) / 2 + 45, 176);
  g.fillStyle = '#d9e85b'; g.fillText('.', (1080 - lw) / 2 + 45 + g.measureText('Eu escrevi').width, 176);

  const X = 90, L = 900, PAD = 52;
  const quebrar = (texto, fonte, larg) => {
    g.font = fonte;
    const linhas = []; let atual = '';
    for (const p of String(texto).split(/\s+/)) {
      const t = atual ? `${atual} ${p}` : p;
      if (g.measureText(t).width > larg && atual) { linhas.push(atual); atual = p; } else atual = t;
    }
    if (atual) linhas.push(atual);
    return linhas;
  };
  const painel = (y, h, desenhar) => {
    if (!desenhar) return;
    g.fillStyle = 'rgba(255,255,255,.84)'; g.beginPath(); g.roundRect(X, y, L, h, 56); g.fill();
  };
  // Cada bloco devolve sua altura; com desenhar=false só mede.
  function bloco(b, y, desenhar) {
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    if (b.tipo === 'titulo') {
      const ls = quebrar(b.texto, `800 70px ${FAM}`, L);
      if (desenhar) { g.fillStyle = '#303044'; g.font = `800 70px ${FAM}`; g.textAlign = 'center'; ls.forEach((l, i) => g.fillText(l, 540, y + 64 + i * 84)); g.textAlign = 'left'; }
      return ls.length * 84 + 10;
    }
    if (b.tipo === 'frase') {
      let h = PAD * 2 - 14; const partes = b.partes.map((p) => { const f = `${p.peso || 800} ${p.tam || 54}px ${FAM}`; const ls = quebrar(p.t, f, L - PAD * 2); h += ls.length * Math.round((p.tam || 54) * 1.3); return { ...p, f, ls }; });
      painel(y, h, desenhar);
      if (desenhar) { let yy = y + PAD; partes.forEach((p) => { g.font = p.f; g.fillStyle = '#303044'; g.globalAlpha = p.a ?? 1; p.ls.forEach((l) => { yy += Math.round((p.tam || 54) * 1.3); g.fillText(l, X + PAD, yy - 12); }); g.globalAlpha = 1; }); }
      return h;
    }
    if (b.tipo === 'lista') {
      const h = PAD * 2 - 10 + (b.titulo ? 70 : 0) + b.itens.length * 100;
      painel(y, h, desenhar);
      if (desenhar) {
        let yy = y + PAD;
        if (b.titulo) { g.font = `700 40px ${FAM}`; g.fillStyle = '#303044'; g.globalAlpha = .7; g.fillText(b.titulo, X + PAD, yy + 40); g.globalAlpha = 1; yy += 70; }
        b.itens.forEach((it) => {
          if (it.eu) { g.fillStyle = '#d9e85b'; g.beginPath(); g.roundRect(X + 22, yy - 4, L - 44, 92, 30); g.fill(); }
          g.fillStyle = '#303044'; g.font = `${it.eu ? 800 : 700} 44px ${FAM}`;
          g.textAlign = 'right'; g.fillText(it.valor, X + L - PAD + 10, yy + 62); const vw = g.measureText(it.valor).width;
          g.textAlign = 'left'; let t = it.rotulo; while (g.measureText(t).width > L - PAD * 2 - vw - 20 && t.length > 3) t = t.slice(0, -2); if (t !== it.rotulo) t += '…';
          g.fillText(t, X + PAD - 8, yy + 62);
          yy += 100;
        });
      }
      return h;
    }
    if (b.tipo === 'favoritos') {
      const grupos = b.grupos.map((gr) => ({ ...gr, ls: gr.titulos.flatMap((t) => quebrar(t, `700 44px ${FAM}`, L - PAD * 2)) }));
      let h = PAD * 2 - 10 + 70 + grupos.reduce((s, gr) => s + 60 + gr.ls.length * 58 + 16, 0);
      painel(y, h, desenhar);
      if (desenhar) {
        let yy = y + PAD;
        g.font = `700 40px ${FAM}`; g.fillStyle = '#303044'; g.globalAlpha = .7; g.fillText(b.titulo, X + PAD, yy + 40); g.globalAlpha = 1; yy += 76;
        grupos.forEach((gr) => {
          g.font = `800 38px ${FAM}`; g.fillStyle = '#7a5fc0'; g.fillText(`${gr.rotulo}:`, X + PAD, yy + 34); yy += 60;
          g.font = `700 44px ${FAM}`; g.fillStyle = '#303044'; gr.ls.forEach((l) => { g.fillText(l, X + PAD, yy + 36); yy += 58; }); yy += 16;
        });
      }
      return h;
    }
    if (b.tipo === 'badges') {
      const h = PAD * 2 - 10 + 70 + 170;
      painel(y, h, desenhar);
      if (desenhar) {
        g.font = `700 40px ${FAM}`; g.fillStyle = '#303044'; g.globalAlpha = .7; g.fillText(b.titulo, X + PAD, y + PAD + 40); g.globalAlpha = 1;
        const tam = 130, gap = 16, n = Math.min(b.itens.length, 6);
        let x0 = X + (L - (n * tam + (n - 1) * gap)) / 2;
        b.itens.slice(0, 6).forEach((it) => {
          const img = imagens[it];
          g.save(); g.beginPath(); g.arc(x0 + tam / 2, y + PAD + 70 + 75, tam / 2, 0, 7); g.clip();
          if (img) g.drawImage(img, x0, y + PAD + 70 + 10, tam, tam); else { g.fillStyle = '#e9dfff'; g.fill(); }
          g.restore(); x0 += tam + gap;
        });
      }
      return h;
    }
    return 0;
  }
  const GAP = 36;
  const alturas = blocos.map((b) => bloco(b, 0, false));
  const total = alturas.reduce((s, h) => s + h, 0) + GAP * (blocos.length - 1);
  // Se o conteúdo não cabe entre o logo e o rodapé, reduz tudo proporcionalmente.
  const esc = Math.min(1, 1480 / total);
  g.save();
  if (esc < 1) { g.translate(540, 300); g.scale(esc, esc); g.translate(-540, -300); }
  let y = esc < 1 ? 300 : Math.max(300, 300 + (1480 - total) / 2);
  blocos.forEach((b, i) => { bloco(b, y, true); y += alturas[i] + GAP; });
  g.restore();

  // nome do site, discreto, no meio embaixo
  g.textAlign = 'center'; g.font = `600 34px ${FAM}`; g.fillStyle = '#303044'; g.globalAlpha = .5; g.fillText('euescrevi.com', 540, 1840); g.globalAlpha = 1;
  return new Promise((res) => c.toBlob(res, 'image/png'));
}

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const unid = (v, u) => (u === 'dias' && Number(v) === 1 ? 'dia' : u === '%' ? '%' : u);

/** Transforma os cartões escolhidos em blocos da arte. */
function blocosDoStory(sel, D) {
  const { resumo, favs, con, biblia, rankRows, todasChaves } = D;
  const tudo = todasChaves.length > 2 && todasChaves.every((k) => sel.includes(k));
  const hoje = new Date();
  const out = [];
  const tem = (k) => sel.includes(k);
  if (tudo) out.push({ tipo: 'titulo', texto: `Eu em ${MESES[hoje.getMonth()]} de ${hoje.getFullYear()}:` });
  const frases = [];
  if (tem('dias')) frases.push({ t: resumo.diasLidos === 1 ? 'Comecei a ler a Bíblia hoje.' : `Estou há ${resumo.diasLidos} dias lendo a Bíblia.` });
  if (tem('capitulos')) {
    const n = tudo || resumo.capitulosMes > 0 ? resumo.capitulosMes : resumo.capitulosLidos;
    frases.push({ t: tudo ? `Eu li ${plural(resumo.capitulosLidos, 'capítulo', 'capítulos')} até agora.` : resumo.capitulosMes > 0 ? `Eu li ${plural(n, 'capítulo', 'capítulos')} da Bíblia este mês.` : `Eu li ${plural(n, 'capítulo', 'capítulos')} da Bíblia até agora.` });
  }
  if (tem('biblia') && biblia?.participando && biblia.meu) frases.push({ t: `Já li ${plural(biblia.meu.lidos, 'capítulo', 'capítulos')} na Bíblia em ${biblia.ano} (${biblia.meu.percentual}%).` });
  if (frases.length) out.push({ tipo: 'frase', partes: frases.map((f, i) => ({ t: f.t, tam: 56, peso: 800 })) });
  if (tem('missoes')) {
    const ganhas = (con?.badges || []).filter((b) => b.conquistada);
    const melhor = CATEGORIAS_BADGE.map(([cat]) => ganhas.filter((b) => b.categoria === cat).sort((a, b) => b.marco - a.marco)[0]).filter(Boolean);
    if (melhor.length) out.push({ tipo: 'badges', titulo: 'Minhas conquistas', itens: melhor.map((b) => `${b.categoria}-${b.marco}`) });
    else out.push({ tipo: 'frase', partes: [{ t: 'Estou começando minhas missões de cuidado com o coração.', tam: 50 }] });
  }
  const rows = rankRows.filter((r) => tem(r.chave) && r.pos);
  if (rows.length === 1 && !tudo) {
    const r = rows[0];
    out.push({ tipo: 'frase', partes: [{ t: `Eu estou em ${r.pos}º lugar no`, tam: 44, peso: 700, a: .75 }, { t: r.nome, tam: 62, peso: 800 }] });
    if (r.podio?.length) out.push({ tipo: 'lista', itens: r.podio.slice(0, 4).map((p) => ({ rotulo: `${p.posicao}º ${p.nome}`, valor: p.valor != null ? `${p.valor} ${r.unidade}` : '', eu: p.eu })) });
  } else if (rows.length >= 1) {
    out.push({ tipo: 'lista', titulo: tudo ? 'Meu desempenho:' : 'Meu desempenho', itens: rows.map((r) => ({ rotulo: r.nome, valor: `${r.pos}º lugar`, eu: false })) });
  }
  if (tem('favoritos')) {
    const grupos = ['livros', 'musicas', 'filmes'].filter((c) => favs[c]?.length).map((c) => ({ rotulo: ROTULO_FAV[c], titulos: favs[c].slice(0, 3).map((f) => f.titulo) }));
    if (grupos.length) out.push({ tipo: 'favoritos', titulo: 'Confira meus favoritos do mês:', grupos });
  }
  return out;
}

function StoryModal({ sel, dados, blocos: prontos, fechar }) {
  const { avisar } = React.useContext(NavCtx);
  const [paleta, setPaleta] = React.useState(() => (Math.floor(Date.now() / 86400000) + (sel?.length ?? 3)) % PALETAS_STORY.length);
  const [blob, setBlob] = React.useState(null);
  const [url, setUrl] = React.useState('');
  const blocos = React.useMemo(() => prontos || blocosDoStory(sel, dados), [prontos, sel, dados]);
  React.useEffect(() => {
    let vivo = true;
    setBlob(null);
    gerarStory(blocos, PALETAS_STORY[paleta]).then((b) => { if (!vivo) return; setBlob(b); setUrl((antiga) => { if (antiga) URL.revokeObjectURL(antiga); return URL.createObjectURL(b); }); });
    return () => { vivo = false; };
  }, [blocos, paleta]);
  async function compartilhar() {
    if (!blob) return;
    const arquivo = new File([blob], 'eu-escrevi-story.png', { type: 'image/png' });
    try {
      if (navigator.canShare?.({ files: [arquivo] })) await navigator.share({ files: [arquivo] });
      else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = 'eu-escrevi-story.png'; a.click();
        avisar('Arte vertical salva para compartilhar!');
      }
    } catch { /* a pessoa cancelou */ }
    fechar();
  }
  return (
    <div className="modal-fundo" onClick={fechar}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxHeight: '92vh', overflowY: 'auto' }}>
        <div className="linha-entre" style={{ marginBottom: 12 }}>
          <small style={{ fontWeight: 800, letterSpacing: '.05em', textTransform: 'uppercase' }}>Pronto para Stories (9:16)</small>
          <button className="redondo" onClick={fechar} aria-label="Fechar">✕</button>
        </div>
        {url ? <img src={url} alt="Prévia da arte para Stories" style={{ width: '100%', maxWidth: 300, display: 'block', margin: '0 auto', borderRadius: 24, boxShadow: '0 14px 30px -14px rgba(48,48,68,.4)' }} /> : <div className="esqueleto" style={{ height: 420, maxWidth: 300, margin: '0 auto', borderRadius: 24 }} />}
        <button className="sutil" style={{ display: 'block', margin: '10px auto 0' }} onClick={() => setPaleta((paleta + 1) % PALETAS_STORY.length)}>Trocar as cores</button>
        <button className="lima" style={{ marginTop: 10 }} onClick={compartilhar} disabled={!blob}>Baixar / Compartilhar</button>
      </div>
    </div>
  );
}

/** Um toque abre ou fecha; dois toques levam para a página do assunto. */
function useCliques(simples, duplo) {
  const t = React.useRef(null);
  React.useEffect(() => () => clearTimeout(t.current), []);
  return () => {
    if (t.current) { clearTimeout(t.current); t.current = null; duplo(); } else t.current = setTimeout(() => { t.current = null; simples(); }, 260);
  };
}

function CartaoEu({ chave, cor, titulo, sub, direita, aoEntrar, modo, marcado, alternarMarca, mover, primeiro, ultimo, children, naoSelecionavel }) {
  const [aberto, setAberto] = React.useState(false);
  // Primeiro toque abre o cartão; o segundo (com ele aberto) leva para a página. Sem página, o toque recolhe.
  const clicar = () => {
    if (!aberto) return setAberto(true);
    setAberto(false);
    aoEntrar?.();
  };
  const comModo = modo === 'compartilhar' ? !naoSelecionavel : modo === 'ordenar';
  return (
    <div className="pastel g" style={{ background: cor, position: 'relative', padding: 0, boxShadow: '0 12px 26px -16px rgba(48,48,68,.2)' }}>
      <div role="button" tabIndex={0} className="linha-entre" onClick={clicar} onKeyDown={(e) => e.key === 'Enter' && clicar()} style={{ padding: '17px 18px', cursor: 'pointer', userSelect: 'none', paddingRight: comModo ? 64 : 18, gap: 10 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '.95rem', fontWeight: 800, lineHeight: 1.25 }}>{titulo}</div>
          {sub && <div style={{ fontSize: 11.5, fontWeight: 600, opacity: .7, marginTop: 2 }}>{sub}</div>}
        </div>
        {direita}
      </div>
      {aberto && <div style={{ padding: '0 18px 16px' }}>{children}{aoEntrar && <div style={{ fontSize: 11, opacity: .6, marginTop: 10 }}>Toque no título de novo para abrir a página.</div>}</div>}
      {modo === 'compartilhar' && !naoSelecionavel && (
        <span role="button" aria-label={marcado ? 'Tirar da arte' : 'Incluir na arte'} onClick={alternarMarca} style={{ position: 'absolute', top: 14, right: 14, width: 28, height: 28, borderRadius: '50%', background: marcado ? 'var(--lima)' : '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: '.85rem', cursor: 'pointer', boxShadow: '0 1px 3px rgba(0,0,0,.15)' }}>{marcado ? '✓' : '+'}</span>
      )}
      {modo === 'ordenar' && (
        <span style={{ position: 'absolute', top: 10, right: 10, display: 'flex', gap: 4 }}>
          <button aria-label="Subir" disabled={primeiro} onClick={() => mover(-1)} style={{ width: 26, height: 26, borderRadius: '50%', background: '#fff', color: '#303044', padding: 0, opacity: primeiro ? .35 : 1 }}>▲</button>
          <button aria-label="Descer" disabled={ultimo} onClick={() => mover(1)} style={{ width: 26, height: 26, borderRadius: '50%', background: '#fff', color: '#303044', padding: 0, opacity: ultimo ? .35 : 1 }}>▼</button>
        </span>
      )}
    </div>
  );
}

function Leitura({ usuario, irLog, ativa }) {
  const { ir, avisar } = React.useContext(NavCtx);
  const [resumo, setResumo] = React.useState(null);
  const [dias, setDias] = React.useState([]);
  const [falhou, setFalhou] = React.useState(false);
  const [mes, setMes] = React.useState(false);
  const [editandoCal, setEditandoCal] = React.useState(false);
  const [editar, setEditar] = React.useState(null); // null | 'dias' | 'capitulos'
  React.useEffect(() => { if (!ativa) { setEditar(null); setEditandoCal(false); } }, [ativa]);
  const [modo, setModo] = React.useState(null); // null | 'compartilhar' | 'ordenar'
  const [escolhidos, setEscolhidos] = React.useState(['dias', 'capitulos']);
  const [story, setStory] = React.useState(false);
  const [versao, setVersao] = React.useState(0);
  const [favs, setFavs] = React.useState({ livros: [], musicas: [], filmes: [] });
  const [filtroFav, setFiltroFav] = React.useState('todas');
  const [con, setCon] = React.useState(null);
  const [biblia, setBiblia] = React.useState(null);
  const [clubes, setClubes] = React.useState([]);
  const [periodos, setPeriodos] = React.useState({ frequencia: 'semana', livros: 'semana' });
  const [rk, setRk] = React.useState({});
  const [opt, setOpt] = React.useState(null);
  const chaveOrdem = `ordemEu:${usuario.username || usuario.nome}`;
  const [ordemSalva, setOrdemSalva] = React.useState(() => { try { return JSON.parse(localStorage.getItem(chaveOrdem)) || []; } catch { return []; } });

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
    // o resto dos cartões carrega em paralelo, sem travar a tela
    Promise.all(['livros', 'filmes', 'musicas'].map((c) => chamar(`/estante/${c}`))).then(([l, f, m]) => setFavs({ livros: l.ok ? l.dados.favoritos : [], filmes: f.ok ? f.dados.favoritos : [], musicas: m.ok ? m.dados.favoritos : [] }));
    chamar('/missoes/conquistas').then((r) => r.ok && setCon(r.dados));
    chamar('/clubes/biblia-em-1-ano').then((r) => r.ok && setBiblia(r.dados));
    chamar('/rankings/participacao').then((r) => r.ok && setOpt(r.dados));
    chamar('/clubes/meus').then(async (r) => {
      if (!r.ok) return;
      const lista = await Promise.all(r.dados.ativos.map(async (c) => { const d = await chamar('/clubes/' + c.id); return { ...c, ranking: d.ok ? d.dados.ranking : [] }; }));
      setClubes(lista);
    });
  }, []);
  React.useEffect(() => { carregar(); }, [carregar]);
  React.useEffect(() => {
    window.addEventListener('leitura-registrada', carregar);
    return () => window.removeEventListener('leitura-registrada', carregar);
  }, [carregar]);
  React.useEffect(() => {
    ['frequencia', 'livros'].forEach((t) => chamar(`/rankings/${t}?periodo=${periodos[t]}`).then((r) => setRk((x) => ({ ...x, [t]: r.ok ? r.dados : null }))));
  }, [periodos, versao]);

  async function euLi() {
    const r = await chamar('/leituras', { method: 'POST', body: { data: hojeIso() } });
    if (!r.ok) return avisar(r.dados.erro || 'Não foi possível marcar o dia.');
    avisar('Dia marcado como lido! Constância atualizada.');
    window.dispatchEvent(new Event('leitura-registrada'));
  }
  async function mudarParticipacao(campo, valor) {
    const novo = { ...opt, [campo]: valor };
    setOpt(novo);
    await chamar('/rankings/participacao', { method: 'PUT', body: novo });
  }
  const abrirClube = (id) => window.dispatchEvent(new CustomEvent('abrir-link', { detail: `/clubes/${id}` }));

  if (falhou) return <ErroCarregar tentar={carregar} />;
  if (!resumo) return <Esqueleto />;

  const lidoSet = new Set(dias);
  const hoje = new Date();
  const ini = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - ((hoje.getDay() + 6) % 7));
  const semana = Array.from({ length: 7 }, (_, i) => new Date(ini.getFullYear(), ini.getMonth(), ini.getDate() + i));
  const celebrados = semana.filter((d) => lidoSet.has(isoDe(d))).length;
  const favTotal = favs.livros.length + favs.musicas.length + favs.filmes.length;
  const marcaSimples = (k) => (modo === 'compartilhar' ? (
    <span role="button" aria-label="Incluir na arte" onClick={(e) => { e.stopPropagation(); alternar(k); }} style={{ position: 'absolute', top: 10, right: 10, width: 26, height: 26, borderRadius: '50%', background: escolhidos.includes(k) ? 'var(--lima)' : '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: '.8rem', cursor: 'pointer' }}>{escolhidos.includes(k) ? '✓' : '+'}</span>
  ) : null);
  const alternar = (k) => setEscolhidos((e) => (e.includes(k) ? e.filter((x) => x !== k) : [...e, k]));

  // ordem dos cartões
  const idsClubes = clubes.map((c) => `clube-${c.id}`);
  const padrao = [...ORDEM_PADRAO, ...idsClubes];
  const ordem = [...ordemSalva.filter((i) => padrao.includes(i)), ...padrao.filter((i) => !ordemSalva.includes(i))]
    .filter((i) => i !== 'favoritos' || true);
  function mover(id, d) {
    const i = ordem.indexOf(id), j = i + d;
    if (j < 0 || j >= ordem.length) return;
    const nova = [...ordem]; [nova[i], nova[j]] = [nova[j], nova[i]];
    setOrdemSalva(nova);
    try { localStorage.setItem(chaveOrdem, JSON.stringify(nova)); } catch { /* sem armazenamento */ }
  }

  const ganhas = (con?.badges || []).filter((b) => b.conquistada);
  const melhores = CATEGORIAS_BADGE.map(([cat]) => ganhas.filter((b) => b.categoria === cat).sort((a, b) => b.marco - a.marco)[0]).filter(Boolean);
  const posDe = (lista) => lista?.find((x) => x.eu)?.posicao ?? null;
  const rankInfo = {
    'rank-frequencia': { nome: 'Ranking global de Frequência', unidade: 'dias', t: 'frequencia', cor: '#e8f6ef' },
    'rank-livros': { nome: 'Ranking global de Livros', unidade: 'cap.', t: 'livros', cor: '#ffd9c4' },
  };
  const rankRows = [
    ...Object.entries(rankInfo).map(([chave, r]) => { const d = rk[r.t]; return { chave, nome: r.nome, unidade: r.unidade, pos: d?.minhaPosicao?.posicao ?? d?.podio?.find((x) => x.eu)?.posicao ?? null, podio: d?.podio }; }),
    ...clubes.map((c) => ({ chave: `clube-${c.id}`, nome: c.nome, unidade: c.tipo === 'frequencia' ? 'dias' : 'cap.', pos: posDe(c.ranking), podio: c.ranking.slice(0, 4) })),
  ];
  const todasChaves = ['dias', 'capitulos', 'missoes', ...(favTotal ? ['favoritos'] : []), ...(biblia?.participando ? ['biblia'] : []), ...rankRows.map((r) => r.chave)];
  const dadosStory = { resumo, favs, con, biblia, rankRows, todasChaves };

  function cartaoRanking(id) {
    const r = rankInfo[id];
    const d = rk[r.t];
    const pos = rankRows.find((x) => x.chave === id)?.pos;
    const participa = opt ? opt[r.t] : true;
    return (
      <CartaoEu key={id} chave={id} cor={r.cor} titulo={r.nome} sub={participa ? (pos ? `Você está em ${pos}º lugar` : 'Sem posição ainda') : 'Você não participa deste ranking'} aoEntrar={participa ? () => ir(`ranking/${r.t}/eu`) : undefined}
        modo={modo} marcado={escolhidos.includes(id)} alternarMarca={() => alternar(id)} mover={(dd) => mover(id, dd)} primeiro={ordem[0] === id} ultimo={ordem[ordem.length - 1] === id}>
        {!participa ? (
          opt && <button className="escuro" style={{ marginTop: 2 }} onClick={() => mudarParticipacao(r.t, true)}>Participar deste ranking</button>
        ) : (
          <>
            <div className="pill-grupo" style={{ gridTemplateColumns: 'repeat(2, 1fr)', marginBottom: 10 }}>
              {Object.entries(ROTULO_PERIODO).filter(([k]) => k !== 'ano').map(([k, n]) => <button key={k} className={periodos[r.t] === k ? 'sel' : ''} onClick={() => setPeriodos({ ...periodos, [r.t]: k })}>{n}</button>)}
            </div>
            {d && !d.oculto && (
              <>
                <small>{brDeIso(d.inicio)} a {brDeIso(d.fim)} · Meu total: <b>{d.meuValor}</b></small>
                <div style={{ marginTop: 8 }}>
                  {d.podio.length === 0 && <p>Ninguém no ranking neste período ainda.</p>}
                  {d.podio.map((x) => <div key={x.username} className="linha-entre" style={{ fontSize: '.75rem', fontWeight: 700, padding: '4px 0' }}><span>{x.posicao}º {x.nome}{x.eu ? ' (Você)' : ''}</span><span>{x.valor} {unid(x.valor, r.unidade)}</span></div>)}
                  {d.minhaPosicao && d.minhaPosicao.posicao > 3 && <div className="linha-entre" style={{ fontSize: '.75rem', fontWeight: 800 }}><span>{d.minhaPosicao.posicao}º Você</span><span>{d.minhaPosicao.valor} {unid(d.minhaPosicao.valor, r.unidade)}</span></div>}
                </div>
              </>
            )}
          </>
        )}
      </CartaoEu>
    );
  }

  function cartao(id) {
    const comum = { key: id, chave: id, modo, marcado: escolhidos.includes(id), alternarMarca: () => alternar(id), mover: (dd) => mover(id, dd), primeiro: ordem[0] === id, ultimo: ordem[ordem.length - 1] === id };
    if (id === 'missoes') {
      return (
        <CartaoEu {...comum} cor="var(--turquesa)" titulo="Missões" aoEntrar={() => ir('missoes')}>
          {melhores.length > 0 ? (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{melhores.map((b) => <img key={b.categoria} title={b.categoria} src={`/badges/${b.categoria}-${b.marco}.webp`} alt={`Conquista ${b.categoria}`} style={{ width: 44, height: 44, borderRadius: '50%', boxShadow: '0 2px 6px rgba(0,0,0,.15)' }} />)}</div>
          ) : <small style={{ color: 'inherit', opacity: .75 }}>Ainda sem conquistas. Que tal sortear sua primeira missão?</small>}
        </CartaoEu>
      );
    }
    if (id === 'favoritos') {
      const lista = filtroFav === 'todas' ? [...favs.livros.map((f) => ({ ...f, cat: 'livros' })), ...favs.musicas.map((f) => ({ ...f, cat: 'musicas' })), ...favs.filmes.map((f) => ({ ...f, cat: 'filmes' }))] : favs[filtroFav].map((f) => ({ ...f, cat: filtroFav }));
      return (
        <CartaoEu {...comum} naoSelecionavel={favTotal === 0} cor="var(--amarelo)" titulo="★ Meus favoritos" aoEntrar={() => ir('descobrir')}>
          {favTotal === 0 ? (
            <div><p style={{ fontSize: '.85rem', fontWeight: 600 }}>Nada aqui ainda. Adicionar?</p><button className="escuro" style={{ marginTop: 8 }} onClick={() => ir('descobrir')}>Ir para Descobrir</button></div>
          ) : (
            <>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
                {[['todas', 'Todas'], ['livros', 'Livros'], ['musicas', 'Músicas'], ['filmes', 'Vale a pena ver']].map(([k, n]) => <button key={k} onClick={() => setFiltroFav(k)} style={{ borderRadius: 999, padding: '6px 12px', fontSize: 11.5, fontWeight: 700, background: filtroFav === k ? '#303044' : 'rgba(255,255,255,.55)', color: filtroFav === k ? '#fff' : '#303044' }}>{n}</button>)}
              </div>
              <div style={{ display: 'grid', gap: 8 }}>
                {lista.length === 0 && <small>Nada nesta categoria.</small>}
                {lista.map((f) => <div key={`${f.cat}${f.id}`} style={{ background: 'rgba(255,255,255,.75)', borderRadius: 16, padding: '10px 14px' }}><div style={{ fontSize: '.8rem', fontWeight: 800 }}>{f.titulo}</div><small style={{ opacity: .7 }}>{ROTULO_FAV[f.cat]}{f.autor ? ` · ${f.autor}` : f.ano ? ` · ${f.ano}` : ''}</small></div>)}
              </div>
            </>
          )}
        </CartaoEu>
      );
    }
    if (id === 'biblia') {
      const ano = biblia?.ano ?? new Date().getFullYear();
      const part = biblia?.participando;
      const concl = resumo.temporadaAtual?.concluidos?.length ?? 0;
      const pct = part ? biblia.meu.percentual : 0;
      return (
        <CartaoEu {...comum} naoSelecionavel={!part} cor="var(--lavanda)" titulo={`Bíblia em ${ano}`} sub={!biblia ? ' ' : part ? '' : 'Você ainda não participa'} aoEntrar={part ? () => abrirClube('ano') : undefined}
          direita={part && (
            <span className="barra-progresso" style={{ width: 96, height: 24, flex: 'none' }}>
              <span className="preenche" style={{ width: `${Math.max(pct, 14)}%` }} />
              <span className="rotulo">{pct}%</span>
            </span>
          )}>
          {part ? (
            <div>
              <div className="barra-progresso" style={{ height: 14 }}><span className="preenche" style={{ width: `${pct}%` }} /></div>
              <div style={{ fontSize: '.8rem', fontWeight: 700, marginTop: 10, lineHeight: 1.7 }}>{plural(biblia.meu.lidos, 'capítulo lido', 'capítulos lidos')} de {biblia.meu.total}<br />{plural(concl, 'livro lido', 'livros lidos')}</div>
            </div>
          ) : (
            <div><p style={{ fontSize: '.85rem', fontWeight: 600 }}>Quer participar do clube Bíblia em {ano}?</p><button className="escuro" style={{ marginTop: 8 }} onClick={async () => { await chamar('/clubes/biblia-em-1-ano/participar', { method: 'POST' }); avisar('Bem-vinda ao clube!'); abrirClube('ano'); carregar(); }}>Quero participar</button></div>
          )}
        </CartaoEu>
      );
    }
    if (id === 'rank-frequencia' || id === 'rank-livros') return cartaoRanking(id);
    const c = clubes.find((x) => `clube-${x.id}` === id);
    if (!c) return null;
    const pos = posDe(c.ranking);
    return (
      <CartaoEu {...comum} cor={c.cor || COR_CLUBE[c.id % COR_CLUBE.length]} titulo={c.nome} sub={pos ? `Você está em ${pos}º lugar` : 'Sem posição ainda'} aoEntrar={() => abrirClube(c.id)}>
        {c.ranking.length === 0 ? <small>Ninguém no ranking ainda.</small> : c.ranking.slice(0, 5).map((x) => <div key={x.username} className="linha-entre" style={{ fontSize: '.75rem', fontWeight: 700, padding: '4px 0' }}><span>{x.posicao}º {x.nome}{x.eu ? ' (Você)' : ''}</span><span>{x.valor} {unid(x.valor, c.tipo === 'frequencia' ? 'dias' : 'cap.')}</span></div>)}
      </CartaoEu>
    );
  }

  return (
    <>
      <div className="linha-entre" style={{ alignItems: 'flex-start' }}>
        <div><h1>Oi, {usuario.nome.split(' ')[0]}!</h1><small style={{ fontWeight: 500 }}>Eu · Diário</small></div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="redondo" onClick={() => setModo(modo === 'ordenar' ? null : 'ordenar')} aria-label="Reorganizar cartões" style={modo === 'ordenar' ? { background: 'var(--lima)', color: '#303044' } : undefined}>⇅</button>
          <button className="redondo" onClick={() => setModo(modo === 'compartilhar' ? null : 'compartilhar')} aria-label="Compartilhar" style={modo === 'compartilhar' ? { background: 'var(--lima)', color: '#303044' } : undefined}><Icone nome="compartilhar" tam={17} traco={2.1} /></button>
        </div>
      </div>
      {modo === 'compartilhar' && (
        <div className="sobre linha-entre" style={{ background: 'var(--lavanda)', borderRadius: 16, padding: 14 }}>
          <span style={{ fontSize: '.75rem', fontWeight: 700 }}>Toque nos + dos cartões que quer mostrar</span>
          <button className="lima" style={{ width: 'auto', padding: '6px 14px', fontSize: '.75rem' }} onClick={() => setStory(true)}>Gerar arte</button>
        </div>
      )}
      {modo === 'ordenar' && (
        <div className="sobre linha-entre" style={{ background: 'var(--lavanda)', borderRadius: 16, padding: 14 }}>
          <span style={{ fontSize: '.75rem', fontWeight: 700 }}>Use as setas para mudar a ordem dos cartões</span>
          <button className="lima" style={{ width: 'auto', padding: '6px 14px', fontSize: '.75rem' }} onClick={() => setModo(null)}>Pronto</button>
        </div>
      )}
      {story && <StoryModal sel={escolhidos.length ? escolhidos : ['dias']} dados={dadosStory} fechar={() => { setStory(false); setModo(null); }} />}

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
        ) : (
          <>
            <Calendario versao={versao} editavel={editandoCal} aoEditar={() => window.dispatchEvent(new Event('leitura-registrada'))} />
            <div style={{ textAlign: 'right', marginTop: 4 }}>
              <button className="sutil" style={{ fontSize: 11, opacity: .8, padding: '2px 4px' }} onClick={() => { setEditandoCal(!editandoCal); if (!editandoCal) avisar('Toque em um dia para marcar ou desmarcar.'); }}>{editandoCal ? 'concluir edição' : 'editar'}</button>
            </div>
          </>
        )}
      </div>

      <div className="grade2">
        <div className="pastel" role="button" tabIndex={0} onClick={() => setEditar(editar === 'dias' ? null : 'dias')} style={{ position: 'relative', background: 'var(--menta)', cursor: 'pointer' }}>{marcaSimples('dias')}<div className="numero">{resumo.diasLidos}</div><div className="sub-numero">{resumo.diasLidos === 1 ? 'dia lido' : 'dias lidos'}</div></div>
        <div className="pastel" role="button" tabIndex={0} onClick={() => setEditar(editar === 'capitulos' ? null : 'capitulos')} style={{ position: 'relative', background: 'var(--lavanda)', cursor: 'pointer' }}>{marcaSimples('capitulos')}<div className="numero">{resumo.capitulosLidos}</div><div className="sub-numero">{resumo.capitulosLidos === 1 ? 'capítulo' : 'capítulos'}</div></div>
      </div>
      {editar && (
        <div className="faixa-editar">
          <span>{editar === 'dias' ? 'Ajustar meus dias de leitura' : 'Ajustar meus capítulos lidos'}</span>
          <button style={{ background: editar === 'dias' ? 'var(--menta)' : 'var(--lavanda)', color: '#303044' }} onClick={() => { const alvo = editar === 'dias' ? 'frequencia' : 'log'; setEditar(null); ir(alvo); }}>Editar registro</button>
        </div>
      )}

      {ordem.map((id) => cartao(id))}

    </>
  );
}

/** Calendário grande para marcar ou desmarcar dias de leitura (frequência). */
function EditarFrequencia({ voltar }) {
  const [versao, setVersao] = React.useState(0);
  return (
    <div className="tela">
      <Cab titulo="Editar frequência" voltar={voltar} />
      <div className="cartao g" style={{ padding: 16 }}>
        <p style={{ fontSize: '.8rem', fontWeight: 600, marginBottom: 6 }}>Toque em um dia para marcar ou desmarcar que você leu. Dias com capítulos registrados pedem confirmação antes de apagar.</p>
        <Calendario editavel versao={versao} aoEditar={() => { setVersao((v) => v + 1); window.dispatchEvent(new Event('leitura-registrada')); }} />
      </div>
    </div>
  );
}

const INFO_RANKING = {
  frequencia: { nome: 'Ranking global de Frequência', unidade: 'dias', cor: '#e8f6ef' },
  livros: { nome: 'Ranking global de Livros', unidade: 'cap.', cor: '#ffd9c4' },
};

/** Página de um ranking global: períodos, posições e participação. */
function DetalheRanking({ tipo, voltar }) {
  const { avisar } = React.useContext(NavCtx);
  const info = INFO_RANKING[tipo];
  const [periodo, setPeriodo] = React.useState('semana');
  const [d, setD] = React.useState(null);
  const [opt, setOpt] = React.useState(null);
  React.useEffect(() => { chamar('/rankings/participacao').then((r) => r.ok && setOpt(r.dados)); }, []);
  React.useEffect(() => { setD(null); chamar(`/rankings/${tipo}?periodo=${periodo}`).then((r) => setD(r.ok ? r.dados : false)); }, [tipo, periodo]);
  if (!info) return <div className="tela"><Cab titulo="Ranking" voltar={voltar} /></div>;
  const participa = opt ? opt[tipo] : true;
  const [aba, setAba] = React.useState('ranking');
  async function participar(valor) {
    const novo = { ...opt, [tipo]: valor };
    setOpt(novo);
    await chamar('/rankings/participacao', { method: 'PUT', body: novo });
    avisar(valor ? 'Você entrou neste ranking.' : 'Você saiu deste ranking.');
    setPeriodo((p) => p);
  }
  return (
    <div className="tela">
      <Cab titulo={info.nome} voltar={voltar} />
      {participa && (
        <div className="pill-grupo" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
          {[['ranking', 'Ranking'], ['mural', 'Mural']].map(([k, n]) => <button key={k} className={aba === k ? 'sel' : ''} onClick={() => setAba(k)}>{n}</button>)}
        </div>
      )}
      {participa && aba === 'mural' && <Mural id={`g-${tipo}`} />}
      {(aba === 'ranking' || !participa) && <div className="pastel" style={{ background: info.cor, color: '#303044' }}>
        <div className="pill-grupo" style={{ gridTemplateColumns: 'repeat(2, 1fr)', marginBottom: 12 }}>
          {['semana', 'mes'].map((k) => <button key={k} className={periodo === k ? 'sel' : ''} onClick={() => setPeriodo(k)}>{ROTULO_PERIODO[k]}</button>)}
        </div>
        {d === null && <Esqueleto />}
        {d === false && <p>Não foi possível carregar agora.</p>}
        {d && (
          <>
            <small style={{ color: 'inherit', opacity: .7 }}>{brDeIso(d.inicio)} a {brDeIso(d.fim)} · Meu total: <b>{d.meuValor}</b></small>
            <div style={{ marginTop: 10, background: 'rgba(255,255,255,.75)', borderRadius: 20, padding: '8px 14px' }}>
              {d.podio.length === 0 && <p style={{ padding: '8px 0' }}>Ninguém no ranking neste período ainda.</p>}
              {d.podio.map((x) => <div key={x.username} className="linha-entre" style={{ fontSize: '.85rem', fontWeight: x.eu ? 800 : 700, padding: '9px 0' }}><span>{x.posicao}º {x.nome}{x.eu ? ' (Você)' : ''}</span><span>{x.valor} {unid(x.valor, info.unidade)}</span></div>)}
              {d.minhaPosicao && d.minhaPosicao.posicao > 3 && <div className="linha-entre" style={{ fontSize: '.85rem', fontWeight: 800, padding: '9px 0', borderTop: '1px solid var(--linha)' }}><span>{d.minhaPosicao.posicao}º Você</span><span>{d.minhaPosicao.valor} {unid(d.minhaPosicao.valor, info.unidade)}</span></div>}
            </div>
          </>
        )}
      </div>}
      {opt && !participa && <button className="lima" onClick={() => participar(true)}>Participar deste ranking</button>}
      <small className="suave">A participação também pode ser mudada em Configurações.</small>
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
function Timer({ t, setT, voltar }) {
  const total = Math.max(1, t.min) * 60;
  const mm = String(Math.floor(t.resta / 60)).padStart(2, '0');
  const ss = String(t.resta % 60).padStart(2, '0');
  const r = 112;
  const circ = 2 * Math.PI * r;
  const progresso = Math.min(1, Math.max(0, t.resta / total));
  const offset = circ * (1 - progresso);
  const definir = (v) => { const m = Math.min(180, Math.max(1, parseInt(v, 10) || 1)); setT({ min: m, resta: m * 60, rodando: false }); };
  const alternar = () => setT({ ...t, resta: t.resta <= 0 ? total : t.resta, rodando: !t.rodando });
  const terminou = t.resta <= 0;
  const legenda = terminou ? 'Tempo concluído. Que bom! 🙏' : t.rodando ? 'Respire e fique presente.' : t.resta < total ? 'Em pausa' : 'Reserve esse tempo para Deus';
  return (
    <div className="tela">
      <Cab titulo="Timer" voltar={voltar} />
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '10px 0 4px' }}>
        <div style={{ position: 'relative', width: 276, height: 276, borderRadius: '50%', background: 'radial-gradient(circle at 50% 38%, var(--cartao) 0%, color-mix(in srgb, var(--lavanda) 45%, var(--cartao)) 100%)', boxShadow: '0 24px 50px -22px rgba(143,168,232,.6), inset 0 0 0 1px var(--linha)' }}>
          <svg viewBox="0 0 256 256" style={{ width: '100%', height: '100%', transform: 'rotate(-90deg)', position: 'absolute', inset: 0 }}>
            <defs><linearGradient id="anel" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#8fa8e8" /><stop offset="55%" stopColor="#b99af7" /><stop offset="100%" stopColor="#75d6b0" /></linearGradient></defs>
            <circle cx="128" cy="128" r={r} fill="none" stroke="rgba(143,168,232,.2)" strokeWidth="8" />
            <circle cx="128" cy="128" r={r} fill="none" stroke="url(#anel)" strokeWidth="8" strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={offset} style={{ transition: 'stroke-dashoffset .8s linear' }} />
          </svg>
          <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            <span style={{ fontFamily: "'Fraunces Variable', Georgia, serif", fontSize: 58, fontWeight: 400, letterSpacing: '-.02em', fontVariantNumeric: 'tabular-nums', lineHeight: 1, color: 'var(--tinta)' }}>{mm}<span style={{ opacity: t.rodando ? .35 : 1, transition: 'opacity .4s' }}>:</span>{ss}</span>
            <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--suave)', maxWidth: 150, textAlign: 'center' }}>{legenda}</span>
          </div>
        </div>
        <button onClick={alternar} aria-label={t.rodando ? 'Pausar' : 'Iniciar'} style={{ marginTop: -26, width: 64, height: 64, borderRadius: '50%', background: 'var(--lima)', color: '#303044', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 14px 24px -10px rgba(120,135,30,.55), 0 0 0 6px var(--fundo)', zIndex: 2 }}>
          <Icone nome={t.rodando ? 'pausa' : 'play'} tam={26} traco={2.2} />
        </button>
      </div>
      <div className="cartao g" style={{ marginTop: 22 }}>
        <div className="grade2" style={{ gridTemplateColumns: 'repeat(4, 1fr)', marginBottom: 12 }}>
          {[5, 10, 15, 20].map((m) => <button key={m} style={{ borderRadius: 14, background: t.min === m ? 'var(--lavanda)' : 'var(--leve)', color: t.min === m ? '#303044' : 'var(--tinta)', fontWeight: 800, boxShadow: t.min === m ? '0 6px 14px -8px rgba(143,168,232,.9)' : 'none' }} onClick={() => definir(m)}>{m}m</button>)}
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
      <div style={{ textAlign: 'center', padding: '8px 12px', paddingTop: (atual || proposta) && !concluida ? 34 : 8, position: 'relative' }}>
        {!concluida && (atual || proposta) && (atual?.categoria || proposta?.categoria) && (
          <span title="Tipo de missão" style={{ position: 'absolute', top: 0, right: 0, display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 10.5, fontWeight: 700, color: 'var(--suave)', background: 'var(--leve)', padding: '3px 10px 3px 4px', borderRadius: 999 }}>
            <img src={`/badges/${atual?.categoria || proposta?.categoria}-1.webp`} alt="" style={{ width: 18, height: 18, borderRadius: '50%' }} />{atual?.rotuloCategoria || proposta?.rotuloCategoria}
          </span>
        )}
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
        <h3 style={{ marginBottom: 12 }}>Conquistas</h3>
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

const POOL_REFS = ['Gênesis 1', 'Salmos 23', 'João 3', 'Romanos 8', 'Mateus 5', 'Isaías 40', 'Filipenses 4', 'Provérbios 3', 'Lucas 15', 'Atos 2', 'Hebreus 11', 'Tiago 1', '1 Coríntios 13', 'Salmos 91', 'Josué 1', 'Efésios 6', 'Marcos 4', 'Apocalipse 21', 'Rute 1', 'Daniel 3', 'Êxodo 14', 'Salmos 121', 'Mateus 6', 'Colossenses 3', 'Gálatas 5', '2 Timóteo 1', 'Neemias 8', 'Lamentações 3'];
const CORES_FLUT = ['#8e82c9', '#7f9e8d', '#90a2d4', '#a99ce0', '#c48aa6', '#b59a4c'];
const sorteioDe = (lista) => lista[Math.floor(Math.random() * lista.length)];

function OQueLer({ voltar }) {
  const [ref, setRef] = React.useState('');
  const [flut, setFlut] = React.useState(REFS_PADRAO);
  const [embaralhando, setEmbaralhando] = React.useState(false);
  const [sorteou, setSorteou] = React.useState(false);
  const [msg, setMsg] = React.useState('');
  const [mistura, setMistura] = React.useState(null); // palavras espalhadas durante o embaralhamento
  const [centro, setCentro] = React.useState('');
  const rodada = React.useRef(null);
  React.useEffect(() => () => clearInterval(rodada.current), []);
  const espalhar = () => Array.from({ length: 16 }, () => ({ t: sorteioDe(POOL_REFS), top: `${4 + Math.random() * 84}%`, left: `${-2 + Math.random() * 76}%`, size: 13 + Math.random() * 13, rot: Math.round(Math.random() * 60 - 30), cor: sorteioDe(CORES_FLUT), peso: Math.random() > .5 ? 700 : 600 }));
  async function sortear() {
    setEmbaralhando(true); setMsg(''); setSorteou(false);
    setMistura(espalhar()); setCentro(sorteioDe(POOL_REFS));
    clearInterval(rodada.current);
    rodada.current = setInterval(() => { setMistura(espalhar()); setCentro(sorteioDe(POOL_REFS)); }, 150);
    const [r] = await Promise.all([chamar('/ferramentas/o-que-ler', { method: 'POST' }), new Promise((ok) => setTimeout(ok, 1700))]);
    clearInterval(rodada.current);
    setMistura(null); setEmbaralhando(false);
    if (r.ok) { setRef(r.dados.referencia); if (r.dados.flutuantes?.length) setFlut(r.dados.flutuantes); setSorteou(true); } else setMsg(r.dados.erro || 'Erro.');
  }
  return (
    <div className="tela">
      <Cab titulo="O que ler hoje?" voltar={voltar} />
      <div className="palco-ler">
        {mistura
          ? mistura.map((p, i) => <span key={i} className="flut flut-misturando" style={{ top: p.top, left: p.left, fontSize: p.size, color: p.cor, fontWeight: p.peso, opacity: .7, transform: `rotate(${p.rot}deg)` }}>{p.t}</span>)
          : FLUTUANTES.map(([top, left, size, cor, peso], i) => <span key={i} className="flut" style={{ top, left, fontSize: size, color: cor, fontWeight: peso, opacity: 0.32 }}>{flut[i % flut.length]}</span>)}
        <div style={{ position: 'relative', zIndex: 1, textAlign: 'center', color: 'var(--tinta)' }}>
          {embaralhando && <div style={{ fontSize: '1.9rem', fontWeight: 800, marginBottom: 20, opacity: .55, filter: 'blur(1.2px)', minHeight: 44 }}>{centro}</div>}
          {sorteou && !embaralhando && (
            <>
              <div className="nova-moeda" style={{ fontSize: '1.9rem', fontWeight: 800, marginBottom: 4 }}>{ref}</div>
              <div style={{ fontSize: '.75rem', fontWeight: 600, color: 'var(--suave)', marginBottom: 16 }}>Abra na sua Bíblia</div>
            </>
          )}
          <button disabled={embaralhando} onClick={sortear} style={{ background: '#fff', color: '#303044', border: '1.5px solid #d9e85b', boxShadow: '0 8px 20px -10px rgba(48,48,68,.18)', padding: '12px 32px', fontWeight: 800 }}>{embaralhando ? 'Embaralhando...' : sorteou ? 'Sortear de novo' : 'Sortear'}</button>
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
  const { tema, setTema, ir } = React.useContext(NavCtx);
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
        <div className="redondo avatar" style={{ width: 56, height: 56, fontSize: '1.25rem', background: usuario.cor || corDoAvatar(usuario.nome) }}>{usuario.nome.trim()[0]?.toUpperCase()}</div>
        <div><div style={{ fontSize: '1rem', fontWeight: 800 }}>{usuario.nome}</div><small>@{usuario.username}{usuario.papel === 'admin' ? ' · administração' : ''}</small></div>
      </div>
      <div style={{ display: 'grid', gap: 10 }}>
        <button className="pastel c-lavanda botao-grande" onClick={() => ir('faq')} style={{ padding: '16px 20px', textAlign: 'left' }}>
          <span><span style={{ display: 'block', fontSize: '.95rem', fontWeight: 800 }}>Perguntas frequentes e Ajuda</span><small style={{ opacity: .75, fontWeight: 600 }}>Como usar, regras e contato</small></span><span style={{ fontSize: '1.2rem' }}>›</span>
        </button>
        <button className="pastel c-menta botao-grande" onClick={() => ir('sobre')} style={{ padding: '16px 20px', textAlign: 'left' }}>
          <span><span style={{ display: 'block', fontSize: '.95rem', fontWeight: 800 }}>Sobre o Eu escrevi</span><small style={{ opacity: .75, fontWeight: 600 }}>Como tudo começou e por quê</small></span><span style={{ fontSize: '1.2rem' }}>›</span>
        </button>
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
      <p className="rodape">O Eu escrevi está em fase inicial: se encontrar algo estranho, nos avise. <button type="button" className="btn-texto" onClick={() => ir('faq')}>Ajuda, regras da comunidade e contato</button></p>
    </div>
  );
}

const ARCO = [
  ['timer', 'Timer', 'e', 'var(--lavanda)'],
  ['missoes', 'Missões', 'c', 'var(--menta)'],
  ['ler', 'O que ler?', 'd', 'var(--amarelo)'],
];
const NAV_ATIVO = { blog: ['blog', 'artigo', 'artigos', 'faq', 'sobre', 'buscar'], eu: ['eu', 'log', 'frequencia', 'avisos', 'perfil', 'timer', 'missoes', 'ler'], clubes: ['clubes', 'ranking'], descobrir: ['descobrir', 'estante'], entrar: ['entrar'] };


/* ---------- Blog dentro do app ---------- */
const BLOG_URL = import.meta.env.VITE_BLOG_URL || 'https://euescrevi.com';
const CORES_CARTAO_BLOG = ['#e9dfff', '#d4f3e5', '#ffe49a', '#f6cbd9', '#d3dffa'];
const linkBiblia = (ref) => `https://www.biblegateway.com/passage/?search=${encodeURIComponent(ref)}&version=ARC`;
const semAcento = (t = '') => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Topo do blog: logo, ajuda (?), busca e sino de texto novo. */
function BlogTopo() {
  const { ir, usuario, avisar } = React.useContext(NavCtx);
  const [ativo, setAtivo] = React.useState(false);
  React.useEffect(() => { if (usuario) chamar('/blog/aviso').then((r) => r.ok && setAtivo(r.dados.ativo)); }, [usuario]);
  async function sino() {
    if (!usuario) { avisar('Entre na sua conta para ser avisada quando sair um texto novo.'); ir('entrar'); return; }
    const r = await chamar('/blog/aviso', { method: 'PUT', body: { ativo: !ativo } });
    if (!r.ok) return avisar('Não foi possível alterar agora.');
    setAtivo(r.dados.ativo);
    avisar(r.dados.ativo ? 'Pronto! Vamos te avisar quando sair um texto novo.' : 'Aviso de texto novo desligado.');
  }
  return (
    <div className="topo">
      <a className="marca" href="/">Eu escrevi<i>.</i></a>
      <div className="topo-direita">
        <button className="redondo" onClick={() => ir('faq')} aria-label="Perguntas frequentes e ajuda" title="Ajuda"><Icone nome="ajuda" tam={18} /></button>
        <button className="redondo" onClick={() => ir('buscar')} aria-label="Buscar" title="Buscar"><Icone nome="busca" tam={18} /></button>
        <button className="redondo" onClick={sino} aria-label={ativo ? 'Desligar aviso de texto novo' : 'Receber aviso de texto novo'} aria-pressed={ativo} title="Avisar quando sair texto novo" style={ativo ? { background: 'var(--lima)', color: '#303044' } : undefined}><Icone nome="sino" tam={18} /></button>
        {usuario && <button className="redondo avatar" style={{ background: usuario.cor || corDoAvatar(usuario.nome) }} onClick={() => ir('perfil')} aria-label="Configurações">{(usuario.nome || '?').trim()[0]?.toUpperCase()}</button>}
      </div>
    </div>
  );
}

function CartaoArtigo({ a, i, abrir }) {
  return (
    <div className="linha-cartao">
      <button className="cartao-artigo" style={{ background: CORES_CARTAO_BLOG[i % CORES_CARTAO_BLOG.length] }} onClick={() => abrir(a.slug)}><h2>{a.titulo}</h2>{a.autor && <small className="autor-cartao">{a.autor}</small>}</button>
      <button className="seta" onClick={() => abrir(a.slug)} aria-label={`Ler ${a.titulo}`}><Icone nome="seta" tam={16} /></button>
    </div>
  );
}

/** Aba Blog: mostra sempre o texto mais recente, direto. A lista completa fica em "Artigos" (pelo card "Ler mais" no fim). */
function Blog() {
  const [recente, setRecente] = React.useState(null);
  const carregar = () => { setRecente(null); chamar('/blog/lista/artigos').then((r) => setRecente(r.ok ? (r.dados.artigos[0]?.slug ?? '') : false)); };
  React.useEffect(carregar, []);
  if (recente === null) return <div className="tela"><BlogTopo /><Esqueleto /></div>;
  if (recente === false) return <div className="tela"><BlogTopo /><ErroCarregar tentar={carregar} /></div>;
  if (recente === '') return <div className="tela"><BlogTopo /><p className="suave">Os primeiros textos chegam em breve.</p></div>;
  return <Artigo slug={recente} raiz />;
}

function ListaArtigos() {
  const { ir } = React.useContext(NavCtx);
  const [lista, setLista] = React.useState(null);
  const carregar = () => { setLista(null); chamar('/blog/lista/artigos').then((r) => setLista(r.ok ? r.dados.artigos : false)); };
  React.useEffect(carregar, []);
  return (
    <div className="tela">
      <BlogTopo />
      <h1>Artigos</h1>
      {lista === null && <Esqueleto />}
      {lista === false && <ErroCarregar tentar={carregar} />}
      {lista && lista.length === 0 && <p className="suave">Os primeiros textos chegam em breve.</p>}
      {lista && lista.map((a, i) => <CartaoArtigo key={a.slug} a={a} i={i} abrir={(slug) => ir(`artigo/${slug}`)} />)}
    </div>
  );
}

function BotaoVoltar({ aoVoltar, rotulo = 'Voltar', flutuante }) {
  return <button className={`voltar-lima ${flutuante ? 'flutuante' : ''}`} onClick={aoVoltar} aria-label={rotulo}><Icone nome="seta" tam={15} traco={2.8} /><span>{rotulo}</span></button>;
}

function Artigo({ slug, raiz }) {
  const { ir, avisar, usuario } = React.useContext(NavCtx);
  const [a, setA] = React.useState(null);
  const [outros, setOutros] = React.useState([]);
  const [curti, setCurti] = React.useState(false);
  const [dica, setDica] = React.useState('');
  const [coment, setComent] = React.useState(null);
  const [texto, setTexto] = React.useState('');
  const [erro, setErro] = React.useState('');
  const [pos, setPos] = React.useState(0);
  const trilho = React.useRef(null);
  const link = `${location.origin}/#artigo/${slug}`;
  const carregarComentarios = React.useCallback(async () => {
    if (usuario) {
      const r = await chamar(`/blog/${slug}/comentarios`);
      setComent(r.ok ? { total: r.dados.comentarios.length, lista: r.dados.comentarios } : { total: 0, lista: [] });
    } else {
      const r = await chamar(`/blog/${slug}/contagem`);
      setComent({ total: r.ok ? r.dados.total : 0, lista: null });
    }
  }, [slug, usuario]);
  React.useEffect(() => {
    setA(null); setComent(null); setPos(0);
    chamar(`/blog/lista/artigos/${slug}`).then((r) => setA(r.ok ? r.dados : false));
    chamar('/blog/lista/artigos').then((r) => r.ok && setOutros(r.dados.artigos));
    if (usuario) chamar(`/blog/${slug}/curtida`).then((r) => r.ok && setCurti(r.dados.curti));
    carregarComentarios();
    window.scrollTo({ top: 0 });
  }, [slug, usuario, carregarComentarios]);
  const mostrar = (t) => { setDica(t); clearTimeout(window.__dicaT); window.__dicaT = setTimeout(() => setDica(''), 1500); };
  async function curtir() {
    if (!usuario) { avisar('Entre na sua conta para curtir.'); ir('entrar'); return; }
    const r = await chamar(`/blog/${slug}/curtida`, { method: 'PUT' });
    if (r.ok) { setCurti(r.dados.curti); mostrar(r.dados.curti ? 'Curtido' : 'Curtir'); }
  }
  async function compartilhar() {
    if (navigator.share) { try { await navigator.share({ title: a.titulo, url: link }); return; } catch { /* cancelou */ } }
    copiar();
  }
  async function copiar() {
    try { await navigator.clipboard.writeText(link); mostrar('Link copiado!'); } catch { window.prompt('Copie o link:', link); }
  }
  async function comentar(e) {
    e.preventDefault(); setErro('');
    const r = await chamar(`/blog/${slug}/comentarios`, { method: 'POST', body: { texto } });
    if (!r.ok) return setErro(r.dados.erro || 'Não foi possível enviar agora.');
    setTexto(''); carregarComentarios();
  }
  async function apagar(id) {
    if (!window.confirm('Apagar seu comentário?')) return;
    await chamar(`/blog/comentarios/${id}`, { method: 'DELETE' });
    carregarComentarios();
  }
  const botaoIcone = (nome, rotulo, acao, ativo) => (
    <button key={nome} className="icone-acao" onClick={acao} aria-label={rotulo} title={rotulo} aria-pressed={ativo} style={ativo ? { background: '#f6cbd9', color: '#303044' } : undefined}><Icone nome={nome} tam={16} /></button>
  );
  if (a === false) return <div className="tela"><BlogTopo /><p>Não encontramos este texto.</p><BotaoVoltar aoVoltar={() => ir('artigos')} rotulo="Artigos" /></div>;
  if (!a) return <div className="tela"><BlogTopo /><Esqueleto /></div>;
  const proximos = (() => {
    const i = outros.findIndex((x) => x.slug === slug);
    return i < 0 ? outros.filter((x) => x.slug !== slug) : outros.slice(i + 1);
  })();
  // Cards seguintes e, por último, o card "Ler mais", que leva à lista completa de artigos.
  const itensMais = [...proximos.slice(0, 2).map((x) => ({ slug: x.slug, titulo: x.titulo })), { lista: true, titulo: 'Ler mais' }];
  const irPara = (k) => {
    const n = Math.max(0, Math.min(itensMais.length - 1, k));
    setPos(n);
    const t = trilho.current;
    if (t) t.scrollTo({ left: n * t.clientWidth, behavior: 'smooth' });
  };
  const abrirItem = (x) => (x.lista ? ir('artigos') : ir(`artigo/${x.slug}`));
  function segurarCitacao(e) {
    const q = e.target.closest?.('aside.destaque');
    if (!q) return;
    clearTimeout(window.__quoteT);
    window.__quoteT = setTimeout(async () => {
      const texto = `“${q.textContent.trim()}” — ${a.autor || 'Eu escrevi'}`;
      if (navigator.share) { try { await navigator.share({ title: a.titulo, text: texto, url: link }); return; } catch { /* cancelou */ } }
      try { await navigator.clipboard.writeText(`${texto}\n${link}`); mostrar('Citação copiada!'); } catch { window.prompt('Copie a citação:', texto); }
    }, 550);
  }
  function soltarCitacao() { clearTimeout(window.__quoteT); }
  return (
    <div className="tela artigo" style={a.cor ? { '--acento': a.cor } : undefined}>
      <BlogTopo />
      {!raiz && <div><BotaoVoltar aoVoltar={() => ir('artigos')} rotulo="Artigos" /></div>}
      <h1 className="titulo-artigo">{a.titulo}</h1>
      <div className="texto" onPointerDown={segurarCitacao} onPointerUp={soltarCitacao} onPointerLeave={soltarCitacao} onPointerCancel={soltarCitacao} onContextMenu={(e) => { if (e.target.closest?.('aside.destaque')) e.preventDefault(); }} dangerouslySetInnerHTML={{ __html: a.html }} />
      {a.autor && <p className="assinatura">Eu {a.autor}, escrevi.</p>}
      <div className="acoes-artigo">
        {dica && <span className="dica-acao" role="status">{dica}</span>}
        {botaoIcone('coracao', curti ? 'Descurtir' : 'Curtir', curtir, curti)}
        {botaoIcone('compartilhar', 'Compartilhar', compartilhar)}
        {botaoIcone('link', 'Copiar link', copiar)}
      </div>

      {proximos.length > 0 && (
        <section className="ler-mais">
          <h3><span>Ler mais</span></h3>
          <div className="trilho-caixa">
            <div className="trilho" ref={trilho} onScroll={(e) => setPos(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
              {itensMais.map((x, i) => (
                <div key={x.slug || 'lista'} className="linha-cartao" style={{ flex: '0 0 100%' }}>
                  <button className="cartao-artigo" style={{ background: CORES_CARTAO_BLOG[(i + 2) % CORES_CARTAO_BLOG.length] }} onClick={() => abrirItem(x)}><h2>{x.titulo}</h2></button>
                </div>
              ))}
            </div>
            <button className="seta" aria-label={pos >= itensMais.length - 1 ? 'Ver todos os artigos' : 'Ver o próximo texto'} onClick={() => (pos >= itensMais.length - 1 ? ir('artigos') : irPara(pos + 1))}><Icone nome="seta" tam={16} /></button>
          </div>
        </section>
      )}

      <section className="comentarios-blog">
        <h2>Comentários</h2>
        {coment === null ? <small>Carregando…</small> : usuario ? (
          <>
            <small>{coment.total ? (coment.total === 1 ? '1 comentário' : `${coment.total} comentários`) : 'Seja a primeira pessoa a comentar.'}</small>
            {coment.lista.map((c) => (
              <div key={c.id} className="coment"><strong>{c.nome}</strong> <small>{new Date(c.em).toLocaleDateString('pt-BR')}</small><p>{c.texto}</p>{c.meu && <button onClick={() => apagar(c.id)}>Apagar</button>}</div>
            ))}
            <form onSubmit={comentar}>
              <textarea rows="3" maxLength="1000" placeholder="Escreva um comentário…" required value={texto} onChange={(e) => setTexto(e.target.value)} />
              <button type="submit" className="lima" style={{ width: 'auto', padding: '9px 18px', fontSize: '.8rem', marginTop: 8 }}>Comentar</button>
              {erro && <p className="erro">{erro}</p>}
            </form>
          </>
        ) : (
          <>
            <small>{coment.total === 1 ? '1 comentário' : `${coment.total} comentários`}. Entre no Eu escrevi para ler e participar da conversa.</small>
            <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
              <button className="lima" style={{ width: 'auto', padding: '9px 18px', fontSize: '.8rem' }} onClick={() => ir('entrar')}>Entrar</button>
              <button className="sutil" style={{ background: 'var(--cartao)', borderRadius: 999, padding: '9px 16px', fontSize: '.8rem', fontWeight: 700 }} onClick={() => ir('entrar')}>Pedir um convite</button>
            </div>
          </>
        )}
      </section>

      {a.referencias?.length > 0 && (
        <p className="referencias-blog"><strong>Para ler na Bíblia:</strong>{a.referencias.map((r) => <a key={r} href={linkBiblia(r)} target="_blank" rel="noopener noreferrer">{r}</a>)}</p>
      )}
    </div>
  );
}

/** Ajuda e Sobre: páginas do site mostradas dentro do app, para o menu ficar sempre à mão. */
function PaginaEmbutida({ caminho, titulo }) {
  const { ir, tema } = React.useContext(NavCtx);
  const [altura, setAltura] = React.useState(null);
  React.useEffect(() => {
    const origem = new URL(BLOG_URL).origin;
    function ao(e) {
      if (e.origin !== origem) return;
      const d = e.data || {};
      if (d.tipo === 'eu-escrevi-altura' && Number.isFinite(d.altura)) setAltura(Math.ceil(d.altura));
      if (d.tipo === 'eu-escrevi-ir' && ['faq', 'sobre', 'blog'].includes(d.tela)) ir(d.tela);
    }
    window.addEventListener('message', ao);
    return () => window.removeEventListener('message', ao);
  }, [ir]);
  return <iframe title={titulo} src={`${BLOG_URL}${caminho}?i=1&tema=${tema}`} scrolling={altura ? 'no' : 'auto'} style={{ width: '100%', border: 0, display: 'block', height: altura || '70vh', background: 'transparent' }} />;
}

function TelaEmbutida({ caminho, titulo }) {
  const { ir } = React.useContext(NavCtx);
  return (
    <div className="tela">
      <BlogTopo />
      <div><BotaoVoltar aoVoltar={() => ir('blog')} rotulo="Blog" /></div>
      <PaginaEmbutida caminho={caminho} titulo={titulo} />
      <div className="rodape-voltar"><BotaoVoltar aoVoltar={() => ir('blog')} rotulo="Blog" flutuante /></div>
    </div>
  );
}

const RECURSOS_BUSCA = [
  { nome: 'Configurações', alvo: 'perfil', membro: true, chaves: 'configuracoes perfil conta senha tema escuro claro aparencia nome' },
  { nome: 'Notificações', alvo: 'avisos', membro: true, chaves: 'notificacoes avisos lembrete push sino' },
  { nome: 'Timer (momento com Deus)', alvo: 'timer', membro: true, chaves: 'timer cronometro tempo oracao momento' },
  { nome: 'Missões e Conquistas', alvo: 'missoes', membro: true, chaves: 'missoes missao conquistas badges' },
  { nome: 'O que vou ler hoje?', alvo: 'ler', membro: true, chaves: 'sortear ler hoje sorteio capitulo livro' },
  { nome: 'Registrar capítulos', alvo: 'log', membro: true, chaves: 'registrar capitulos leitura livro editar registro' },
  { nome: 'Eu (meu diário)', alvo: 'eu', membro: true, chaves: 'eu diario dias lidos capitulos calendario semana ranking favoritos' },
  { nome: 'Clubes', alvo: 'clubes', membro: true, chaves: 'clubes grupo criar clube convite codigo participantes' },
  { nome: 'Descobrir', alvo: 'descobrir', chaves: 'descobrir recomendacoes livros filmes series musicas indicacoes' },
  { nome: 'Na sua estante', alvo: 'estante', membro: true, chaves: 'estante favoritos quero ler assistir ouvir' },
  { nome: 'Perguntas frequentes e Ajuda', alvo: 'faq', chaves: 'ajuda faq perguntas duvidas regras contato suporte' },
  { nome: 'Sobre o Eu escrevi', alvo: 'sobre', chaves: 'sobre quem sou eu historia keise contato instagram' },
  { nome: 'Entrar ou criar conta', alvo: 'entrar', visitante: true, chaves: 'entrar login conta convite cadastro' },
];

function BuscaApp() {
  const { ir, usuario } = React.useContext(NavCtx);
  const [q, setQ] = React.useState('');
  const [textos, setTextos] = React.useState([]);
  const [clubes, setClubes] = React.useState([]);
  React.useEffect(() => {
    if (!usuario) return;
    Promise.all([chamar('/clubes/meus'), chamar('/clubes/descobrir')]).then(([m, d]) => {
      const a = m.ok ? m.dados.ativos : [];
      const b = d.ok ? (d.dados.clubes || []) : [];
      const vistos = new Set();
      setClubes([...a, ...b].filter((c) => !vistos.has(c.id) && vistos.add(c.id)));
    });
  }, [usuario]);
  React.useEffect(() => {
    const t = q.trim();
    if (t.length < 2) { setTextos([]); return undefined; }
    const espera = setTimeout(() => chamar(`/blog/lista/busca?q=${encodeURIComponent(t)}`).then((r) => setTextos(r.ok ? r.dados.artigos : [])), 250);
    return () => clearTimeout(espera);
  }, [q]);
  const n = semAcento(q.trim());
  const recursos = n.length < 2 ? [] : RECURSOS_BUSCA.filter((r) => (usuario ? !r.visitante : !r.membro) && semAcento(`${r.nome} ${r.chaves}`).includes(n));
  const clubesAchados = n.length < 2 ? [] : clubes.filter((c) => semAcento(c.nome).includes(n)).slice(0, 6);
  const nada = n.length >= 2 && !recursos.length && !clubesAchados.length && !textos.length;
  const linha = (chave, titulo, sub, aoClicar, cor) => (
    <div key={chave} className="linha-cartao"><button className="cartao-artigo" style={{ background: cor }} onClick={aoClicar}><h2 style={{ fontSize: '.95rem' }}>{titulo}</h2>{sub && <small style={{ color: 'inherit', opacity: .7 }}>{sub}</small>}</button><button className="seta" aria-label={`Abrir ${titulo}`} onClick={aoClicar}><Icone nome="seta" tam={16} /></button></div>
  );
  return (
    <div className="tela">
      <BlogTopo />
      <div><BotaoVoltar aoVoltar={() => ir('blog')} rotulo="Blog" /></div>
      <h1>Buscar</h1>
      <input type="search" autoFocus placeholder="Textos, clubes, ferramentas, configurações…" value={q} onChange={(e) => setQ(e.target.value)} />
      {textos.length > 0 && <div style={{ display: 'grid', gap: 10 }}><small style={{ fontWeight: 700 }}>Textos</small>{textos.map((a, i) => linha(`t${a.slug}`, a.titulo, '', () => ir(`artigo/${a.slug}`), CORES_CARTAO_BLOG[i % 5]))}</div>}
      {clubesAchados.length > 0 && <div style={{ display: 'grid', gap: 10 }}><small style={{ fontWeight: 700 }}>Clubes</small>{clubesAchados.map((c, i) => linha(`c${c.id}`, c.nome, '', () => window.dispatchEvent(new CustomEvent('abrir-link', { detail: `/clubes/${c.id}` })), c.cor || COR_CLUBE[i % COR_CLUBE.length]))}</div>}
      {recursos.length > 0 && <div style={{ display: 'grid', gap: 10 }}><small style={{ fontWeight: 700 }}>No app</small>{recursos.map((r, i) => linha(`r${r.alvo}`, r.nome, '', () => ir(r.alvo), CORES_CARTAO_BLOG[(i + 1) % 5]))}</div>}
      {nada && <p className="suave">Nada encontrado para "{q.trim()}".</p>}
    </div>
  );
}

function TelasBlog({ base, param }) {
  return (
    <>
      {base === 'blog' && <Blog />}
      {base === 'artigos' && <ListaArtigos />}
      {base === 'artigo' && <Artigo slug={param} />}
      {base === 'buscar' && <BuscaApp />}
      {base === 'faq' && <TelaEmbutida caminho="/faq/" titulo="Perguntas frequentes e Ajuda" />}
      {base === 'sobre' && <TelaEmbutida caminho="/sobre/" titulo="Sobre o Eu escrevi" />}
    </>
  );
}

function Menus({ tela, ir, logado }) {
  const [arco, setArco] = React.useState(false);
  const ativo = (k) => (NAV_ATIVO[k].includes(tela) ? 'ativo' : '');
  const botao = (id, nome, alvo) => (
    <button className={`nav-btn ${ativo(alvo || id)}`} onClick={() => { setArco(false); ir(id); }} aria-label={nome} aria-current={ativo(alvo || id) ? 'page' : undefined}>
      <span className="nav-icone"><Icone nome={id === 'entrar' ? 'eu' : id} /></span>
    </button>
  );
  const blog = botao('blog', 'Blog');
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

const TELAS_BLOG = ['blog', 'artigo', 'artigos', 'faq', 'sobre', 'buscar'];
const TELAS_MEMBRO = [...TELAS_BLOG, 'eu', 'ranking', 'frequencia', 'log', 'clubes', 'descobrir', 'estante', 'timer', 'missoes', 'ler', 'avisos', 'perfil'];
const abaDoLink = (l) => (l.startsWith('/blog/') ? `artigo/${l.slice(6)}` : l.startsWith('/clubes') ? 'clubes' : l.startsWith('/descobrir') ? 'descobrir' : l.startsWith('/estante') ? 'estante' : l.startsWith('/missoes') ? 'missoes' : l.startsWith('/ferramentas') ? 'ler' : l.startsWith('/admin') ? 'perfil' : 'eu');

function App() {
  const [usuario, setUsuario] = React.useState(undefined);
  const [esqueci, setEsqueci] = React.useState(false);
  const [tela, setTela] = React.useState(() => location.hash.slice(1) || 'eu');
  const [admAberto, setAdmAberto] = React.useState(false);
  const [modo, setModo] = React.useState(new URLSearchParams(location.search).get('convite') ? 'cadastro' : 'entrar');
  const [aviso, setAviso] = React.useState('');
  const [timer, setTimer] = React.useState({ min: 10, resta: 600, rodando: false });
  const [tema, setTema] = React.useState(() => { try { return localStorage.getItem('tema') || 'claro'; } catch { return 'claro'; } });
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
  const [baseTela, ...restoTela] = tela.split('/');
  const paramTela = restoTela.join('/');
  const atual = logado ? (TELAS_MEMBRO.includes(baseTela) ? baseTela : 'eu') : (TELAS_BLOG.includes(baseTela) || baseTela === 'descobrir' || baseTela === 'entrar' ? baseTela : 'blog');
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
                  <p className="rodape" style={{ marginTop: 24 }}>O Eu escrevi está em fase inicial: se encontrar algo estranho, nos avise. <button type="button" className="btn-texto" onClick={() => ir('faq')}>Ajuda, regras da comunidade e contato</button></p>
                </div>
              </div>
              <div className="tela" hidden={atual !== 'descobrir'}>
                <div className="topo"><span className="marca">Eu escrevi<i>.</i></span></div>
                <PreviaPublica />
              </div>
            </>
          )}

          {usuario !== undefined && usuario !== false && TELAS_BLOG.includes(atual) && <TelasBlog base={atual} param={paramTela} />}

          {usuario && (
            <>
              <div className="tela" hidden={atual !== 'eu'}>
                <TopBar />
                <Leitura usuario={usuario} key={usuario.lista} irLog={() => ir('log')} ativa={atual === 'eu'} />
              </div>
              {atual === 'log' && <TelaLog usuario={usuario} voltar={voltarEu} />}
              {atual === 'frequencia' && <EditarFrequencia voltar={voltarEu} />}
              {atual === 'ranking' && <DetalheRanking tipo={paramTela.split('/')[0]} voltar={() => ir(paramTela.split('/')[1] === 'clubes' ? 'clubes' : 'eu')} />}
              {atual === 'timer' && <Timer t={timer} setT={setTimer} voltar={voltarEu} />}
              {atual === 'missoes' && <Missoes voltar={voltarEu} />}
              {atual === 'ler' && <OQueLer voltar={voltarEu} />}
              {atual === 'avisos' && <TelaAvisos usuario={usuario} voltar={voltarEu} />}
              {atual === 'perfil' && <TelaPerfil usuario={usuario} aoMudar={carregar} sair={sair} voltar={voltarEu} admAberto={admAberto} setAdmAberto={setAdmAberto} />}
              <div hidden={atual !== 'clubes'}>
                <Clubes />
              </div>
              <div hidden={atual !== 'descobrir'}>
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
