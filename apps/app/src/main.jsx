import React from 'react';
import { createRoot } from 'react-dom/client';

const API = import.meta.env.VITE_API_URL || 'https://api.euescrevi.com';

function App() {
  const [api, setApi] = React.useState('consultando a API…');
  React.useEffect(() => {
    fetch(API + '/')
      .then((r) => r.json())
      .then((d) => setApi(d.mensagem))
      .catch(() => setApi('API ainda não respondeu'));
  }, []);
  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', padding: 24 }}>
      <h1>Eu escrevi</h1>
      <p>App (olá mundo).</p>
      <p>Resposta da API: {api}</p>
    </main>
  );
}

createRoot(document.getElementById('root')).render(<App />);
