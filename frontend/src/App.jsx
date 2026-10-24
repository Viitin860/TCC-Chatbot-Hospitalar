
import { useEffect, useState } from "react";
import "./App.css";

function App() {
  const [mensagem, setMensagem] = useState("Conectando ao servidor...");
  const [status, setStatus] = useState("aguardando");

  useEffect(() => {
    fetch("http://localhost:5000/")
      .then((resposta) => {
        if (!resposta.ok) {
          throw new Error("Erro na resposta do servidor");
        }
        return resposta.json();
      })
      .then((dados) => {
        setMensagem(dados.mensagem);
        setStatus(dados.status);
      })
      .catch(() => {
        setMensagem("Não foi possível conectar ao backend.");
        setStatus("offline");
      });
  }, []);

  return (
    <main style={{ padding: "40px", fontFamily: "Arial" }}>
      <h1>Chatbot Inteligente Hospitalar</h1>
      <h2>Teste de integração React + Flask</h2>

      <p>{mensagem}</p>
      <p>Status: <strong>{status}</strong></p>
    </main>
  );
}

export default App;
