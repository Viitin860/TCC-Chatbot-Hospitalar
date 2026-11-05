import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import "./App.css";
import PainelTI from "./PainelTI";
import Usuarios from "./Usuarios";

const API = "http://localhost:5000";

function mensagemInicial() {
  return {
    id: crypto.randomUUID(),
    autor: "bot",
    texto:
      "Olá! Sou o assistente virtual de suporte hospitalar. " +
      "Informe seu setor e descreva o problema de TI."
  };
}

async function requisicaoAPI(caminho, { method = "GET", corpo } = {}) {
  const resposta = await fetch(`${API}${caminho}`, {
    method,
    credentials: "include",
    headers: corpo === undefined ? undefined : { "Content-Type": "application/json" },
    body: corpo === undefined ? undefined : JSON.stringify(corpo)
  });

  const dados = await resposta.json().catch(() => ({}));
  if (!resposta.ok) {
    const erro = new Error(dados.erro || dados.mensagem || "Erro ao consultar o servidor.");
    erro.status = resposta.status;
    throw erro;
  }
  return dados;
}

function App() {
  const [usuario, setUsuario] = useState(null);
  const [verificandoSessao, setVerificandoSessao] = useState(true);
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erroLogin, setErroLogin] = useState("");
  const [entrando, setEntrando] = useState(false);
  const [saindo, setSaindo] = useState(false);
  const [pagina, setPagina] = useState("chatbot");
  const [mensagens, setMensagens] = useState([mensagemInicial()]);
  const [entrada, setEntrada] = useState("");
  const [setor, setSetor] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [atendimentoId, setAtendimentoId] = useState(null);
  const [aguardandoDecisao, setAguardandoDecisao] = useState(false);
  const [finalizado, setFinalizado] = useState(false);
  const [descricaoInicial, setDescricaoInicial] = useState("");
  const [setorAtendimento, setSetorAtendimento] = useState("");

  const podeAcessarPainel = usuario?.perfil === "ti" || usuario?.perfil === "administrador";
  const podeGerenciarUsuarios = usuario?.perfil === "administrador";

  useEffect(() => {
    let ativo = true;
    async function consultarSessao() {
      try {
        const dados = await requisicaoAPI("/sessao");
        if (ativo) setUsuario(dados.autenticado ? dados.usuario : null);
      } catch {
        if (ativo) setUsuario(null);
      } finally {
        if (ativo) setVerificandoSessao(false);
      }
    }
    consultarSessao();
    return () => { ativo = false; };
  }, []);

  function limparAtendimento() {
    setPagina("chatbot");
    setMensagens([mensagemInicial()]);
    setEntrada("");
    setSetor("");
    setAtendimentoId(null);
    setAguardandoDecisao(false);
    setFinalizado(false);
    setDescricaoInicial("");
    setSetorAtendimento("");
  }

  async function fazerLogin(evento) {
    evento.preventDefault();
    if (entrando) return;
    setErroLogin("");
    setEntrando(true);
    try {
      const dados = await requisicaoAPI("/login", {
        method: "POST",
        corpo: { email: email.trim().toLowerCase(), senha }
      });
      setUsuario(dados.usuario);
      setSenha("");
      limparAtendimento();
    } catch (erro) {
      setErroLogin(erro.status === 401 ? "E-mail ou senha inválidos." : erro.message);
    } finally {
      setEntrando(false);
    }
  }

  async function fazerLogout() {
    if (saindo || carregando) return;
    setSaindo(true);
    try {
      await requisicaoAPI("/logout", { method: "POST" });
      setUsuario(null);
      setEmail("");
      setSenha("");
      limparAtendimento();
    } catch (erro) {
      window.alert(`Não foi possível encerrar a sessão: ${erro.message}`);
    } finally {
      setSaindo(false);
    }
  }

  function adicionarMensagem(autor, texto) {
    setMensagens((anteriores) => [
      ...anteriores,
      { id: crypto.randomUUID(), autor, texto }
    ]);
  }

  async function requisicao(caminho, corpo) {
    try {
      return await requisicaoAPI(caminho, { method: "POST", corpo });
    } catch (erro) {
      if (erro.status === 401) {
        setUsuario(null);
        setErroLogin("Sua sessão expirou. Entre novamente.");
      }
      throw erro;
    }
  }

  async function enviarMensagem(evento) {
    evento.preventDefault();
    const texto = entrada.trim();
    if (!texto || carregando || finalizado) return;

    if (!setor.trim() && atendimentoId === null) {
      adicionarMensagem("bot", "Informe seu setor hospitalar antes de iniciar o atendimento.");
      return;
    }

    setCarregando(true);
    setAguardandoDecisao(false);
    setEntrada("");
    adicionarMensagem("usuario", texto);

    try {
      let id = atendimentoId;
      if (id === null) {
        const atendimento = await requisicao("/atendimentos", {
          setor: setor.trim(), descricao: texto
        });
        id = atendimento.atendimento_id;
        setAtendimentoId(id);
        setDescricaoInicial(texto);
        setSetorAtendimento(setor.trim());
      }

      const dados = await requisicao("/chat", {
        atendimento_id: id, mensagem: texto
      });
      adicionarMensagem("bot", dados.resposta);
      adicionarMensagem(
        "bot",
        "**As orientações resolveram seu problema?** " +
          "Escolha uma das opções abaixo ou envie outra mensagem para continuar o atendimento."
      );
      setAguardandoDecisao(true);
    } catch (erro) {
      console.error("Erro ao enviar mensagem:", erro);
      if (erro.status !== 401) {
        adicionarMensagem(
          "bot",
          "Não foi possível concluir esta etapa. Verifique a conexão com o Flask e tente novamente."
        );
      }
    } finally {
      setCarregando(false);
    }
  }

  async function finalizarAtendimento(resultado) {
    if (carregando || finalizado || !aguardandoDecisao || atendimentoId === null) return;

    if (resultado === "Encaminhado para TI") {
      const confirmou = window.confirm(
        "Deseja abrir um chamado para a equipe de TI?\n\n" +
          `Setor: ${setorAtendimento}\nProblema: ${descricaoInicial}`
      );
      if (!confirmou) return;
    }

    setCarregando(true);
    setAguardandoDecisao(false);
    try {
      const dados = await requisicao(`/atendimentos/${atendimentoId}/finalizar`, { resultado });
      if (resultado === "Resolvido pela IA") {
        adicionarMensagem(
          "bot",
          "✅ **Atendimento finalizado com sucesso!**\n\n" +
            "Você confirmou que conseguiu resolver o problema com as orientações da inteligência artificial.\n\n" +
            "**Resultado:** Resolvido pela IA.\n\n" +
            "Nenhum chamado foi encaminhado para a equipe de TI."
        );
      } else {
        const protocolo = String(dados.chamado_id).padStart(4, "0");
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
      if (erro.status !== 401) {
        adicionarMensagem("bot", "Não foi possível confirmar a finalização. Verifique a conexão e tente novamente.");
        setAguardandoDecisao(true);
      }
    } finally {
      setCarregando(false);
    }
  }

  function novoAtendimento() {
    if (carregando || !finalizado) return;
    setMensagens([{
      id: crypto.randomUUID(),
      autor: "bot",
      texto: "Olá! Vamos iniciar um novo atendimento. Descreva seu problema de TI."
    }]);
    setEntrada("");
    setAtendimentoId(null);
    setAguardandoDecisao(false);
    setFinalizado(false);
    setDescricaoInicial("");
    setSetorAtendimento("");
  }

  if (verificandoSessao) {
    return <div className="app"><main style={{ padding: "4rem", textAlign: "center" }}>Verificando sessão do Synapstria...</main></div>;
  }

  if (!usuario) {
    return (
      <div className="app">
        <header className="cabecalho">
          <div className="logo">S</div>
          <div><h1>Synapstria</h1><p>Sistema Inteligente de Suporte Hospitalar</p></div>
        </header>
        <main style={{ width: "min(420px, calc(100% - 32px))", margin: "60px auto", padding: 28, borderRadius: 16, background: "#ffffff", boxShadow: "0 10px 35px rgba(12, 35, 58, .12)", color: "#15344b" }}>
          <h2 style={{ marginTop: 0 }}>Acessar o Synapstria</h2>
          <p>Entre com seu e-mail institucional e sua senha.</p>
          <form onSubmit={fazerLogin} style={{ display: "grid", gap: 12 }}>
            <label htmlFor="email-login">E-mail</label>
            <input id="email-login" type="email" autoComplete="username" required value={email} onChange={(evento) => setEmail(evento.target.value)} placeholder="seuemail@hospital.com" style={{ padding: 12, border: "1px solid #b7cbd4", borderRadius: 8, width: "100%", boxSizing: "border-box" }} />
            <label htmlFor="senha-login">Senha</label>
            <input id="senha-login" type="password" autoComplete="current-password" required value={senha} onChange={(evento) => setSenha(evento.target.value)} placeholder="Digite sua senha" style={{ padding: 12, border: "1px solid #b7cbd4", borderRadius: 8, width: "100%", boxSizing: "border-box" }} />
            {erroLogin && <p role="alert" style={{ color: "#a12235", margin: 0 }}>{erroLogin}</p>}
            <button type="submit" disabled={entrando} style={{ padding: 12, background: "#087d91", color: "white", border: 0, borderRadius: 8, cursor: "pointer", fontWeight: 700 }}>
              {entrando ? "Entrando..." : "Entrar"}
            </button>
          </form>
        </main>
        <footer className="rodape">Protótipo acadêmico — Suporte de TI Hospitalar</footer>
      </div>
    );
  }

  return (
    <div className="app">
      <header className="cabecalho">
        <div className="logo">S</div>
        <div><h1>Synapstria</h1><p>Sistema Inteligente de Suporte Hospitalar</p></div>
        <div style={{ marginLeft: "auto", display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ fontSize: 14 }}>{usuario.nome} ({usuario.perfil})</span>
          <button type="button" onClick={fazerLogout} disabled={saindo || carregando} style={{ padding: "8px 14px", borderRadius: 8, cursor: "pointer" }}>
            {saindo ? "Saindo..." : "Sair"}
          </button>
        </div>
      </header>

      <nav className="navegacao">
        <button type="button" className={pagina === "chatbot" ? "ativo" : ""} onClick={() => setPagina("chatbot")}>Chatbot</button>
        {podeAcessarPainel && (
          <button type="button" className={pagina === "painel" ? "ativo" : ""} onClick={() => setPagina("painel")}>Painel de TI</button>
        )}
        {podeGerenciarUsuarios && (
          <button type="button" className={pagina === "usuarios" ? "ativo" : ""} onClick={() => setPagina("usuarios")}>Usuários</button>
        )}
      </nav>

      {pagina === "usuarios" && podeGerenciarUsuarios ? (
        <Usuarios usuarioAtual={usuario} aoExpirarSessao={() => { setUsuario(null); setErroLogin("Sua sessão expirou. Entre novamente."); }} />
      ) : pagina === "painel" && podeAcessarPainel ? (
        <PainelTI />
      ) : (
        <main className="chat">
          <div className="identificacao-setor">
            <label htmlFor="setor">Setor hospitalar</label>
            <input id="setor" type="text" placeholder="Ex.: Recepção, Enfermagem, Farmácia" value={setor} onChange={(evento) => setSetor(evento.target.value)} maxLength={100} disabled={carregando || atendimentoId !== null} />
          </div>

          <div className="mensagens">
            {mensagens.map((mensagem) => (
              <div key={mensagem.id} className={`mensagem ${mensagem.autor}`}>
                {mensagem.autor === "bot" ? <ReactMarkdown>{mensagem.texto}</ReactMarkdown> : mensagem.texto}
              </div>
            ))}
            {carregando && <div className="mensagem bot digitando">Processando atendimento...</div>}
          </div>

          {aguardandoDecisao && !finalizado && (
            <div className="acoes-resolucao">
              <button type="button" className="botao-resolvido" disabled={carregando} onClick={() => finalizarAtendimento("Resolvido pela IA")}>Sim, resolveu!</button>
              <button type="button" className="botao-chamado" disabled={carregando} onClick={() => finalizarAtendimento("Encaminhado para TI")}>Não resolveu, abrir chamado</button>
            </div>
          )}

          {finalizado && (
            <div className="acoes-resolucao">
              <button type="button" className="botao-novo" onClick={novoAtendimento}>Iniciar novo atendimento</button>
            </div>
          )}

          <form className="formulario" onSubmit={enviarMensagem}>
            <input type="text" placeholder={finalizado ? "Atendimento finalizado" : "Descreva seu problema de TI..."} value={entrada} onChange={(evento) => setEntrada(evento.target.value)} disabled={carregando || finalizado} maxLength={2000} />
            <button type="submit" disabled={!entrada.trim() || carregando || finalizado}>{carregando ? "Aguarde..." : "Enviar"}</button>
          </form>
        </main>
      )}
      <footer className="rodape">Protótipo acadêmico — Suporte de TI Hospitalar</footer>
    </div>
  );
}

export default App;
