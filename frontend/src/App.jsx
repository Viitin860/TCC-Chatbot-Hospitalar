// Componente principal: sessão, navegação, chatbot e abertura de chamados.

import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import "./App.css";
import PainelTI from "./PainelTI";
import MeusChamados from "./MeusChamados";
import HistoricoAtendimentos from "./HistoricoAtendimentos";
import { formatarProtocolo } from "./protocolo";
import Usuarios from "./Usuarios";
import Relatorios from "./Relatorios";
import ModalConfirmacao from "./ModalConfirmacao";

const API = "http://localhost:5000";

// Cria a mensagem de boas-vindas apresentada no início da conversa.
function mensagemInicial() {
  return {
    id: crypto.randomUUID(),
    autor: "bot",
    texto:
      "Olá! Sou o assistente virtual de suporte hospitalar. " +
      "Informe seu setor e descreva o problema de TI."
  };
}

// Centraliza as chamadas HTTP e o tratamento de erros da API.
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

// Renderiza os ícones vetoriais utilizados na interface.
function Icone({ tipo, tamanho = 20 }) {
  const caminhos = {
    cerebro: <><path d="M12 18V5a3 3 0 0 0-5.8-1.1A4 4 0 0 0 4 10a4 4 0 0 0 1 7.4A3.5 3.5 0 0 0 12 18Z"/><path d="M12 18V5a3 3 0 0 1 5.8-1.1A4 4 0 0 1 20 10a4 4 0 0 1-1 7.4A3.5 3.5 0 0 1 12 18Z"/><path d="M8 8l2 2-2 2M16 8l-2 2 2 2M12 13h-2M12 13h2"/></>,
    chat: <><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8A8.5 8.5 0 0 1 12.5 20a8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8A8.5 8.5 0 0 1 12.5 3 8.5 8.5 0 0 1 21 11.5Z"/></>,
    painel: <><rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/></>,
    relatorios: <><path d="M8 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9l-6-6H8Z"/><path d="M14 3v6h6M7 13h10M7 17h7"/></>,
    usuarios: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></>,
    enviar: <><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></>,
    check: <><path d="m20 6-11 11-5-5"/></>,
    relogio: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
    sair: <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/></>,
  };
  return <svg aria-hidden="true" width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{caminhos[tipo]}</svg>;
}

// Exibe a identidade visual e o nome do sistema.
function MarcaSynapstria() {
  return <div className="marca-synapstria"><div className="logo"><Icone tipo="cerebro" tamanho={29} /></div><div className="marca-textos"><h1>Synapstria</h1><p>Sistema Inteligente de Suporte Hospitalar</p></div></div>;
}

