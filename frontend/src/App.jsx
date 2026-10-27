
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import "./App.css";

const API = "http://localhost:5000";

function App() {
  const [mensagens, setMensagens] = useState([
    {
      id: crypto.randomUUID(),
      autor: "bot",
      texto:
        "Olá! Sou o assistente virtual de suporte hospitalar. " +
        "Como posso ajudar?"
    }
  ]);

  const [entrada, setEntrada] = useState("");
  const [setor, setSetor] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [abrindoChamado, setAbrindoChamado] = useState(false);

  // Guarda a descricao mais recente enviada pelo funcionario
  const [ultimoProblema, setUltimoProblema] = useState("");

  function adicionarMensagem(autor, texto) {
    setMensagens((anteriores) => [
      ...anteriores,
      {
        id: crypto.randomUUID(),
        autor,
        texto
      }
    ]);
  }

  async function enviarMensagem(evento) {
    evento.preventDefault();

    const texto = entrada.trim();

    if (!texto || carregando || abrindoChamado) return;

    setCarregando(true);
    setEntrada("");
    setUltimoProblema(texto);
    adicionarMensagem("usuario", texto);

    try {
      const resposta = await fetch(`${API}/chat`, {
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

      adicionarMensagem("bot", dados.resposta);

    } catch (erro) {
      console.error("Erro ao enviar mensagem:", erro);

      adicionarMensagem(
        "bot",
        "Não foi possível obter uma resposta no momento. " +
        "Verifique a conexão e tente novamente."
      );

    } finally {
      setCarregando(false);
    }
  }

  async function abrirChamado() {
    if (carregando || abrindoChamado) return;

    if (!setor.trim()) {
      adicionarMensagem(
        "bot",
        "Para abrir um chamado, informe primeiro seu setor " +
        "no campo acima da conversa."
      );
      return;
    }

    if (!ultimoProblema.trim()) {
      adicionarMensagem(
        "bot",
        "Descreva primeiro seu problema de TI na conversa " +
        "para que eu possa registrar o chamado."
      );
      return;
    }

    const confirmou = window.confirm(
      `Deseja abrir um chamado para o setor "${setor.trim()}"?\n\n` +
      `Descrição: ${ultimoProblema}`
    );

    if (!confirmou) return;

    setAbrindoChamado(true);

    try {
      const resposta = await fetch(`${API}/chamados`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          setor: setor.trim(),
          descricao: ultimoProblema
        })
      });

      const dados = await resposta.json();

      if (!resposta.ok) {
        throw new Error(
          dados.erro || "Erro ao registrar chamado."
        );
      }

      const protocolo = String(dados.id).padStart(4, "0");

      adicionarMensagem(
        "bot",
        `✅ **Chamado registrado com sucesso!**\n\n` +
        `**Protocolo:** #${protocolo}\n\n` +
        `**Setor:** ${setor.trim()}\n\n` +
        `**Descrição:** ${ultimoProblema}\n\n` +
        `**Status:** ${dados.status}\n\n` +
        "Sua solicitação foi registrada para " +
        "acompanhamento pela equipe de TI."
      );

      // Evita registrar novamente o mesmo problema
      setUltimoProblema("");

    } catch (erro) {
      console.error("Erro ao abrir chamado:", erro);

      adicionarMensagem(
        "bot",
        "Não foi possível registrar o chamado. " +
        "Verifique se o servidor Flask está funcionando " +
        "e tente novamente."
      );

    } finally {
      setAbrindoChamado(false);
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
        <div className="identificacao-setor">
          <label htmlFor="setor">
            Setor hospitalar
          </label>

          <input
            id="setor"
            type="text"
            placeholder="Ex.: Recepção, Enfermagem, Farmácia"
            value={setor}
            onChange={(evento) =>
              setSetor(evento.target.value)
            }
            maxLength={100}
            disabled={abrindoChamado}
          />
        </div>

        <div className="mensagens">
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

          {(carregando || abrindoChamado) && (
            <div className="mensagem bot digitando">
              {abrindoChamado
                ? "Registrando chamado..."
                : "O assistente está digitando..."}
            </div>
          )}
        </div>

        <div className="acoes-chamado">
          <button
            type="button"
            className="botao-chamado"
            onClick={abrirChamado}
            disabled={
              carregando ||
              abrindoChamado ||
              !ultimoProblema.trim()
            }
          >
            {abrindoChamado
              ? "Registrando..."
              : "Abrir chamado de TI"}
          </button>
        </div>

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
            disabled={carregando || abrindoChamado}
            maxLength={2000}
          />

          <button
            type="submit"
            disabled={
              !entrada.trim() ||
              carregando ||
              abrindoChamado
            }
          >
            {carregando ? "Aguarde..." : "Enviar"}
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
