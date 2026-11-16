// Painel da equipe de TI: consulta, filtros e atualização de chamados.

import TabelaNavegacao, { useTabelaNavegacao } from "./TabelaNavegacao";
import { useEffect, useRef, useState } from "react";
import "./PainelTI.css";
import { formatarProtocolo } from "./protocolo";
import FiltrosChamados, { aplicarFiltros } from "./FiltrosChamados";

const API = "http://localhost:5000";


const pesquisarChamado = (c) => [formatarProtocolo(c.id), c.colaborador, c.setor, c.descricao, c.categoria, c.prioridade, c.status];
const ordenarChamado = (a, b, ordem) => (ordem === "antigos" ? 1 : -1) * (Number(a.id) - Number(b.id));

// Gerencia a listagem e a atualização de chamados pela equipe de TI.
function PainelTI() {
  const [chamados, setChamados] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [chamadoSelecionado, setChamadoSelecionado] = useState(null);
  const [status, setStatus] = useState("Aberto");
  const [observacoes, setObservacoes] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [toast, setToast] = useState(null);
  const [filtros, setFiltros] = useState({ status: "Todos", inicio: "", fim: "" });
  const chamadosFiltrados = aplicarFiltros(chamados, filtros);
  const tabela = useTabelaNavegacao(chamadosFiltrados, { pesquisar: pesquisarChamado, ordenar: ordenarChamado, chaveFiltros: JSON.stringify(filtros) });

  const formularioRef = useRef(null);
  const temporizadorToast = useRef(null);
  const proximaRolagem = useRef(0);
  const [solicitacaoRolagem, setSolicitacaoRolagem] = useState(0);

  // Mostra o resultado de uma operação ao usuário.
  function mostrarToast(mensagem, tipo = "sucesso") {
    clearTimeout(temporizadorToast.current);
    setToast({ id: Date.now(), mensagem, tipo });
    temporizadorToast.current = setTimeout(() => setToast(null), 5000);
  }

  // Fecha a notificação exibida.
  function fecharToast() {
    clearTimeout(temporizadorToast.current);
    setToast(null);
  }

  useEffect(() => {
    return () => clearTimeout(temporizadorToast.current);
  }, []);

  // O efeito roda após o React renderizar o formulário, inclusive quando
  // o usuário troca diretamente de um chamado selecionado para outro.
  useEffect(() => {
    if (!chamadoSelecionado || solicitacaoRolagem === 0) return;
    const elemento = formularioRef.current;
    if (!elemento) return;
    const animacao = window.requestAnimationFrame(() => {
      elemento.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
        block: "start",
      });
    });
    return () => window.cancelAnimationFrame(animacao);
  }, [solicitacaoRolagem, chamadoSelecionado?.id]);

  // Apresenta data e hora em formato legível.
  function formatarData(data) {
    if (!data) return "Não informada";
    const partes = String(data).match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
    if (!partes) return "Não informada";
    return `${partes[3]}/${partes[2]}/${partes[1]}${partes[4] ? ` ${partes[4]}:${partes[5]}` : ""}`;
  }

  async function consultarAPI(caminho, opcoes = {}) {
    const resposta = await fetch(`${API}${caminho}`, {
      ...opcoes,
      credentials: "include",
    });
    const dados = await resposta.json().catch(() => ({}));
    if (!resposta.ok) {
      if (resposta.status === 401) {
        throw new Error("Sua sessão expirou. Saia do sistema e faça login novamente.");
      }
      if (resposta.status === 403) {
        throw new Error("Você não possui permissão para acessar esta funcionalidade.");
      }
      throw new Error(dados.erro || "Não foi possível concluir a solicitação.");
    }
    return dados;
  }

  async function carregarChamados(exibirNotificacao = false) {
    setCarregando(true);
    setErro("");
    try {
      const dados = await consultarAPI("/chamados");
      setChamados(dados.chamados || []);
      if (exibirNotificacao) mostrarToast("Lista de chamados atualizada com sucesso.");
    } catch (falha) {
      console.error("Erro ao carregar chamados:", falha);
      setErro(falha.message);
      setChamados([]);
      mostrarToast(falha.message, "erro");
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    carregarChamados();
  }, []);

  // Abre os detalhes do chamado selecionado para gerenciamento.
  function gerenciarChamado(chamado) {
    if (salvando) return;
    setChamadoSelecionado(chamado);
    setStatus(chamado.status);
    setObservacoes(chamado.observacoes || "");
    proximaRolagem.current += 1;
    setSolicitacaoRolagem(proximaRolagem.current);
  }

  // Descarta a edição atual e retorna à listagem.
  function cancelarEdicao() {
    if (salvando) return;
    setChamadoSelecionado(null);
  }

  async function salvarAlteracoes(evento) {
    evento.preventDefault();
    if (!chamadoSelecionado || salvando) return;
    setSalvando(true);
    try {
      const dados = await consultarAPI(`/chamados/${chamadoSelecionado.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, observacoes }),
      });
      setChamados((anteriores) =>
        anteriores.map((chamado) =>
          chamado.id === dados.chamado.id ? dados.chamado : chamado
        )
      );
      setChamadoSelecionado(null);
      mostrarToast(
        `Chamado ${formatarProtocolo(dados.chamado.id)} atualizado com sucesso!`
      );
    } catch (falha) {
      console.error("Erro ao atualizar chamado:", falha);
      mostrarToast(falha.message, "erro");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <section className="painel-ti">
      {toast && (
        <div
          key={toast.id}
          className={`painel-toast painel-toast-${toast.tipo}`}
          role={toast.tipo === "erro" ? "alert" : "status"}
        >
          <span className="painel-toast-icone" aria-hidden="true">
            {toast.tipo === "sucesso" ? "✓" : toast.tipo === "erro" ? "!" : "⚠"}
          </span>
          <div className="painel-toast-conteudo">
            <strong>{toast.tipo === "sucesso" ? "Operação concluída" : toast.tipo === "erro" ? "Não foi possível concluir" : "Atenção"}</strong>
            <p>{toast.mensagem}</p>
          </div>
          <button
            type="button"
            className="painel-toast-fechar"
            onClick={fecharToast}
            aria-label="Fechar notificação"
          >×</button>
        </div>
      )}

      <div className="painel-topo">
        <div>
          <h2>Painel de Chamados — TI</h2>
          <p>Acompanhe e gerencie as solicitações dos setores hospitalares.</p>
        </div>
        <button
          type="button"
          onClick={() => carregarChamados(true)}
          disabled={carregando || salvando}
        >{carregando ? "Carregando..." : "Atualizar"}</button>
      </div>

      <div className="painel-resumo">
        <div className="resumo-item">
          <span>Total de chamados</span><strong>{chamados.length}</strong>
        </div>
        <div className="resumo-item">
          <span>Chamados abertos</span>
          <strong>{chamados.filter((chamado) => chamado.status === "Aberto").length}</strong>
        </div>
        <div className="resumo-item">
          <span>Chamados em andamento</span>
          <strong>{chamados.filter((chamado) => chamado.status === "Em andamento").length}</strong>
        </div>
      </div>


      <FiltrosChamados filtros={filtros} aoAlterar={setFiltros} total={chamados.length} exibidos={chamadosFiltrados.length} />

      {!erro && !carregando && chamados.length > 0 && <TabelaNavegacao tabela={tabela} rotulo="chamados" />}
      {erro && <p className="painel-erro" role="alert">{erro}</p>}
      {!erro && !carregando && chamados.length === 0 && (
        <p>Nenhum chamado registrado até o momento.</p>
      )}

      {!erro && chamados.length > 0 && chamadosFiltrados.length === 0 && (
        <p role="status">Nenhum chamado encontrado para os filtros selecionados.</p>
      )}

      {!erro && chamadosFiltrados.length > 0 && (
        <div className="tabela-container">
          <table className="tabela-chamados">
            <thead>
              <tr>
                <th>Protocolo</th><th>Colaborador</th><th>Setor</th><th>Data</th><th>Descrição</th>
                <th>Categoria</th><th>Prioridade</th>
                <th>Status</th><th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {tabela.visiveis.map((chamado) => (
                <tr key={chamado.id}>
                  <td><strong>{formatarProtocolo(chamado.id)}</strong></td>
                  <td>{chamado.colaborador || "Não identificado"}</td>
                  <td>{chamado.setor}</td>
                  <td>{formatarData(chamado.criado_em)}</td>
                  <td>
                    <div className="descricao-resumida" title={chamado.descricao}>
                      {chamado.descricao}
                    </div>
                  </td>
                  <td>{chamado.categoria}</td>
                  <td>
                    <span className={`prioridade prioridade-${String(chamado.prioridade).toLowerCase()}`}>
                      {chamado.prioridade}
                    </span>
                  </td>
                  <td>{chamado.status}</td>
                  <td>
                    <button
                      type="button"
                      className="botao-gerenciar"
                      onClick={() => gerenciarChamado(chamado)}
                      disabled={salvando}
                    >Gerenciar</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {chamadoSelecionado && (
        <div className="formulario-gerenciamento" ref={formularioRef}>
          <h3>Gerenciar chamado {formatarProtocolo(chamadoSelecionado.id)}</h3>
          <p><strong>Colaborador:</strong> {chamadoSelecionado.colaborador || "Não identificado"}</p>
          <p><strong>Setor:</strong> {chamadoSelecionado.setor}</p>
          <p><strong>Data de abertura:</strong> {formatarData(chamadoSelecionado.criado_em)}</p>
          <p><strong>Problema:</strong> {chamadoSelecionado.descricao}</p>
          <p><strong>Prioridade:</strong> {chamadoSelecionado.prioridade}</p>
          <p><strong>Justificativa da prioridade:</strong> {chamadoSelecionado.justificativa_prioridade || "Não registrada (chamado anterior à triagem inteligente)."}</p>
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
            <label htmlFor="observacoes-chamado">Observações do técnico</label>
            <textarea
              id="observacoes-chamado"
              value={observacoes}
              onChange={(evento) => setObservacoes(evento.target.value)}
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
              >Cancelar</button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}

export default PainelTI;