// Coordena a sessão, a navegação e o fluxo do chatbot.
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
  const mensagensRef = useRef(null);
  const [modal, setModal] = useState(null);

  useEffect(() => {
    if (pagina !== "chatbot" || !usuario) return;
    const area = mensagensRef.current;
    if (area) {
      area.scrollTo({ top: area.scrollHeight, behavior: "smooth" });
    }
  }, [mensagens, carregando, pagina, usuario]);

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

  // Reinicia o estado local da conversa e do atendimento.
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
      setModal({
        titulo: "Não foi possível sair",
        mensagem: `Não foi possível encerrar a sessão: ${erro.message}`,
        textoConfirmar: "Entendi",
        somenteAviso: true
      });
    } finally {
      setSaindo(false);
    }
  }

  // Acrescenta uma mensagem ao histórico exibido no chat.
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

  async function finalizarAtendimento(resultado, confirmado = false) {
    if (carregando || finalizado || !aguardandoDecisao || atendimentoId === null) return;

    if (resultado === "Encaminhado para TI" && !confirmado) {
      setModal({
        titulo: "Confirmar abertura de chamado",
        mensagem: "Deseja encaminhar este problema para a equipe de TI?",
        detalhes: [
          { rotulo: "Setor", valor: setorAtendimento },
          { rotulo: "Problema", valor: descricaoInicial }
        ],
        textoConfirmar: "Abrir chamado",
        acao: () => finalizarAtendimento("Encaminhado para TI", true)
      });
      return;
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
            `**Protocolo do atendimento:** ${dados.protocolo || `IA${String(atendimentoId).padStart(4, "0")}`}\n\n` +
            "**Resultado:** Resolvido pela IA.\n\n" +
            "Nenhum chamado foi encaminhado para a equipe de TI."
        );
      } else {
        const protocolo = formatarProtocolo(dados.chamado_id);
        adicionarMensagem(
          "bot",
          "📋 **Chamado aberto com sucesso!**\n\n" +
            `**Protocolo:** ${protocolo}\n\n` +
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
        adicionarMensagem("bot", erro.status === 422
          ? `⚠️ **Chamado não aberto.** ${erro.message}`
          : `Não foi possível confirmar a finalização. ${erro.message || "Verifique a conexão e tente novamente."}`);
        setAguardandoDecisao(true);
      }
    } finally {
      setCarregando(false);
    }
  }

  // Inicia um novo fluxo de conversa com a IA.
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
      <div className="app app-login">
        <header className="cabecalho">
          <MarcaSynapstria />
        </header>
        <div className="login-area">
        <main className="login-cartao">
          <div className="login-marca" aria-hidden="true"><div className="logo"><Icone tipo="cerebro" tamanho={32} /></div></div>
          <h2>Acessar o Synapstria</h2>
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
        </div>
        <footer className="rodape">Protótipo acadêmico — Suporte de TI Hospitalar</footer>
      </div>
    );
  }

  return (
    <div className={`app ${pagina === "chatbot" ? "app-chatbot" : ""}`}>
      <header className="cabecalho">
        <MarcaSynapstria />
        <div className="cabecalho-conta">
          <div className="usuario-identificacao"><span className="usuario-avatar" aria-hidden="true">{usuario.nome?.trim()?.charAt(0)?.toUpperCase() || "U"}</span><div><span className="usuario-nome">{usuario.nome}</span><span className="usuario-perfil">{usuario.perfil}</span></div></div>
          <button className="botao-sair" type="button" onClick={fazerLogout} disabled={saindo || carregando}><Icone tipo="sair" tamanho={17} />{saindo ? "Saindo..." : "Sair"}</button>
        </div>
      </header>

      <nav className="navegacao" aria-label="Navegação principal">
        <button type="button" className={pagina === "chatbot" ? "ativo" : ""} aria-current={pagina === "chatbot" ? "page" : undefined} onClick={() => setPagina("chatbot")}><Icone tipo="chat" tamanho={18} />Chatbot</button>
        <button type="button" className={pagina === "meus-chamados" ? "ativo" : ""} aria-current={pagina === "meus-chamados" ? "page" : undefined} onClick={() => setPagina("meus-chamados")}><Icone tipo="painel" tamanho={18} />Meus Chamados</button>
        {podeAcessarPainel && (<button type="button" className={pagina === "historico" ? "ativo" : ""} aria-current={pagina === "historico" ? "page" : undefined} onClick={() => setPagina("historico")}><Icone tipo="cerebro" tamanho={18} />Painel IA</button>)}
        {podeAcessarPainel && (
          <button type="button" className={pagina === "painel" ? "ativo" : ""} aria-current={pagina === "painel" ? "page" : undefined} onClick={() => setPagina("painel")}><Icone tipo="painel" tamanho={18} />Painel de TI</button>
        )}
        {podeAcessarPainel && (<button type="button" className={pagina === "relatorios" ? "ativo" : ""} aria-current={pagina === "relatorios" ? "page" : undefined} onClick={() => setPagina("relatorios")}><Icone tipo="relatorios" tamanho={18} />Relatórios</button>)}
        {podeGerenciarUsuarios && (
          <button type="button" className={pagina === "usuarios" ? "ativo" : ""} aria-current={pagina === "usuarios" ? "page" : undefined} onClick={() => setPagina("usuarios")}><Icone tipo="usuarios" tamanho={18} />Usuários</button>
        )}
      </nav>

      {pagina === "usuarios" && podeGerenciarUsuarios ? (
        <Usuarios usuarioAtual={usuario} aoExpirarSessao={() => { setUsuario(null); setErroLogin("Sua sessão expirou. Entre novamente."); }} />
      ) : pagina === "painel" && podeAcessarPainel ? (
        <PainelTI />
      ) : pagina === "relatorios" && podeAcessarPainel ? (
        <Relatorios />
      ) : pagina === "meus-chamados" ? (
        <MeusChamados />
      ) : pagina === "historico" && podeAcessarPainel ? (
        <HistoricoAtendimentos usuario={usuario} />
      ) : (
        <main className="chat" aria-label="Atendimento inteligente">
          <div className="chat-topo">
            <span className="chat-topo-icone"><Icone tipo="cerebro" tamanho={23} /></span>
            <div className="chat-topo-textos">
              <h2>Assistente virtual</h2>
              <p>Suporte inteligente para sua equipe hospitalar</p>
            </div>
            <span className="chat-status"><span className="chat-status-ponto" /> IA disponível</span>
          </div>

          <div className="identificacao-setor">
            <label htmlFor="setor">Setor hospitalar</label>
            <input id="setor" type="text" placeholder="Ex.: Recepção, Enfermagem, Farmácia" value={setor} onChange={(evento) => setSetor(evento.target.value)} maxLength={100} disabled={carregando || atendimentoId !== null} />
          </div>

          <div className="mensagens" ref={mensagensRef} role="log" aria-label="Histórico da conversa">
            {mensagens.map((mensagem) => (
              <div key={mensagem.id} className={`mensagem-linha ${mensagem.autor}`}>
                {mensagem.autor === "bot" && <span className="mensagem-avatar" aria-hidden="true"><Icone tipo="cerebro" tamanho={17} /></span>}
                <div className={`mensagem ${mensagem.autor}`}>
                  <span className="mensagem-remetente">{mensagem.autor === "bot" ? "Synapstria IA" : "Você"}</span>
                  <div className="mensagem-conteudo">
                    {mensagem.autor === "bot" ? <ReactMarkdown>{mensagem.texto}</ReactMarkdown> : mensagem.texto}
                  </div>
                </div>
              </div>
            ))}
            {carregando && (
              <div className="mensagem-linha bot" role="status">
                <span className="mensagem-avatar" aria-hidden="true"><Icone tipo="cerebro" tamanho={17} /></span>
                <div className="mensagem bot digitando">
                  <span className="mensagem-remetente">Synapstria IA</span>
                  <span className="digitando-indicador" aria-label="Processando atendimento"><i /><i /><i /></span>
                  <span className="digitando-texto">Processando atendimento...</span>
                </div>
              </div>
            )}
          </div>

          {aguardandoDecisao && !finalizado && (
            <div className="acoes-resolucao">
              <button type="button" className="botao-resolvido" disabled={carregando} onClick={() => finalizarAtendimento("Resolvido pela IA")}><Icone tipo="check" tamanho={18} /> Sim, resolveu!</button>
              <button type="button" className="botao-chamado" disabled={carregando} onClick={() => finalizarAtendimento("Encaminhado para TI")}><Icone tipo="painel" tamanho={18} /> Não resolveu, abrir chamado</button>
            </div>
          )}

          {finalizado && (
            <div className="acoes-resolucao">
              <button type="button" className="botao-novo" onClick={novoAtendimento}><Icone tipo="chat" tamanho={18} /> Iniciar novo atendimento</button>
            </div>
          )}

          <form className="formulario" onSubmit={enviarMensagem}>
            <label className="sr-only" htmlFor="entrada-chat">Mensagem para o assistente</label>
            <input id="entrada-chat" type="text" name="mensagem-atual" autoComplete="off" autoCorrect="off" spellCheck={false} placeholder={finalizado ? "Atendimento finalizado" : "Descreva seu problema de TI..."} value={entrada} onChange={(evento) => setEntrada(evento.target.value)} disabled={carregando || finalizado} maxLength={2000} />
            <button type="submit" disabled={!entrada.trim() || carregando || finalizado}><Icone tipo="enviar" tamanho={17} />{carregando ? "Aguarde..." : "Enviar"}</button>
          </form>
          <p className="chat-aviso">A IA pode cometer erros. Para situações críticas, contate a equipe de TI.</p>
        </main>
      )}
      <footer className="rodape">Protótipo acadêmico — Suporte de TI Hospitalar</footer>
      <ModalConfirmacao
        configuracao={modal}
        aoFechar={() => setModal(null)}
        aoConfirmar={() => {
          const acao = modal?.acao;
          setModal(null);
          if (acao) acao();
        }}
      />
    </div>
  );
}

export default App;
