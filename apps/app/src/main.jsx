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
  botao: { background: 'var(--lima)', color: '#303044' },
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

const CORES_DIA = ['#75d6b0', '#b99af7', '#75d9d2', '#ffe49a', '#d9e85b', '#ff9b91', '#f4c9d8'];
const SEMANA = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const isoDe = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hojeIso = () => dataParaIso(hojeBr());

function Leitura({ usuario, irMissoes }) {
  const [livros, setLivros] = React.useState([]);
  const [resumo, setResumo] = React.useState(null);
  const [livro, setLivro] = React.useState('');
  const [sel, setSel] = React.useState([]);
  const [data, setData] = React.useState(hojeBr());
  const [msg, setMsg] = React.useState('');
  const [recentes, setRecentes] = React.useState([]);
  const [manuais, setManuais] = React.useState([]);
  const [dias, setDias] = React.useState([]);
  const [mes, setMes] = React.useState(false);
  const [form, setForm] = React.useState(false);
  const [lista, setLista] = React.useState(null);

  const carregar = React.useCallback(async () => {
    const hoje = new Date();
    const mesAtual = isoDe(hoje).slice(0, 7);
    const anterior = isoDe(new Date(hoje.getFullYear(), hoje.getMonth() - 1, 15)).slice(0, 7);
    const [a, b, m1, m2] = await Promise.all([chamar('/leituras/resumo'), chamar('/leituras'), chamar(`/leituras/dias?mes=${mesAtual}`), chamar(`/leituras/dias?mes=${anterior}`)]);
    if (a.ok) setResumo(a.dados);
    if (b.ok) setRecentes(b.dados.leituras);
    setManuais([...(m2.ok ? m2.dados.manuais : []), ...(m1.ok ? m1.dados.manuais : [])]);
    setDias([...(m2.ok ? m2.dados.dias : []), ...(m1.ok ? m1.dados.dias : [])]);
  }, []);

  React.useEffect(() => {
    chamar('/biblia/livros?lista=' + usuario.lista).then((r) => {
      if (r.ok) {
        setLivros(r.dados.livros);
        setLivro(String(r.dados.livros[0]?.id ?? ''));
      }
    });
    carregar();
  }, [usuario.lista, carregar]);

  async function registrar(comCapitulos) {
    setMsg('');
    const iso = comCapitulos ? dataParaIso(data) : hojeIso();
    if (!iso) return setMsg('Use a data no formato DD/MM/AAAA.');
    const body = { data: iso };
    if (comCapitulos) {
      if (sel.length === 0) return setMsg('Toque nos capítulos que você leu.');
      body.livro = Number(livro);
      body.capitulos = sel;
    }
    const r = await chamar('/leituras', { method: 'POST', body });
    if (!r.ok) return setMsg(r.dados.erro || 'Não foi possível registrar.');
    setMsg(comCapitulos ? `Registrado (${r.dados.registrados} novo(s) neste dia).` : 'Dia marcado. Que bom!');
    if (comCapitulos) { setSel([]); setForm(false); }
    carregar();
    window.dispatchEvent(new Event('leitura-registrada'));
  }
  async function apagar(id) {
    await chamar('/leituras/' + id, { method: 'DELETE' });
    carregar();
  }
  async function desmarcarDia(iso) {
    if (!window.confirm(`Desmarcar o dia ${iso.split('-').reverse().join('/')}? Capítulos registrados nesse dia continuam valendo.`)) return;
    await chamar(`/leituras/dia/${iso}`, { method: 'DELETE' });
    carregar();
  }

  const nomeDe = (id) => livros.find((l) => l.id === id)?.nome ?? id;
  const livroAtual = livros.find((l) => String(l.id) === livro);
  const lidoSet = new Set(dias);
  const hoje = new Date();
  const diaSemana = (hoje.getDay() + 6) % 7;
  const inicioSemana = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - diaSemana);
  const semana = Array.from({ length: 7 }, (_, i) => new Date(inicioSemana.getFullYear(), inicioSemana.getMonth(), inicioSemana.getDate() + i));
  const celebrados = semana.filter((d) => lidoSet.has(isoDe(d))).length;
  const primeiroMes = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
  const vaziosMes = (primeiroMes.getDay() + 6) % 7;
  const diasNoMes = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0).getDate();
  const bolha = (d, i) => {
    const iso = isoDe(d);
    const lido = lidoSet.has(iso);
    return (
      <div key={iso}>
        <div className={`dia-bolha ${lido ? 'lido' : ''} ${iso === hojeIso() ? 'hoje' : ''}`} style={lido ? { background: CORES_DIA[i % CORES_DIA.length] } : undefined}>{lido ? '✓' : ''}</div>
      </div>
    );
  };
  return (
    <section>
      <div className="grade2 acoes-leitura">
        <button className="c-menta" style={{ background: 'var(--menta)' }} onClick={() => registrar(false)}>Eu li ✓<small>1 clique · frequência</small></button>
        <button style={{ background: 'var(--lima)' }} onClick={() => setForm(!form)}>+ Capítulos<small>livro + vários cap.</small></button>
      </div>
      {msg && <p style={{ marginTop: 10 }}>{msg}</p>}

      {form && (
        <div className="cartao">
          <Campo rotulo="Data da leitura" value={data} onChange={(e) => setData(mascararData(e.target.value))} inputMode="numeric" />
          <label>
            Livro
            <select value={livro} onChange={(e) => { setLivro(e.target.value); setSel([]); }}>
              {livros.map((l) => <option key={l.id} value={l.id}>{l.nome} ({l.capitulos})</option>)}
            </select>
          </label>
          <small>Toque nos capítulos que você leu</small>
          <div className="caps">
            {Array.from({ length: livroAtual?.capitulos ?? 0 }, (_, i) => i + 1).map((n) => (
              <button key={n} className={sel.includes(n) ? 'on' : ''} onClick={() => setSel(sel.includes(n) ? sel.filter((x) => x !== n) : [...sel, n].sort((a, b) => a - b))}>{n}</button>
            ))}
          </div>
          <button className="primario" onClick={() => registrar(true)}>Salvar leitura{sel.length ? ` (${sel.length})` : ''}</button>
        </div>
      )}

      <div className="cartao">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <strong>Sua semana</strong>
            <br /><small>{celebrados} {celebrados === 1 ? 'dia celebrado' : 'dias celebrados'}</small>
          </div>
          <button onClick={() => setMes(!mes)}>{mes ? '▲ Semana' : '▼ Mês'}</button>
        </div>
        {!mes ? (
          <div className="semana">
            {semana.map((d, i) => <div key={i}>{bolha(d, i)}{SEMANA[i]}</div>)}
          </div>
        ) : (
          <div className="mes">
            {SEMANA.map((x) => <div key={x} className="cab">{x}</div>)}
            {Array.from({ length: vaziosMes }, (_, i) => <div key={`v${i}`} />)}
            {Array.from({ length: diasNoMes }, (_, i) => bolha(new Date(hoje.getFullYear(), hoje.getMonth(), i + 1), i))}
          </div>
        )}
      </div>

      {resumo && (
        <>
          <div className="grade2">
            <div className="pastel c-verde"><div className="numero-grande">{resumo.diasLidos}</div><small>dias lidos</small></div>
            <div className="pastel c-lavanda"><div className="numero-grande">{resumo.capitulosLidos}</div><small>capítulos</small></div>
          </div>
          <details>
            <summary>Minha leitura · Bíblia {resumo.percentualBiblia}%</summary>
            <p>
              Livros concluídos em {resumo.temporadaAtual.ano}: <b>{resumo.temporadaAtual.concluidos.length}</b>
              {resumo.temporadaAtual.concluidos.length > 0 && (
                <> ({resumo.temporadaAtual.concluidos.map((c) => `${nomeDe(c.livro)} em ${c.em.split('-').reverse().join('/')}`).join('; ')})</>
              )}
            </p>
            {manuais.length > 0 && (
              <p>
                Dias marcados com "Eu li":{' '}
                {manuais.map((d) => (
                  <span key={d} style={{ marginRight: 8 }}>{d.split('-').reverse().join('/')} <button onClick={() => desmarcarDia(d)}>desmarcar</button></span>
                ))}
              </p>
            )}
            {recentes.length > 0 && (
              <ul>
                {recentes.slice(0, 15).map((l) => (
                  <li key={l.id}>{l.data.split('-').reverse().join('/')} · {l.nome} {l.capitulo} <button onClick={() => apagar(l.id)}>apagar</button></li>
                ))}
              </ul>
            )}
          </details>
        </>
      )}
      <button className="pastel c-turquesa" style={{ cursor: 'pointer' }} onClick={irMissoes}><h3>Missões</h3><small>Uma pequena missão por vez, com leveza</small></button>
    </section>
  );
}

