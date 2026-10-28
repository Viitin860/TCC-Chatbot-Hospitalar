
import { useEffect, useState } from "react";
import "./PainelTI.css";

const API = "http://localhost:5000";

function PainelTI() {
  const [chamados, setChamados] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");

  const [chamadoSelecionado, setChamadoSelecionado] = useState(null);
  const [status, setStatus] = useState("Aberto");
  const [observacoes, setObservacoes] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [mensagem, setMensagem] = useState("");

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

  function gerenciarChamado(chamado) {
    setChamadoSelecionado(chamado);
    setStatus(chamado.status);
    setObservacoes(chamado.observacoes || "");
    setMensagem("");
  }

  function cancelarEdicao() {
    setChamadoSelecionado(null);
    setMensagem("");
  }

  async function salvarAlteracoes(evento) {
    evento.preventDefault();

    if (!chamadoSelecionado || salvando) return;

    setSalvando(true);
    setMensagem("");

    try {
      const resposta = await fetch(
        `${API}/chamados/${chamadoSelecionado.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            status,
            observacoes
          })
        }
      );

      const dados = await resposta.json();

      if (!resposta.ok) {
        throw new Error(
          dados.erro || "Não foi possível atualizar o chamado."
        );
      }

      setChamados((anteriores) =>
        anteriores.map((chamado) =>
          chamado.id === dados.chamado.id
            ? dados.chamado
            : chamado
        )
      );

      setChamadoSelecionado(null);
      setMensagem(
        `Chamado ${formatarProtocolo(dados.chamado.id)} atualizado com sucesso!`
      );
    } catch (erro) {
      console.error(erro);
      setMensagem(erro.message);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <section className="painel-ti">
      <div className="painel-topo">
        <div>
          <h2>Painel de Chamados — TI</h2>
          <p>Acompanhe e gerencie as solicitações dos setores hospitalares.</p>
        </div>

        <button
          type="button"
          onClick={carregarChamados}
          disabled={carregando || salvando}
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

      {mensagem && (
        <p className="painel-mensagem" role="status">
          {mensagem}
        </p>
      )}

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
                <th>Ações</th>
              </tr>
            </thead>

            <tbody>
              {chamados.map((chamado) => (
                <tr key={chamado.id}>
                  <td>
                    <strong>{formatarProtocolo(chamado.id)}</strong>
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
                  <td>
                    <button
                      type="button"
                      className="botao-gerenciar"
                      onClick={() => gerenciarChamado(chamado)}
                    >
                      Gerenciar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {chamadoSelecionado && (
        <div className="formulario-gerenciamento">
          <h3>
            Gerenciar chamado {formatarProtocolo(chamadoSelecionado.id)}
          </h3>

          <p>
            <strong>Setor:</strong> {chamadoSelecionado.setor}
          </p>

          <p>
            <strong>Problema:</strong> {chamadoSelecionado.descricao}
          </p>

          <form onSubmit={salvarAlteracoes}>
            <label htmlFor="status-chamado">Status do chamado</label>

            <select
              id="status-chamado"
              value={status}
              onChange={(evento) => setStatus(evento.target.value)}
              disabled={salvando}
            >
              <option value="Aberto">Aberto</option>
              <option value="Em andamento">Em andamento</option>
              <option value="Resolvido">Resolvido</option>
            </select>

            <label htmlFor="observacoes-chamado">
              Observações do técnico
            </label>

            <textarea
              id="observacoes-chamado"
              value={observacoes}
              onChange={(evento) =>
                setObservacoes(evento.target.value)
              }
              maxLength={2000}
              rows={5}
              placeholder="Descreva as ações realizadas no atendimento..."
              disabled={salvando}
            />

            <div className="acoes-gerenciamento">
              <button type="submit" disabled={salvando}>
                {salvando ? "Salvando..." : "Salvar alterações"}
              </button>

              <button
                type="button"
                className="botao-cancelar"
                onClick={cancelarEdicao}
                disabled={salvando}
              >
                Cancelar
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}

export default PainelTI;
