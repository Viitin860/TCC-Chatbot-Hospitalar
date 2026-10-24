
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import "./App.css";

function App() {
  // Historico de mensagens da conversa
  const [mensagens, setMensagens] = useState([
    {
      id: crypto.randomUUID(),
      autor: "bot",
      texto:
        "Olá! Sou o assistente virtual de suporte hospitalar. Como posso ajudar?"
    }
  ]);

  // Texto digitado pelo usuario
  const [entrada, setEntrada] = useState("");

  // Indica quando a IA esta processando uma resposta
  const [carregando, setCarregando] = useState(false);

  // Envia a mensagem para o backend Flask
  async function enviarMensagem(evento) {
    evento.preventDefault();

    const texto = entrada.trim();

    // Evita mensagens vazias ou envios simultaneos
    if (!texto || carregando) return;

    setCarregando(true);

    const novaMensagem = {
      id: crypto.randomUUID(),
      autor: "usuario",
      texto: texto
    };

    // Exibe imediatamente a mensagem do usuario
    setMensagens((anteriores) => [
      ...anteriores,
      novaMensagem
    ]);

    setEntrada("");

    try {
      // Envia a mensagem para o Flask
      const resposta = await fetch("http://localhost:5000/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          mensagem: texto
        })
      });

      const dados = await resposta.json();

      if (!resposta.ok) {
        throw new Error(
          dados.erro || "Erro ao consultar o servidor."
        );
      }

      // Adiciona a resposta gerada pelo Gemini
      setMensagens((anteriores) => [
        ...anteriores,
        {
          id: crypto.randomUUID(),
          autor: "bot",
          texto: dados.resposta
        }
      ]);

    } catch (erro) {
      console.error("Erro ao enviar mensagem:", erro);

      // Exibe uma mensagem amigavel em caso de erro
      setMensagens((anteriores) => [
        ...anteriores,
        {
          id: crypto.randomUUID(),
          autor: "bot",
          texto:
            "Não foi possível obter uma resposta no momento. " +
            "Verifique a conexão e tente novamente."
        }
      ]);

    } finally {
      // Finaliza o indicador de carregamento
      setCarregando(false);
    }
  }

  return (
    <div className="app">
      {/* Cabecalho do sistema */}
      <header className="cabecalho">
        <div className="logo">+</div>

        <div>
          <h1>Chatbot Hospitalar</h1>
          <p>Assistente Inteligente de Suporte de TI</p>
        </div>
      </header>

      {/* Area principal do chatbot */}
      <main className="chat">
        <div className="mensagens">
          {/* Exibe o historico de mensagens */}
          {mensagens.map((mensagem) => (
            <div
              key={mensagem.id}
              className={`mensagem ${mensagem.autor}`}
            >
              {mensagem.autor === "bot" ? (
                <ReactMarkdown>
                  {mensagem.texto}
                </ReactMarkdown>
              ) : (
                mensagem.texto
              )}
            </div>
          ))}

          {/* Indicador de processamento da IA */}
          {carregando && (
            <div className="mensagem bot digitando">
              O assistente está digitando...
            </div>
          )}
        </div>

        {/* Formulario para enviar mensagens */}
        <form
          className="formulario"
          onSubmit={enviarMensagem}
        >
          <input
            type="text"
            placeholder="Descreva seu problema de TI..."
            value={entrada}
            onChange={(evento) =>
              setEntrada(evento.target.value)
            }
            disabled={carregando}
            maxLength={2000}
          />

          <button
            type="submit"
            disabled={!entrada.trim() || carregando}
          >
            {carregando ? "Aguarde..." : "Enviar"}
          </button>
        </form>
      </main>

      {/* Rodape academico */}
      <footer className="rodape">
        Protótipo acadêmico — Suporte de TI Hospitalar
      </footer>
    </div>
  );
}

export default App;
