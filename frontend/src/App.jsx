
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import "./App.css";
import PainelTI from "./PainelTI";

const API = "http://localhost:5000";

function App() {
  const [pagina, setPagina] = useState("chatbot");
  
  const [mensagens, setMensagens] = useState([
    {
      id: crypto.randomUUID(),
      autor: "bot",
      texto:
        "Olá! Sou o assistente virtual de suporte hospitalar. " +
        "Informe seu setor e descreva o problema de TI."
    }
  ]);

  const [entrada, setEntrada] = useState("");
  const [setor, setSetor] = useState("");
  const [carregando, setCarregando] = useState(false);

  // Identifica o atendimento ativo no SQLite
  const [atendimentoId, setAtendimentoId] = useState(null);

  // Controla quando as opcoes de resolucao aparecem
  const [aguardandoDecisao, setAguardandoDecisao] =
    useState(false);

  // Impede novas mensagens depois da finalizacao
  const [finalizado, setFinalizado] = useState(false);

  // Guarda o problema inicial e o setor deste atendimento
  const [descricaoInicial, setDescricaoInicial] = useState("");
  const [setorAtendimento, setSetorAtendimento] = useState("");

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

  async function requisicao(caminho, corpo) {
    const resposta = await fetch(`${API}${caminho}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(corpo)
    });

    const dados = await resposta.json();

    if (!resposta.ok) {
      throw new Error(
        dados.erro || "Erro ao consultar o servidor."
      );
    }

    return dados;
  }

  async function enviarMensagem(evento) {
    evento.preventDefault();

    const texto = entrada.trim();

    if (!texto || carregando || finalizado) return;

    if (!setor.trim() && atendimentoId === null) {
      adicionarMensagem(
        "bot",
        "Informe seu setor hospitalar antes de iniciar " +
        "o atendimento."
      );
      return;
    }

    setCarregando(true);
    setAguardandoDecisao(false);
    setEntrada("");
    adicionarMensagem("usuario", texto);

    try {
      let id = atendimentoId;

      // A primeira mensagem cria o atendimento no SQLite
      if (id === null) {
        const atendimento = await requisicao(
          "/atendimentos",
          {
            setor: setor.trim(),
            descricao: texto
          }
        );

        id = atendimento.atendimento_id;
        setAtendimentoId(id);
        setDescricaoInicial(texto);
        setSetorAtendimento(setor.trim());
      }

      // Todas as mensagens ficam vinculadas ao atendimento
      const dados = await requisicao("/chat", {
        atendimento_id: id,
        mensagem: texto
      });

      adicionarMensagem("bot", dados.resposta);

      adicionarMensagem(
        "bot",
        "**As orientações resolveram seu problema?** " +
        "Escolha uma das opções abaixo ou envie outra " +
        "mensagem para continuar o atendimento."
      );

      setAguardandoDecisao(true);

    } catch (erro) {
      console.error("Erro ao enviar mensagem:", erro);

      adicionarMensagem(
        "bot",
        "Não foi possível concluir esta etapa. " +
        "Verifique a conexão com o Flask e tente novamente."
      );

    } finally {
      setCarregando(false);
    }
  }

  async function finalizarAtendimento(resultado) {
    if (
      carregando ||
      finalizado ||
      !aguardandoDecisao ||
      atendimentoId === null
    ) {
      return;
    }

    if (resultado === "Encaminhado para TI") {
      const confirmou = window.confirm(
        "Deseja abrir um chamado para a equipe de TI?\n\n" +
        `Setor: ${setorAtendimento}\n` +
        `Problema: ${descricaoInicial}`
      );

      if (!confirmou) return;
    }

    setCarregando(true);
    setAguardandoDecisao(false);

    try {
      const dados = await requisicao(
        `/atendimentos/${atendimentoId}/finalizar`,
        { resultado }
      );

      if (resultado === "Resolvido pela IA") {
        adicionarMensagem(
          "bot",
          "✅ **Atendimento finalizado com sucesso!**\n\n" +
          "Você confirmou que conseguiu resolver o problema " +
          "com as orientações da inteligência artificial.\n\n" +
          "**Resultado:** Resolvido pela IA.\n\n" +
          "Nenhum chamado foi encaminhado para a equipe de TI."
        );
      } else {
        const protocolo = String(
          dados.chamado_id
        ).padStart(4, "0");

        adicionarMensagem(
          "bot",
          "📋 **Chamado aberto com sucesso!**\n\n" +
          `**Protocolo:** #${protocolo}\n\n` +
          `**Setor:** ${setorAtendimento}\n\n` +
          `**Problema:** ${descricaoInicial}\n\n` +
          "**Status:** Aberto\n\n" +
          "O chamado foi encaminhado para a fila de TI. " +
          "O histórico do atendimento permanece registrado."
        );
      }

      setFinalizado(true);

    } catch (erro) {
      console.error("Erro ao finalizar atendimento:", erro);

      adicionarMensagem(
        "bot",
        "Não foi possível confirmar a finalização. " +
        "Verifique a conexão e tente novamente."
      );

      // Permite tentar novamente caso a requisicao falhe
      setAguardandoDecisao(true);

    } finally {
      setCarregando(false);
    }
  }

  function novoAtendimento() {
    if (carregando || !finalizado) return;

    setMensagens([
      {
        id: crypto.randomUUID(),
        autor: "bot",
        texto:
          "Olá! Vamos iniciar um novo atendimento. " +
          "Descreva seu problema de TI."
      }
    ]);

    setEntrada("");
    setAtendimentoId(null);
    setAguardandoDecisao(false);
    setFinalizado(false);
    setDescricaoInicial("");
    setSetorAtendimento("");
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

      <nav className="navegacao">
        <button
          type="button"
          className={pagina === "chatbot" ? "ativo" : ""}
          onClick={() => setPagina("chatbot")}
        >
          Chatbot
        </button>

        <button
          type="button"
          className={pagina === "painel" ? "ativo" : ""}
          onClick={() => setPagina("painel")}
        >
          Painel de TI
        </button>
      </nav>

      {pagina === "painel" ? (
        <PainelTI />
      ) : (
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
            disabled={carregando || atendimentoId !== null}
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

          {carregando && (
            <div className="mensagem bot digitando">
              Processando atendimento...
            </div>
          )}
        </div>

        {aguardandoDecisao && !finalizado && (
          <div className="acoes-resolucao">
            <button
              type="button"
              className="botao-resolvido"
              disabled={carregando}
              onClick={() =>
                finalizarAtendimento("Resolvido pela IA")
              }
            >
              Sim, resolveu!
            </button>

            <button
              type="button"
              className="botao-chamado"
              disabled={carregando}
              onClick={() =>
                finalizarAtendimento("Encaminhado para TI")
              }
            >
              Não resolveu, abrir chamado
            </button>
          </div>
        )}

        {finalizado && (
          <div className="acoes-resolucao">
            <button
              type="button"
              className="botao-novo"
              onClick={novoAtendimento}
            >
              Iniciar novo atendimento
            </button>
          </div>
        )}

        <form
          className="formulario"
          onSubmit={enviarMensagem}
        >
          <input
            type="text"
            placeholder={
              finalizado
                ? "Atendimento finalizado"
                : "Descreva seu problema de TI..."
            }
            value={entrada}
            onChange={(evento) =>
              setEntrada(evento.target.value)
            }
            disabled={carregando || finalizado}
            maxLength={2000}
          />

          <button
            type="submit"
            disabled={
              !entrada.trim() ||
              carregando ||
              finalizado
            }
          >
            {carregando ? "Aguarde..." : "Enviar"}
          </button>
        </form>
      </main>
      )}

      <footer className="rodape">
        Protótipo acadêmico — Suporte de TI Hospitalar
      </footer>
    </div>
  );
}

export default App;
