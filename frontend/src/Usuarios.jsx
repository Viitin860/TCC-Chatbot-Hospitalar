import { useEffect, useState } from "react";
import "./Usuarios.css";

const API = "http://localhost:5000";
const PERFIS = ["colaborador", "ti", "administrador"];

async function consultarAPI(caminho, metodo = "GET", corpo) {
  const resposta = await fetch(`${API}${caminho}`, {
    method: metodo,
    credentials: "include",
    headers: corpo === undefined ? undefined : { "Content-Type": "application/json" },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  const dados = await resposta.json().catch(() => ({}));
  if (!resposta.ok) {
    const erro = new Error(dados.erro || "Não foi possível concluir a operação.");
    erro.status = resposta.status;
    throw erro;
  }
  return dados;
}

export default function Usuarios({ usuarioAtual, aoExpirarSessao }) {
  const [usuarios, setUsuarios] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const [sucesso, setSucesso] = useState("");
  const [novo, setNovo] = useState({ nome: "", email: "", senha: "", perfil: "colaborador" });

  function tratarErro(falha) {
    if (falha.status === 401) {
      aoExpirarSessao?.();
    } else {
      setErro(falha.message);
    }
  }

  async function carregarUsuarios() {
    setCarregando(true);
    setErro("");
    try {
      const dados = await consultarAPI("/usuarios");
      setUsuarios(dados.usuarios);
    } catch (falha) {
      tratarErro(falha);
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    let ativo = true;
    consultarAPI("/usuarios")
      .then((dados) => { if (ativo) setUsuarios(dados.usuarios); })
      .catch((falha) => {
        if (!ativo) return;
        if (falha.status === 401) aoExpirarSessao?.();
        else setErro(falha.message);
      })
      .finally(() => { if (ativo) setCarregando(false); });
    return () => { ativo = false; };
  }, [aoExpirarSessao]);

  async function cadastrar(evento) {
    evento.preventDefault();
    if (salvando) return;
    setSalvando(true);
    setErro("");
    setSucesso("");
    try {
      await consultarAPI("/usuarios", "POST", {
        nome: novo.nome.trim(), email: novo.email.trim().toLowerCase(),
        senha: novo.senha, perfil: novo.perfil,
      });
      setNovo({ nome: "", email: "", senha: "", perfil: "colaborador" });
      setSucesso("Usuário cadastrado com sucesso.");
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
    if (desativando && !window.confirm(`Desativar a conta de ${usuario.nome}?`)) return;
    setSalvando(true);
    setErro("");
    setSucesso("");
    try {
      const dados = await consultarAPI(`/usuarios/${usuario.id}`, "PATCH", alteracao);
      setUsuarios((anteriores) => anteriores.map((item) => item.id === usuario.id ? dados.usuario : item));
      setSucesso("Usuário atualizado com sucesso.");
    } catch (falha) {
      tratarErro(falha);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <main className="usuarios-pagina">
      <div className="usuarios-titulo">
        <div><h2>Gerenciamento de Usuários</h2><p>Cadastre contas e gerencie o acesso ao Synapstria.</p></div>
        <button type="button" onClick={carregarUsuarios} disabled={carregando || salvando}>Atualizar lista</button>
      </div>
      {erro && <p className="usuarios-alerta usuarios-erro" role="alert">{erro}</p>}
      {sucesso && <p className="usuarios-alerta usuarios-sucesso" role="status">{sucesso}</p>}
      <section className="usuarios-cartao">
        <h3>Cadastrar usuário</h3>
        <form className="usuarios-formulario" onSubmit={cadastrar}>
          <label>Nome completo<input required maxLength={100} value={novo.nome} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} /></label>
          <label>E-mail<input required type="email" maxLength={254} value={novo.email} onChange={(e) => setNovo({ ...novo, email: e.target.value })} /></label>
          <label>Senha inicial<input required type="password" minLength={8} autoComplete="new-password" value={novo.senha} onChange={(e) => setNovo({ ...novo, senha: e.target.value })} /></label>
          <label>Perfil<select value={novo.perfil} onChange={(e) => setNovo({ ...novo, perfil: e.target.value })}>{PERFIS.map((perfil) => <option key={perfil} value={perfil}>{perfil}</option>)}</select></label>
          <button type="submit" disabled={salvando}>{salvando ? "Salvando..." : "Cadastrar usuário"}</button>
        </form>
      </section>
      <section className="usuarios-cartao">
        <h3>Usuários cadastrados ({usuarios.length})</h3>
        {carregando ? <p>Carregando usuários...</p> : (
          <div className="usuarios-tabela-rolagem"><table className="usuarios-tabela"><thead><tr><th>Nome</th><th>E-mail</th><th>Perfil</th><th>Situação</th><th>Ação</th></tr></thead><tbody>
            {usuarios.map((usuario) => (
              <tr key={usuario.id}>
                <td>{usuario.nome}{usuario.id === usuarioAtual?.id ? " (você)" : ""}</td>
                <td>{usuario.email}</td>
                <td><select aria-label={`Perfil de ${usuario.nome}`} value={usuario.perfil} disabled={salvando} onChange={(e) => alterar(usuario, { perfil: e.target.value })}>{PERFIS.map((perfil) => <option key={perfil} value={perfil}>{perfil}</option>)}</select></td>
                <td><span className={usuario.ativo ? "usuarios-ativo" : "usuarios-inativo"}>{usuario.ativo ? "Ativo" : "Inativo"}</span></td>
                <td><button type="button" className="usuarios-botao-secundario" disabled={salvando} onClick={() => alterar(usuario, { ativo: !Boolean(usuario.ativo) })}>{usuario.ativo ? "Desativar" : "Ativar"}</button></td>
              </tr>
            ))}
          </tbody></table>{usuarios.length === 0 && <p>Nenhum usuário encontrado.</p>}</div>
        )}
      </section>
    </main>
  );
}
