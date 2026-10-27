
import { useEffect, useState } from "react";
import "./PainelTI.css";

const API = "http://localhost:5000";

function PainelTI() {
  const [chamados, setChamados] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");

  async function carregarChamados() {
    setCarregando(true);
    setErro("");

    try {
      const resposta = await fetch(`${API}/chamados`);

      if (!resposta.ok) {
        throw new Error("Erro ao consultar chamados.");
      }

      const dados = await resposta.json();
      setChamados(dados.chamados || []);
    } catch (erro) {
      console.error(erro);
      setErro("Não foi possível carregar os chamados.");
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    carregarChamados();
  }, []);

  function formatarProtocolo(id) {
    return `#${String(id).padStart(4, "0")}`;
  }

  return (
    <section className="painel-ti">
      <div className="painel-topo">
        <div>
          <h2>Painel de Chamados — TI</h2>
          <p>
            Acompanhe as solicitações dos setores hospitalares.
          </p>
        </div>

        <button
          type="button"
          onClick={carregarChamados}
          disabled={carregando}
        >
          {carregando ? "Carregando..." : "Atualizar"}
        </button>
      </div>

      <div className="painel-resumo">
        <div className="resumo-item">
          <span>Total de chamados</span>
          <strong>{chamados.length}</strong>
        </div>

        <div className="resumo-item">
          <span>Chamados abertos</span>
          <strong>
            {chamados.filter(
              (chamado) => chamado.status === "Aberto"
            ).length}
          </strong>
        </div>

        <div className="resumo-item">
          <span>Prioridade alta ou crítica</span>
          <strong>
            {chamados.filter(
              (chamado) =>
                chamado.prioridade === "Alta" ||
                chamado.prioridade === "Crítica"
            ).length}
          </strong>
        </div>
      </div>

      {erro && <p className="painel-erro">{erro}</p>}

      {!erro && !carregando && chamados.length === 0 && (
        <p>Nenhum chamado registrado até o momento.</p>
      )}

      {!erro && chamados.length > 0 && (
        <div className="tabela-container">
          <table className="tabela-chamados">
            <thead>
              <tr>
                <th>Protocolo</th>
                <th>Setor</th>
                <th>Descrição</th>
                <th>Categoria</th>
                <th>Prioridade</th>
                <th>Nível</th>
                <th>Status</th>
              </tr>
            </thead>

            <tbody>
              {chamados.map((chamado) => (
                <tr key={chamado.id}>
                  <td>
                    <strong>
                      {formatarProtocolo(chamado.id)}
                    </strong>
                  </td>
                  <td>{chamado.setor}</td>
                  <td>{chamado.descricao}</td>
                  <td>{chamado.categoria}</td>
                  <td>
                    <span
                      className={`prioridade prioridade-${String(
                        chamado.prioridade
                      ).toLowerCase()}`}
                    >
                      {chamado.prioridade}
                    </span>
                  </td>
                  <td>{chamado.nivel}</td>
                  <td>{chamado.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default PainelTI;
