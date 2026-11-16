// Administração de contas: cadastro, edição, desativação e exclusão lógica.

import TabelaNavegacao, { useTabelaNavegacao } from "./TabelaNavegacao";

import { useEffect, useRef, useState } from "react";
import "./Usuarios.css";
import ModalConfirmacao from "./ModalConfirmacao";

const API = "http://localhost:5000";
const PERFIS = ["colaborador", "ti", "administrador"];

// Centraliza as requisições e mensagens de erro da administração.
async function consultarAPI(caminho, metodo = "GET", corpo) {
  const resposta = await fetch(`${API}${caminho}`, {
    method: metodo,
    credentials: "include",
    headers:
      corpo === undefined
        ? undefined
        : { "Content-Type": "application/json" },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });

  const dados = await resposta.json().catch(() => ({}));

  if (!resposta.ok) {
    const erro = new Error(
      dados.erro || "Não foi possível concluir a operação."
    );
    erro.status = resposta.status;
    throw erro;
  }

  return dados;
}

const pesquisarUsuario = (u) => [u.nome, u.email, u.perfil, u.ativo ? "Ativo" : "Inativo"];
const ordenarUsuario = (a, b, ordem) => {
  if (ordem === "az") return String(a.nome || "").localeCompare(String(b.nome || ""), "pt-BR");
  if (ordem === "za") return String(b.nome || "").localeCompare(String(a.nome || ""), "pt-BR");
  return (ordem === "antigos" ? 1 : -1) * (Number(a.id) - Number(b.id));
};