function Rankings() {
  const [opt, setOpt] = React.useState(null);
  const [tipo, setTipo] = React.useState('frequencia');
  const [periodo, setPeriodo] = React.useState('semana');
  const [dados, setDados] = React.useState(null);

  const carregar = React.useCallback(async () => {
    const r = await chamar(`/rankings/${tipo}?periodo=${periodo}`);
    setDados(r.ok ? r.dados : null);
  }, [tipo, periodo]);

  React.useEffect(() => {
    chamar('/rankings/participacao').then((r) => r.ok && setOpt(r.dados));
  }, []);
  React.useEffect(() => {
    carregar();
  }, [carregar]);

  async function mudar(campo, valor) {
    const novo = { ...opt, [campo]: valor };
    setOpt(novo);
    await chamar('/rankings/participacao', { method: 'PUT', body: novo });
    carregar();
  }
  const br = (iso) => iso.split('-').reverse().join('/');
  return (
    <section>
      <details className="pastel c-rosa" style={{ border: 0 }}>
      <summary>Rankings globais {dados ? `· Você: ${dados.minhaPosicao?.posicao ?? '–'}º` : ''}</summary>
      {opt && (
        <p>
          <label><input type="checkbox" checked={opt.frequencia} onChange={(e) => mudar('frequencia', e.target.checked)} /> Participar do ranking de Frequência</label>
          <br />
          <label><input type="checkbox" checked={opt.livros} onChange={(e) => mudar('livros', e.target.checked)} /> Participar do ranking de Livros</label>
        </p>
      )}
      <p>
        {['frequencia', 'livros'].map((t) => (
          <button key={t} onClick={() => setTipo(t)} disabled={tipo === t}>{t === 'frequencia' ? 'Frequência' : 'Livros'}</button>
        ))}{' '}
        {['semana', 'mes', 'ano'].map((p) => (
          <button key={p} onClick={() => setPeriodo(p)} disabled={periodo === p}>{p === 'mes' ? 'Mês' : p === 'semana' ? 'Semana' : 'Ano'}</button>
        ))}
      </p>
      {dados && (
        <div>
          <p>
            {br(dados.inicio)} a {br(dados.fim)} {dados.aberto ? '(em andamento)' : '(encerrado)'} · Meu total: <b>{dados.meuValor}</b>
          </p>
          {dados.oculto ? (
            <p>O ranking anual aparece em 1º de janeiro. Os seus totais ficam sempre visíveis.</p>
          ) : (
            <>
              {dados.podio.length === 0 && <p>Ninguém no ranking neste período ainda.</p>}
              <ol style={{ listStyle: 'none', padding: 0 }}>
                {dados.podio.map((x) => (
                  <li key={x.username} style={{ fontWeight: x.eu ? 700 : 400 }}>{x.posicao}º {x.nome} (@{x.username}): {x.valor}</li>
                ))}
              </ol>
              {dados.minhaPosicao && dados.minhaPosicao.posicao > 3 && (
                <p>Você: {dados.minhaPosicao.posicao}º com {dados.minhaPosicao.valor}</p>
              )}
              {!dados.aberto && dados.destaque?.length > 0 && <p>Destaque: {dados.destaque.join(', ')}</p>}
            </>
          )}
        </div>
      )}
      </details>
    </section>
  );
}

