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

function Leitura({ usuario }) {
  const [livros, setLivros] = React.useState([]);
  const [resumo, setResumo] = React.useState(null);
  const [livro, setLivro] = React.useState('');
  const [caps, setCaps] = React.useState('');
  const [data, setData] = React.useState(hojeBr());
  const [msg, setMsg] = React.useState('');
  const [recentes, setRecentes] = React.useState([]);

  const carregar = React.useCallback(async () => {
    const [a, b] = await Promise.all([chamar('/leituras/resumo'), chamar('/leituras')]);
    if (a.ok) setResumo(a.dados);
    if (b.ok) setRecentes(b.dados.leituras);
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
    const iso = dataParaIso(data);
    if (!iso) return setMsg('Use a data no formato DD/MM/AAAA.');
    const body = { data: iso };
    if (comCapitulos) {
      const lista = lerCapitulos(caps);
      if (!lista) return setMsg('Capítulos inválidos. Exemplo: 1-3, 5');
      body.livro = Number(livro);
      body.capitulos = lista;
    }
    const r = await chamar('/leituras', { method: 'POST', body });
    if (!r.ok) return setMsg(r.dados.erro || 'Não foi possível registrar.');
    setMsg(comCapitulos ? `Registrado (${r.dados.registrados} novo(s) neste dia).` : 'Dia marcado.');
    setCaps('');
    carregar();
  }

  async function apagar(id) {
    await chamar('/leituras/' + id, { method: 'DELETE' });
    carregar();
  }

  const nomeDe = (id) => livros.find((l) => l.id === id)?.nome ?? id;
  return (
    <section>
      <h2>Leitura</h2>
      {resumo && (
        <p>
          Dias lidos: <b>{resumo.diasLidos}</b> · Capítulos: <b>{resumo.capitulosLidos}</b> · Bíblia: <b>{resumo.percentualBiblia}%</b>
          <br />
          Livros concluídos em {resumo.temporadaAtual.ano}: <b>{resumo.temporadaAtual.concluidos.length}</b>
          {resumo.temporadaAtual.concluidos.length > 0 && (
            <> ({resumo.temporadaAtual.concluidos.map((c) => `${nomeDe(c.livro)} em ${c.em.split('-').reverse().join('/')}`).join('; ')})</>
          )}
        </p>
      )}
      <Campo rotulo="Data da leitura" value={data} onChange={(e) => setData(mascararData(e.target.value))} inputMode="numeric" />
      <label>
        Livro
        <select style={estilo.campo} value={livro} onChange={(e) => setLivro(e.target.value)}>
          {livros.map((l) => (
            <option key={l.id} value={l.id}>{l.nome} ({l.capitulos})</option>
          ))}
        </select>
      </label>
      <Campo rotulo="Capítulos (ex.: 1-3, 5)" value={caps} onChange={(e) => setCaps(e.target.value)} />
      <button style={estilo.botao} onClick={() => registrar(true)}>Registrar capítulos</button>{' '}
      <button onClick={() => registrar(false)}>Eu li (sem capítulos)</button>
      {msg && <p>{msg}</p>}
      {recentes.length > 0 && (
        <ul>
          {recentes.slice(0, 15).map((l) => (
            <li key={l.id}>
              {l.data.split('-').reverse().join('/')} · {l.nome} {l.capitulo}{' '}
              <button onClick={() => apagar(l.id)}>apagar</button>
            </li>
          ))}
        </ul>
      )}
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
      <h2>Rankings</h2>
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
    </section>
  );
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
    <section>
      <button onClick={abrir}>Sino {dados.naoLidas > 0 ? `(${dados.naoLidas} nova(s))` : ''}</button>
      {aberto && (
        <ul>
          {dados.notificacoes.length === 0 && <li>Nada por aqui.</li>}
          {dados.notificacoes.map((n) => (
            <li key={n.id} style={{ fontWeight: n.lida ? 400 : 700 }}>{n.titulo}{n.corpo ? `: ${n.corpo}` : ''}</li>
          ))}
        </ul>
      )}
    </section>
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
          <Sino />
          <Leitura usuario={usuario} key={usuario.lista} />
          <Rankings />
          <ClubeAno />
          <Perfil usuario={usuario} aoSalvar={carregar} />
          {usuario.papel === 'admin' && <EmailTeste />}
          <Convites />
        </>
      )}
    </main>
  );
}

createRoot(document.getElementById('root')).render(<App />);