// Controla a listagem, os formulários e as ações sobre usuários.
export default function Usuarios({ usuarioAtual, aoExpirarSessao }) {
  const [usuarios, setUsuarios] = useState([]);
  const tabela = useTabelaNavegacao(usuarios, { pesquisar: pesquisarUsuario, ordenar: ordenarUsuario });
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [editando, setEditando] = useState(null);
  const [confirmacao, setConfirmacao] = useState(null);
  const [formEdicao, setFormEdicao] = useState({ nome: "", email: "", perfil: "colaborador", senha: "" });

  const [toast, setToast] = useState(null);
  const temporizadorToast = useRef(null);

  const [novo, setNovo] = useState({
    nome: "",
    email: "",
    senha: "",
    perfil: "colaborador",
  });

  // Remove a notificação temporária da tela.
  function fecharToast() {
    clearTimeout(temporizadorToast.current);
    setToast(null);
  }

  // Exibe uma notificação de sucesso ou erro.
  function mostrarToast(mensagem, tipo = "sucesso") {
    clearTimeout(temporizadorToast.current);

    setToast({
      id: Date.now(),
      mensagem,
      tipo,
    });

    temporizadorToast.current = setTimeout(() => {
      setToast(null);
    }, 5000);
  }

  // Trata erros de operação e possíveis problemas de sessão.
  function tratarErro(falha) {
    if (falha.status === 401) {
      aoExpirarSessao?.();
    } else {
      mostrarToast(
        falha.message || "Ocorreu um erro inesperado.",
        "erro"
      );
    }
  }

  async function carregarUsuarios() {
    setCarregando(true);

    try {
      const dados = await consultarAPI("/usuarios");
      setUsuarios(dados.usuarios);
      mostrarToast("Lista de usuários atualizada.");
    } catch (falha) {
      tratarErro(falha);
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    let ativo = true;

    consultarAPI("/usuarios")
      .then((dados) => {
        if (ativo) setUsuarios(dados.usuarios);
      })
      .catch((falha) => {
        if (!ativo) return;

        if (falha.status === 401) {
          aoExpirarSessao?.();
        } else {
          mostrarToast(falha.message, "erro");
        }
      })
      .finally(() => {
        if (ativo) setCarregando(false);
      });

    return () => {
      ativo = false;
      clearTimeout(temporizadorToast.current);
    };
  }, [aoExpirarSessao]);

  async function cadastrar(evento) {
    evento.preventDefault();
    if (salvando) return;

    setSalvando(true);

    try {
      await consultarAPI("/usuarios", "POST", {
        nome: novo.nome.trim(),
        email: novo.email.trim().toLowerCase(),
        senha: novo.senha,
        perfil: novo.perfil,
      });

      setNovo({
        nome: "",
        email: "",
        senha: "",
        perfil: "colaborador",
      });

      mostrarToast("Usuário cadastrado com sucesso.");

      const dados = await consultarAPI("/usuarios");
      setUsuarios(dados.usuarios);
    } catch (falha) {
      tratarErro(falha);
    } finally {
      setSalvando(false);
    }
  }

  async function alternarAtivoEdicao(confirmado = false) {
    if (!editando || salvando) return;
    const novoAtivo = !Boolean(editando.ativo);
    if (!novoAtivo && !confirmado) {
      setConfirmacao({
        tipo: "desativar", id: editando.id,
        titulo: "Confirmar desativação de conta",
        mensagem: "Este usuário perderá o acesso ao Synapstria até que sua conta seja reativada.",
        detalhes: [{ rotulo: "Usuário", valor: editando.nome }],
        textoConfirmar: "Desativar conta"
      });
      return;
    }
    setSalvando(true);
    try {
      const dados = await consultarAPI(`/usuarios/${editando.id}`, "PATCH", { ativo: novoAtivo });
      setUsuarios((anteriores) => anteriores.map((u) => u.id === editando.id ? dados.usuario : u));
      setEditando(dados.usuario);
      mostrarToast(novoAtivo ? "Conta ativada com sucesso." : "Conta desativada com sucesso.");
      if (editando.id === usuarioAtual?.id && !novoAtivo) window.location.reload();
    } catch (falha) { tratarErro(falha); }
    finally { setSalvando(false); }
  }

  async function excluirEdicao(confirmado = false) {
    if (!editando || salvando) return;
    if (editando.id === usuarioAtual?.id) {
      mostrarToast("Não é permitido excluir sua própria conta.", "erro");
      return;
    }
    if (!confirmado) {
      setConfirmacao({
        tipo: "excluir", id: editando.id,
        titulo: "Confirmar exclusão de usuário",
        mensagem: "A conta perderá acesso e deixará de aparecer na lista. Os chamados e atendimentos continuarão preservados.",
        detalhes: [{ rotulo: "Usuário", valor: editando.nome }],
        textoConfirmar: "Excluir usuário"
      });
      return;
    }
    setSalvando(true);
    try {
      await consultarAPI(`/usuarios/${editando.id}`, "DELETE");
      setUsuarios((anteriores) => anteriores.filter((u) => u.id !== editando.id));
      setEditando(null);
      mostrarToast("Usuário excluído logicamente. Histórico preservado.");
    } catch (falha) { tratarErro(falha); }
    finally { setSalvando(false); }
  }

  // Executa a ação confirmada no modal.
  function confirmarAcaoUsuario() {
    if (!confirmacao || salvando || !editando || confirmacao.id !== editando.id) return;
    const tipo = confirmacao.tipo;
    setConfirmacao(null);
    if (tipo === "desativar") void alternarAtivoEdicao(true);
    if (tipo === "excluir") void excluirEdicao(true);
  }

  // Preenche o formulário para editar o usuário selecionado.
  function abrirEdicao(usuario) {
    setFormEdicao({ nome: usuario.nome, email: usuario.email, perfil: usuario.perfil, senha: "" });
    setEditando(usuario);
  }

  async function salvarEdicao(evento) {
    evento.preventDefault();
    if (!editando || salvando) return;
    setSalvando(true);
    try {
      const alteracao = {
        nome: formEdicao.nome.trim(),
        email: formEdicao.email.trim().toLowerCase(),
        perfil: formEdicao.perfil,
      };
      if (formEdicao.senha) alteracao.senha = formEdicao.senha;
      const dados = await consultarAPI(`/usuarios/${editando.id}`, "PATCH", alteracao);
      setUsuarios((anteriores) => anteriores.map((u) => u.id === editando.id ? dados.usuario : u));
      setEditando(null);
      setFormEdicao({ nome: "", email: "", perfil: "colaborador", senha: "" });
      mostrarToast("Dados do usuário atualizados com sucesso.");
      if (editando.id === usuarioAtual?.id && editando.perfil !== dados.usuario.perfil) {
        window.location.reload();
      }
    } catch (falha) {
      tratarErro(falha);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <main className="usuarios-pagina">
      {toast && (
        <div
          key={toast.id}
          className={`usuarios-toast usuarios-toast-${toast.tipo}`}
          role={toast.tipo === "erro" ? "alert" : "status"}
          aria-live={toast.tipo === "erro" ? "assertive" : "polite"}
        >
          <span className="usuarios-toast-icone" aria-hidden="true">
            {toast.tipo === "sucesso"
              ? "✓"
              : toast.tipo === "erro"
              ? "!"
              : "⚠"}
          </span>

          <div className="usuarios-toast-conteudo">
            <strong>
              {toast.tipo === "sucesso"
                ? "Operação concluída"
                : toast.tipo === "erro"
                ? "Operação não permitida"
                : "Atenção"}
            </strong>
            <p>{toast.mensagem}</p>
          </div>

          <button
            type="button"
            className="usuarios-toast-fechar"
            onClick={fecharToast}
            aria-label="Fechar notificação"
          >
            ×
          </button>
        </div>
      )}

      <div className="usuarios-titulo">
        <div>
          <h2>Gerenciamento de Usuários</h2>
          <p>Cadastre contas e gerencie o acesso ao Synapstria.</p>
        </div>

        <button
          type="button"
          onClick={carregarUsuarios}
          disabled={carregando || salvando}
        >
          Atualizar lista
        </button>
      </div>

      <section className="usuarios-cartao">
        <h3>Cadastrar usuário</h3>

        <form className="usuarios-formulario" onSubmit={cadastrar}>
          <label>
            Nome completo
            <input
              required
              maxLength={100}
              value={novo.nome}
              onChange={(e) =>
                setNovo({ ...novo, nome: e.target.value })
              }
            />
          </label>

          <label>
            E-mail
            <input
              required
              type="email"
              maxLength={254}
              value={novo.email}
              onChange={(e) =>
                setNovo({ ...novo, email: e.target.value })
              }
            />
          </label>

          <label>
            Senha inicial
            <input
              required
              type="password"
              minLength={8}
              autoComplete="new-password"
              value={novo.senha}
              onChange={(e) =>
                setNovo({ ...novo, senha: e.target.value })
              }
            />
          </label>

          <label>
            Perfil
            <select
              value={novo.perfil}
              onChange={(e) =>
                setNovo({ ...novo, perfil: e.target.value })
              }
            >
              {PERFIS.map((perfil) => (
                <option key={perfil} value={perfil}>
                  {perfil}
                </option>
              ))}
            </select>
          </label>

          <button type="submit" disabled={salvando}>
            {salvando ? "Salvando..." : "Cadastrar usuário"}
          </button>
        </form>
      </section>

      <section className="usuarios-cartao">
        <h3>Usuários cadastrados ({usuarios.length})</h3>

        {carregando ? (
          <p>Carregando usuários...</p>
        ) : (
          <>
          <TabelaNavegacao tabela={tabela} tipo="nome" rotulo="usuários" />
          <div className="usuarios-tabela-rolagem">
            <table className="usuarios-tabela">
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>E-mail</th>
                  <th>Perfil</th>
                  <th>Situação</th>
                  <th>Ação</th>
                </tr>
              </thead>

              <tbody>
                {tabela.visiveis.map((usuario) => (
                  <tr key={usuario.id}>
                    <td>
                      {usuario.nome}
                      {usuario.id === usuarioAtual?.id
                        ? " (você)"
                        : ""}
                    </td>

                    <td>{usuario.email}</td>

                    <td>{usuario.perfil}</td>

                    <td>
                      <span
                        className={
                          usuario.ativo
                            ? "usuarios-ativo"
                            : "usuarios-inativo"
                        }
                      >
                        {usuario.ativo ? "Ativo" : "Inativo"}
                      </span>
                    </td>

                    <td>
                      <button type="button" className="usuarios-botao-secundario" disabled={salvando}
                        onClick={() => abrirEdicao(usuario)}>Editar</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {usuarios.length === 0 && (
              <p>Nenhum usuário encontrado.</p>
            )}
          </div>
          </>
        )}
      </section>
      <ModalConfirmacao
        configuracao={confirmacao}
        aoFechar={() => { if (!salvando) setConfirmacao(null); }}
        aoConfirmar={confirmarAcaoUsuario}
      />
      {editando && (
        <div role="presentation" style={{ position: "fixed", inset: 0, background: "rgba(12, 31, 44, .65)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <section role="dialog" aria-modal="true" aria-labelledby="titulo-editar-usuario" style={{ background: "white", color: "#203643", borderRadius: 14, padding: 24, width: "100%", maxWidth: 480, maxHeight: "90vh", overflowY: "auto", boxShadow: "0 16px 50px rgba(0,0,0,.2)" }}>
            <h3 id="titulo-editar-usuario" style={{ marginTop: 0 }}>Editar usuário</h3>
            <p>Atualize os dados de {editando.nome}.</p>
            <form onSubmit={salvarEdicao} className="usuarios-formulario" style={{ display: "grid", gap: 12 }}>
              <label>Nome completo<input required maxLength={100} value={formEdicao.nome} onChange={(e) => setFormEdicao((v) => ({ ...v, nome: e.target.value }))} /></label>
              <label>E-mail<input required type="email" maxLength={254} value={formEdicao.email} onChange={(e) => setFormEdicao((v) => ({ ...v, email: e.target.value }))} /></label>
              <label>Perfil<select value={formEdicao.perfil} onChange={(e) => setFormEdicao((v) => ({ ...v, perfil: e.target.value }))}>
                {PERFIS.map((perfil) => <option key={perfil} value={perfil}>{perfil}</option>)}
              </select></label>
              <label>Nova senha<input type="password" minLength={8} maxLength={1024} autoComplete="new-password" placeholder="Digite uma nova senha" value={formEdicao.senha} onChange={(e) => setFormEdicao((v) => ({ ...v, senha: e.target.value }))} /><span className="usuarios-ajuda-senha">Deixe em branco para manter a senha atual.</span></label>
              <div className="usuarios-edicao-conta">
                <div className="usuarios-edicao-situacao">
                  <strong>Situação:</strong>
                  <span className={editando.ativo ? "usuarios-edicao-badge usuarios-edicao-badge-ativo" : "usuarios-edicao-badge usuarios-edicao-badge-inativo"}>{editando.ativo ? "Ativo" : "Inativo"}</span>
                </div>
                <div className="usuarios-edicao-acoes-conta">
                  <button type="button" className="usuarios-botao-secundario" disabled={salvando}
                    onClick={() => alternarAtivoEdicao()}>{editando.ativo ? "Desativar conta" : "Ativar conta"}</button>
                  <button type="button" disabled={salvando || editando.id === usuarioAtual?.id}
                    onClick={() => excluirEdicao()}
                    className="usuarios-edicao-excluir">
                    Excluir usuário
                  </button>
                </div>
              </div>
              <div className="usuarios-edicao-rodape">
                <button type="button" className="usuarios-botao-secundario" disabled={salvando} onClick={() => setEditando(null)}>Cancelar</button>
                <button type="submit" disabled={salvando}>{salvando ? "Salvando..." : "Salvar alterações"}</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}