const UsuarioCtx = React.createContext(null);

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data && e.data.link) window.dispatchEvent(new CustomEvent('abrir-link', { detail: e.data.link }));
  });
}

function Sino() {
  const [dados, setDados] = React.useState(null);
  const [aberto, setAberto] = React.useState(false);
  const carregar = React.useCallback(async () => {
    const r = await chamar('/notificacoes');
    if (r.ok) setDados(r.dados);
  }, []);
  React.useEffect(() => {
    carregar();
  }, [carregar]);
  async function abrir() {
    const novo = !aberto;
    setAberto(novo);
    if (novo && dados?.naoLidas > 0) {
      await chamar('/notificacoes/lidas', { method: 'POST', body: {} });
      setTimeout(carregar, 1500);
    }
  }
  if (!dados) return null;
  return (
    <div className="sino">
      <button className="redondo" onClick={abrir} aria-label={dados.naoLidas > 0 ? `Notificações (${dados.naoLidas} novas)` : 'Notificações'} aria-expanded={aberto}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9a6 6 0 1 1 12 0c0 5 2 6.5 2 6.5H4S6 14 6 9z" /><path d="M10 19a2 2 0 0 0 4 0" /></svg>
        {dados.naoLidas > 0 && <span className="bolinha">{dados.naoLidas}</span>}
      </button>
      {aberto && (
        <div className="painel" role="dialog" aria-label="Notificações">
          {dados.notificacoes.length > 0 && (
            <button className="sutil" onClick={async () => { await chamar('/notificacoes', { method: 'DELETE' }); carregar(); }}>Limpar notificações</button>
          )}
          <ul>
            {dados.notificacoes.length === 0 && <li>Nada por aqui.</li>}
            {dados.notificacoes.map((n) => (
              <li key={n.id} style={{ fontWeight: n.lida ? 400 : 700 }}>
                {n.link ? (
                  <a href="#" onClick={(e) => { e.preventDefault(); setAberto(false); window.dispatchEvent(new CustomEvent('abrir-link', { detail: n.link })); }}>
                    {n.titulo}{n.corpo ? `: ${n.corpo}` : ''}
                  </a>
                ) : (
                  <>{n.titulo}{n.corpo ? `: ${n.corpo}` : ''}</>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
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

function Missoes() {
  const [aberto, setAberto] = React.useState(true);
  const [atual, setAtual] = React.useState(null);
  const [proposta, setProposta] = React.useState(null);
  const [msg, setMsg] = React.useState('');
  const [badge, setBadge] = React.useState(null);
  const [con, setCon] = React.useState(null);

  const carregar = React.useCallback(async () => {
    const [a, c] = await Promise.all([chamar('/missoes/atual'), chamar('/missoes/conquistas')]);
    if (a.ok) setAtual(a.dados.missao);
    if (c.ok) setCon(c.dados);
  }, []);
  React.useEffect(() => { if (aberto) carregar(); }, [aberto, carregar]);

  if (!aberto) return <p><button onClick={() => setAberto(true)}>Missões</button></p>;

  async function sortear(excluir) {
    setMsg('');
    const r = await chamar('/missoes/sortear', { method: 'POST', body: { excluir: excluir ?? null } });
    if (r.ok) setProposta(r.dados.proposta); else setMsg(r.dados.erro || 'Erro.');
  }
  async function aceitar() {
    const r = await chamar('/missoes/aceitar', { method: 'POST', body: { id: proposta.id } });
    if (r.ok) { setAtual(r.dados.missao); setProposta(null); setBadge(null); setMsg(''); } else setMsg(r.dados.erro || 'Erro.');
  }
  async function concluir() {
    const r = await chamar('/missoes/concluir', { method: 'POST' });
    if (!r.ok) return setMsg(r.dados.erro || 'Erro.');
    setAtual(null);
    setBadge(r.dados.badge);
    setMsg(`Missão de ${r.dados.rotuloCategoria} concluída. Que bom!`);
    carregar();
  }
  async function desistir() {
    await chamar('/missoes/desistir', { method: 'POST' });
    setAtual(null); setMsg('Tudo bem, sem pressa.'); carregar();
  }

  return (
    <section>
      <h2>Missões</h2>
      {atual && (
        <div className="pastel c-turquesa">
          <span className="pilula">Em andamento</span>
          <h3 style={{ fontSize: '1.2rem' }}>{atual.texto}</h3>
          <button className="primario" onClick={concluir}>Concluir</button> <button onClick={desistir}>Desistir</button>
        </div>
      )}
      {!atual && !proposta && <div className="pastel c-lavanda"><h3>Que tal uma pequena missão?</h3><p>Uma de cada vez, sem pressa.</p><button className="primario" onClick={() => sortear(null)}>Sortear uma missão</button></div>}
      {!atual && proposta && (
        <div className="pastel c-lavanda">
          <h3 style={{ fontSize: '1.2rem' }}>{proposta.texto}</h3>
          <button className="primario" onClick={aceitar}>Aceitar</button> <button onClick={() => sortear(proposta.id)}>Sortear outra</button> <button onClick={() => { setProposta(null); }}>Ignorar</button>
        </div>
      )}
      {msg && <p>{msg}</p>}
      {badge && (
        <div className="cartao" style={{ textAlign: 'center' }}>
          <div className="badge nova"><img src={`/badges/${badge.categoria}-${badge.marco}.webp`} alt="" style={{ maxWidth: 150 }} /></div>
          <strong>Nova conquista: {badge.rotuloCategoria}, marco {badge.marco}!</strong>
        </div>
      )}
      {con && (
        <>
          <h3>Minhas conquistas ({con.total} de {con.possiveis})</h3>
          <div className="badges">
            {con.badges.map((b) => (
              <div key={b.categoria + b.marco} className={`badge ${b.conquistada ? '' : 'trancada'}`}>
                <img src={`/badges/${b.categoria}-${b.marco}.webp`} alt="" loading="lazy" />
                {b.rotuloCategoria}
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function OQueLer() {
  const [ref, setRef] = React.useState(null);
  const [flut, setFlut] = React.useState([]);
  const [msg, setMsg] = React.useState('');
  async function sortear() {
    const r = await chamar('/ferramentas/o-que-ler', { method: 'POST' });
    if (r.ok) { setRef(r.dados.referencia); setFlut(r.dados.flutuantes); setMsg(''); } else setMsg(r.dados.erro || 'Erro.');
  }
  const CORES = ['#8e82c9', '#7f9e8d', '#90a2d4', '#a99ce0'];
  return (
    <section>
      <h2>O que vou ler hoje?</h2>
      <div className="cartao">
        <div className="flutuantes">
          {flut.length === 0 && <small>Toque em Sortear e deixe a Palavra te surpreender.</small>}
          {flut.map((f, i) => <span key={f + i} style={{ background: CORES[i % 4], animationDelay: `${i * 0.25}s` }}>{f}</span>)}
        </div>
        {ref && <p className="sorteado">{ref}</p>}
        <button className="primario" style={{ width: '100%' }} onClick={sortear}>Sortear</button>
        {msg && <p>{msg}</p>}
      </div>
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

function Timer() {
  const [aberto, setAberto] = React.useState(true);
  const [fim, setFim] = React.useState(null);
  const [resta, setResta] = React.useState(0);
  const [custom, setCustom] = React.useState('');
  React.useEffect(() => {
    if (!fim) return undefined;
    const t = setInterval(() => {
      const r = Math.max(0, Math.round((fim - Date.now()) / 1000));
      setResta(r);
      if (r === 0) {
        setFim(null);
        try { navigator.vibrate?.([300, 100, 300]); } catch { /* sem vibração */ }
      }
    }, 250);
    return () => clearInterval(t);
  }, [fim]);
  function iniciar(min) {
    const m = Number(min);
    if (!m || m < 1 || m > 180) return;
    setResta(m * 60);
    setFim(Date.now() + m * 60_000);
  }
  const mm = String(Math.floor(resta / 60)).padStart(2, '0');
  const ss = String(resta % 60).padStart(2, '0');
  const total = React.useRef(0);
  if (fim && resta > total.current) total.current = resta;
  const frac = fim && total.current ? resta / total.current : 0;
  const R = 96;
  return (
    <section>
      <h2>Timer</h2>
      <div className="cartao" style={{ background: '#8fa8e8', color: '#303044', textAlign: 'center', border: 0 }}>
        <div className="timer-anel">
          <svg width="220" height="220" viewBox="0 0 220 220">
            <circle cx="110" cy="110" r={R} fill="none" stroke="rgba(255,255,255,.35)" strokeWidth="10" />
            <circle cx="110" cy="110" r={R} fill="none" stroke="#fff" strokeWidth="10" strokeLinecap="round" strokeDasharray={2 * Math.PI * R} strokeDashoffset={2 * Math.PI * R * (1 - frac)} style={{ transition: 'stroke-dashoffset .3s linear' }} />
          </svg>
          <div className="tempo">{mm}:{ss}</div>
        </div>
        {fim ? <button className="primario" onClick={() => { setFim(null); setResta(0); total.current = 0; }}>Parar</button> : (
          <>
            <p>{[5, 10, 15, 20].map((m) => <button key={m} onClick={() => iniciar(m)} style={{ background: 'rgba(255,255,255,.6)', marginRight: 6 }}>{m} min</button>)}</p>
            <input type="number" min="1" max="180" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Outro tempo (min)" style={{ width: 170, textAlign: 'center' }} /> <button className="primario" onClick={() => iniciar(custom)}>Iniciar</button>
          </>
        )}
      </div>
    </section>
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

const ABAS_MEMBRO = [['eu', 'Eu'], ['clubes', 'Clubes'], ['descobrir', 'Descobrir']];
const ABAS_VISITANTE = [['descobrir', 'Descobrir'], ['eu', 'Entrar']];
const abaDoLink = (l) => (l.startsWith('/clubes') ? 'clubes' : l.startsWith('/descobrir') || l.startsWith('/estante') ? 'descobrir' : l.startsWith('/missoes') || l.startsWith('/ferramentas') ? 'mais' : 'eu');

const Icone = ({ nome }) => {
  const p = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
  if (nome === 'blog') return <svg {...p}><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4z" /><path d="M5 17a3 3 0 0 1 3-3h11" /></svg>;
  if (nome === 'eu') return <svg {...p}><circle cx="12" cy="8" r="3.5" /><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5" /></svg>;
  if (nome === 'clubes') return <svg {...p}><circle cx="9" cy="8.5" r="3" /><path d="M3 19c.6-3 3-4.6 6-4.6s5.4 1.6 6 4.6" /><path d="M16 5.8a3 3 0 0 1 0 5.4M18 14.6c1.8.6 2.7 2.100 3 4.400" /></svg>;
  if (nome === 'descobrir') return <svg {...p}><circle cx="12" cy="12" r="9" /><path d="M15.500 8.500l-2 5-5 2 2-5z" /></svg>;
  if (nome === 'timer') return <svg {...p}><circle cx="12" cy="13" r="7.500" /><path d="M12 9v4l2.500 1.500M9.500 3h5" /></svg>;
  if (nome === 'missoes') return <svg {...p}><path d="M12 3l2.600 5.400 5.900.8-4.300 4.100 1 5.800L12 16.300 6.800 19.100l1-5.800L3.500 9.200l5.900-.8z" /></svg>;
  if (nome === 'ler') return <svg {...p}><path d="M3 5.500c3-1.500 6-1.500 9 .5 3-2 6-2 9-.5V19c-3-1.500-6-1.500-9 .5-3-2-6-2-9-.5z" /><path d="M12 6v13.500" /></svg>;
  if (nome === 'lua') return <svg {...p}><path d="M20 14.500A8 8 0 0 1 9.500 4 8 8 0 1 0 20 14.500z" /></svg>;
  if (nome === 'sol') return <svg {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400" /></svg>;
  return null;
};

const FERRAMENTAS = [['timer', 'Timer'], ['missoes', 'Missões'], ['ler', 'O que ler?']];

function Menus({ abas, aba, ir, qual, logado, abrirFerramenta }) {
  const [arco, setArco] = React.useState(false);
  if (qual === 'alto') {
    return (
      <nav className="menu-alto" aria-label="Menu">
        <a href="https://euescrevi.com/">Blog</a>
        {abas.map(([id, nome]) => (
          <button key={id} className={aba === id ? 'ativo' : ''} onClick={() => ir(id)} aria-current={aba === id ? 'page' : undefined}>{nome}</button>
        ))}
        {logado && <button className={aba === 'mais' ? 'ativo' : ''} onClick={() => ir('mais')}>Ferramentas</button>}
      </nav>
    );
  }
  const item = (id, nome) => (
    <button key={id} className={`item ${aba === id ? 'ativo' : ''}`} onClick={() => ir(id)} aria-current={aba === id ? 'page' : undefined} aria-label={nome}>
      <Icone nome={id} /><span>{nome}</span>
    </button>
  );
  return (
    <>
      {arco && (
        <>
          <div className="arco-fundo" onClick={() => setArco(false)} />
          <div className="arco" role="menu">
            {FERRAMENTAS.map(([id, nome]) => (
              <button key={id} role="menuitem" onClick={() => { setArco(false); abrirFerramenta(id); }}>
                <Icone nome={id === 'ler' ? 'ler' : id} />{nome}
              </button>
            ))}
          </div>
        </>
      )}
      <nav className="menu-baixo" aria-label="Menu">
        <a className="item" href="https://euescrevi.com/" aria-label="Blog"><Icone nome="blog" /></a>
        {logado ? (
          <>
            {item('eu', 'Eu')}
            <div className="fab-vao">
              <button className={`fab ${arco ? 'aberto' : ''}`} onClick={() => setArco(!arco)} aria-label="Ferramentas" aria-expanded={arco}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.600" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
              </button>
            </div>
            {item('clubes', 'Clubes')}
            {item('descobrir', 'Descobrir')}
          </>
        ) : (
          <>
            {item('descobrir', 'Descobrir')}
            {item('eu', 'Entrar')}
          </>
        )}
      </nav>
    </>
  );
}

function App() {
  const [usuario, setUsuario] = React.useState(undefined);
  const [esqueci, setEsqueci] = React.useState(false);
  const [aba, setAbaEstado] = React.useState(() => location.hash.slice(1) || 'eu');
  const [admAberto, setAdmAberto] = React.useState(false);
  const [ferramenta, setFerramenta] = React.useState('timer');
  const [tema, setTema] = React.useState(() => { try { return localStorage.getItem('tema') || (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro'); } catch { return 'claro'; } });
  React.useEffect(() => {
    document.documentElement.dataset.tema = tema;
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', tema === 'escuro' ? '#252638' : '#ffffff');
    try { localStorage.setItem('tema', tema); } catch { /* sem armazenamento */ }
  }, [tema]);
  const abrirFerramenta = React.useCallback((id) => { setFerramenta(id); setAbaEstado('mais'); history.replaceState(null, '', '#mais'); window.scrollTo({ top: 0 }); }, []);
  const [modo, setModo] = React.useState(new URLSearchParams(location.search).get('convite') ? 'cadastro' : 'entrar');
  const carregar = React.useCallback(async () => {
    const r = await chamar('/eu');
    setUsuario(r.ok ? r.dados.usuario : r.status === 401 ? null : false);
  }, []);
  React.useEffect(() => { carregar(); }, [carregar]);
  const ir = React.useCallback((id) => {
    setAbaEstado(id);
    history.replaceState(null, '', `#${id}`);
    window.scrollTo({ top: 0 });
  }, []);
  React.useEffect(() => {
    function ao(e) {
      const l = String(e.detail);
      setAbaEstado(abaDoLink(l));
      if (l.startsWith('/admin')) setAdmAberto(true);
    }
    window.addEventListener('abrir-link', ao);
    return () => window.removeEventListener('abrir-link', ao);
  }, []);
  async function sair() {
    await chamar('/auth/sair', { method: 'POST' });
    setUsuario(null);
    ir('eu');
  }
  if (new URLSearchParams(location.search).get('redefinir')) {
    return (
      <div className="miolo">
        <div className="entrada">
          <div className="logo">Eu escrevi<i>.</i></div>
          <Redefinir />
        </div>
      </div>
    );
  }
  const abas = usuario ? ABAS_MEMBRO : ABAS_VISITANTE;
  const abaAtual = abas.some(([id]) => id === aba) || (usuario && (aba === 'mais' || aba === 'perfil')) ? aba : 'eu';
  const rodape = (
    <p className="rodape">
      O Eu escrevi está em fase inicial: se encontrar algo estranho, nos avise.{' '}
      <a href="https://euescrevi.com/faq/">Ajuda, regras da comunidade e contato</a>
    </p>
  );
  return (
    <UsuarioCtx.Provider value={usuario || null}>
      <header className="topo">
        <div className="topo-miolo">
          <a className="marca" href="/">Eu escrevi<i>.</i></a>
          <Menus abas={abas} aba={abaAtual} ir={ir} qual="alto" logado={!!usuario} />
          <button className="redondo" onClick={() => setTema(tema === 'escuro' ? 'claro' : 'escuro')} aria-label={tema === 'escuro' ? 'Usar tema claro' : 'Usar tema escuro'}><Icone nome={tema === 'escuro' ? 'sol' : 'lua'} /></button>
          {usuario && <Sino />}
          {usuario && <button className="redondo avatar" onClick={() => ir('perfil')} aria-label="Meu perfil">{(usuario.nome || '?').trim()[0]?.toUpperCase()}</button>}
        </div>
      </header>
      <main className="miolo">
        {usuario === undefined && <p>Carregando…</p>}
        {usuario === false && <p className="erro">A API não respondeu. Tente de novo em instantes.</p>}

        {usuario === null && (
          <>
            <div hidden={abaAtual !== 'eu'}>
              <div className="entrada">
                <div className="logo">Eu escrevi<i>.</i></div>
                <p className="frase">Leia sua Bíblia. Registre aqui. Caminhe com amigos.</p>
                <div className="alternar">
                  <button onClick={() => { setModo('entrar'); setEsqueci(false); }} disabled={modo === 'entrar' && !esqueci}>Entrar</button>
                  <button onClick={() => setModo('cadastro')} disabled={modo === 'cadastro'}>Criar conta</button>
                </div>
                {esqueci ? (
                  <EsqueciSenha voltar={() => setEsqueci(false)} />
                ) : modo === 'entrar' ? (
                  <>
                    <Entrar aoEntrar={carregar} />
                    <p><button type="button" className="sutil" onClick={() => setEsqueci(true)}>Esqueci minha senha</button></p>
                  </>
                ) : (
                  <Cadastro aoEntrar={carregar} />
                )}
                <PedirConvite />
              </div>
            </div>
            <div hidden={abaAtual !== 'descobrir'}><PreviaPublica /></div>
          </>
        )}

        {usuario && (
          <>
            <div hidden={abaAtual !== 'eu'}>
              <h1 className="saudacao">Oi, {usuario.nome.split(' ')[0]}!</h1>
              <p className="sub">Um dia de cada vez, com Jesus. Não é competição.</p>
              <Leitura usuario={usuario} key={usuario.lista} irMissoes={() => abrirFerramenta('missoes')} />
              <Rankings />
            </div>
            <div hidden={abaAtual !== 'perfil'}>
              <h1 className="saudacao">{usuario.nome}</h1>
              <p className="sub">@{usuario.username}{usuario.papel === 'admin' ? ' · administração' : ''}</p>
              <section>
                <div className="cartao">
                  <h3 style={{ marginTop: 0 }}>Aparência</h3>
                  <button onClick={() => setTema('claro')} disabled={tema === 'claro'}>Claro</button>{' '}
                  <button onClick={() => setTema('escuro')} disabled={tema === 'escuro'}>Escuro</button>
                </div>
              </section>
              <Avisos usuario={usuario} />
              <Perfil usuario={usuario} aoSalvar={carregar} />
              <Convites />
              <ExcluirConta usuario={usuario} aoMudar={carregar} />
              <p><button onClick={sair}>Sair</button></p>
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
            </div>
            <div hidden={abaAtual !== 'mais'}>
              <div className="alternar">
                {FERRAMENTAS.map(([id, nome]) => <button key={id} onClick={() => setFerramenta(id)} disabled={ferramenta === id}>{nome}</button>)}
              </div>
              {ferramenta === 'timer' && <Timer />}
              {ferramenta === 'missoes' && <Missoes />}
              {ferramenta === 'ler' && <OQueLer />}
            </div>
            <div hidden={abaAtual !== 'clubes'}>
              <h1 className="saudacao">Clubes</h1>
              <p className="sub">Caminhar junto é mais leve. Não é competição.</p>
              <ClubeAno />
              <Clubes />
            </div>
            <div hidden={abaAtual !== 'descobrir'}>
              <h1 className="saudacao">Descobrir</h1>
              <p className="sub">Livros, filmes, séries e músicas que edificam, recomendados pela comunidade.</p>
              <Descobrir />
              <Estante />
            </div>
            <ConviteNotificacoes />
          </>
        )}
        {rodape}
      </main>
      <Menus abas={abas} aba={abaAtual} ir={ir} qual="baixo" logado={!!usuario} abrirFerramenta={abrirFerramenta} />
    </UsuarioCtx.Provider>
  );
}

createRoot(document.getElementById('root')).render(<App />);
