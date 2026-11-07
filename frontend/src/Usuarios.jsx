
import { useEffect, useRef, useState } from "react";
import "./Usuarios.css";

const API = "http://localhost:5000";
const PERFIS = ["colaborador", "ti", "administrador"];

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

export default function Usuarios({ usuarioAtual, aoExpirarSessao }) {
  const [usuarios, setUsuarios] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);

  const [toast, setToast] = useState(null);
  const temporizadorToast = useRef(null);

  const [novo, setNovo] = useState({
    nome: "",
    email: "",
    senha: "",
    perfil: "colaborador",
  });

  function fecharToast() {
    clearTimeout(temporizadorToast.current);
    setToast(null);
  }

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

  async function alterar(usuario, alteracao) {
    if (salvando) return;

    const desativando = alteracao.ativo === false;

    if (
      desativando &&
      !window.confirm(`Desativar a conta de ${usuario.nome}?`)
    ) {
      return;
    }

    setSalvando(true);

    try {
      const dados = await consultarAPI(
        `/usuarios/${usuario.id}`,
        "PATCH",
        alteracao
      );

      setUsuarios((anteriores) =>
        anteriores.map((item) =>
          item.id === usuario.id ? dados.usuario : item
        )
      );

      mostrarToast("Usuário atualizado com sucesso.");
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
                {usuarios.map((usuario) => (
                  <tr key={usuario.id}>
                    <td>
                      {usuario.nome}
                      {usuario.id === usuarioAtual?.id
                        ? " (você)"
                        : ""}
                    </td>

                    <td>{usuario.email}</td>

                    <td>
                      <select
                        aria-label={`Perfil de ${usuario.nome}`}
                        value={usuario.perfil}
                        disabled={salvando}
                        onChange={(e) =>
                          alterar(usuario, {
                            perfil: e.target.value,
                          })
                        }
                      >
                        {PERFIS.map((perfil) => (
                          <option key={perfil} value={perfil}>
                            {perfil}
                          </option>
                        ))}
                      </select>
                    </td>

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
                      <button
                        type="button"
                        className="usuarios-botao-secundario"
                        disabled={salvando}
                        onClick={() =>
                          alterar(usuario, {
                            ativo: !Boolean(usuario.ativo),
                          })
                        }
                      >
                        {usuario.ativo ? "Desativar" : "Ativar"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {usuarios.length === 0 && (
              <p>Nenhum usuário encontrado.</p>
            )}
          </div>
        )}
      </section>
    </main>
  );
}
