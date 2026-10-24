
import { useState } from "react";
import "./App.css";

function App() {
  const [mensagens, setMensagens] = useState([
    {
      id: 1,
      autor: "bot",
      texto: "Olá! Sou o assistente virtual de suporte hospitalar. Como posso ajudar?"
    }
  ]);

  const [entrada, setEntrada] = useState("");

async function enviarMensagem(evento) {
  evento.preventDefault();

  const texto = entrada.trim();
  if (!texto) return;

  const novaMensagem = {
    id: crypto.randomUUID(),
    autor: "usuario",
    texto
  };

  setMensagens((anteriores) => [...anteriores, novaMensagem]);
  setEntrada("");

  try {
    const resposta = await fetch("http://localhost:5000/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ mensagem: texto })
    });

    const dados = await resposta.json();

    if (!resposta.ok) {
      throw new Error(dados.erro || "Erro no servidor");
    }

    setMensagens((anteriores) => [
      ...anteriores,
      {
        id: crypto.randomUUID(),
        autor: "bot",
        texto: dados.resposta
      }
    ]);
  } catch (erro) {
    console.error(erro);

    setMensagens((anteriores) => [
      ...anteriores,
      {
        id: crypto.randomUUID(),
        autor: "bot",
        texto: "Não foi possível conectar ao servidor. Tente novamente."
      }
    ]);
  }
}

  return (
    <div className="app">
      <header className="cabecalho">
        <div className="logo">+</div>
        <div>
          <h1>Chatbot Hospitalar</h1>
          <p>Assistente Inteligente de Suporte de TI</p>
        </div>
      </header>

      <main className="chat">
        <div className="mensagens">
          {mensagens.map((mensagem) => (
            <div
              key={mensagem.id}
              className={`mensagem ${mensagem.autor}`}
            >
              {mensagem.texto}
            </div>
          ))}
        </div>

        <form className="formulario" onSubmit={enviarMensagem}>
          <input
            type="text"
            placeholder="Descreva seu problema de TI..."
            value={entrada}
            onChange={(evento) => setEntrada(evento.target.value)}
          />

          <button type="submit" disabled={!entrada.trim()}>
            Enviar
          </button>
        </form>
      </main>

      <footer className="rodape">
        Protótipo acadêmico — Suporte de TI Hospitalar
      </footer>
    </div>
  );
}

export default App;
