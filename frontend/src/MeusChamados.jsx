// Área do colaborador: consulta e acompanhamento dos próprios chamados.

import TabelaNavegacao, { useTabelaNavegacao } from "./TabelaNavegacao";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatarProtocolo } from "./protocolo";
import FiltrosChamados, { aplicarFiltros } from "./FiltrosChamados";
import "./MeusChamados.css";

const API = "http://localhost:5000";

// Formata as datas dos chamados sem alterar o fuso armazenado.
function formatarData(valor) {
  if (!valor || typeof valor !== "string") return "Não informada";
  // O SQLite armazena data e hora local sem fuso; não converter para UTC.
  const partes = valor.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
  if (!partes) return valor;
  const [, ano, mes, dia, hora, minuto] = partes;
  return `${dia}/${mes}/${ano}${hora ? ` às ${hora}:${minuto}` : ""}`;
}


const pesquisarChamado = (c) => [formatarProtocolo(c.id), c.colaborador, c.setor, c.descricao, c.categoria, c.prioridade, c.status];
const ordenarChamado = (a, b, ordem) => (ordem === "antigos" ? 1 : -1) * (Number(a.id) - Number(b.id));

// Exibe os chamados pertencentes ao colaborador autenticado.
export default function MeusChamados() {
  const [chamados, setChamados] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [selecionado, setSelecionado] = useState(null);
  const [filtros, setFiltros] = useState({ status: "Todos", inicio: "", fim: "" });
  const detalheRef = useRef(null);

  useEffect(() => {
    if (selecionado !== null && detalheRef.current) {
      detalheRef.current.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        block: "start",
      });
    }
  }, [selecionado]);

  const carregar = useCallback(async (signal) => {
    setCarregando(true);
    setErro("");
    try {
      const resposta = await fetch(`${API}/meus-chamados`, {
        credentials: "include", signal,
      });
      const dados = await resposta.json().catch(() => ({}));
      if (!resposta.ok) {
        throw new Error(resposta.status === 401
          ? "Sua sessão expirou. Entre novamente."
          : dados.erro || "Não foi possível consultar seus chamados.");
      }
      setChamados(Array.isArray(dados.chamados) ? dados.chamados : []);
    } catch (falha) {
      if (falha.name === "AbortError") return;
      setErro(falha.message);
      setChamados([]);
    } finally {
      if (!signal?.aborted) setCarregando(false);
    }
  }, []);

  useEffect(() => {
    const controle = new AbortController();
    carregar(controle.signal);
    return () => controle.abort();
  }, [carregar]);

  const chamadosFiltrados = aplicarFiltros(chamados, filtros);
  const tabela = useTabelaNavegacao(chamadosFiltrados, { pesquisar: pesquisarChamado, ordenar: ordenarChamado, chaveFiltros: JSON.stringify(filtros) });
  const detalhe = chamadosFiltrados.find((item) => item.id === selecionado);
  const contar = (status) => chamados.filter((item) => item.status === status).length;

  return (
    <main className="meus-chamados" aria-label="Meus chamados">
      <header className="meus-chamados-cabecalho">
        <div><h2>Meus Chamados</h2><p>Consulte o andamento das suas solicitações de TI.</p></div>
        <button type="button" onClick={() => carregar()} disabled={carregando}>
          {carregando ? "Atualizando..." : "Atualizar"}
        </button>
      </header>
      <div className="meus-chamados-indicadores">
        <div><span>Abertos</span><strong>{contar("Aberto")}</strong></div>
        <div><span>Em andamento</span><strong>{contar("Em andamento")}</strong></div>
        <div><span>Resolvidos</span><strong>{contar("Resolvido")}</strong></div>
      </div>
      <FiltrosChamados filtros={filtros} aoAlterar={setFiltros} total={chamados.length} exibidos={chamadosFiltrados.length} />
      {!erro && !carregando && chamados.length > 0 && <TabelaNavegacao tabela={tabela} rotulo="chamados" />}
      {erro && <p className="meus-chamados-erro" role="alert">{erro}</p>}
      {!erro && carregando && <p role="status">Consultando seus chamados...</p>}
      {!erro && !carregando && chamados.length === 0 && (
        <p className="meus-chamados-vazio">Você ainda não possui chamados vinculados à sua conta. Chamados antigos sem identificação de autor não aparecem aqui.</p>
      )}
      {!erro && !carregando && chamados.length > 0 && chamadosFiltrados.length === 0 && (
        <p role="status">Nenhum chamado encontrado para os filtros selecionados.</p>
      )}
      {!erro && chamadosFiltrados.length > 0 && (
        <div className="meus-chamados-tabela-rolagem">
          <table className="meus-chamados-tabela">
            <thead><tr><th>Protocolo</th><th>Setor</th><th>Descrição</th><th>Abertura</th><th>Status</th><th>Ações</th></tr></thead>
            <tbody>{tabela.visiveis.map((chamado) => (
              <tr key={chamado.id}>
                <td><strong>{formatarProtocolo(chamado.id)}</strong></td>
                <td>{chamado.setor}</td>
                <td><span className="meus-chamados-resumo" title={chamado.descricao}>{chamado.descricao}</span></td>
                <td>{formatarData(chamado.criado_em)}</td>
                <td><span className="meus-chamados-status">{chamado.status}</span></td>
                <td><button type="button" onClick={() => setSelecionado(selecionado === chamado.id ? null : chamado.id)}>{selecionado === chamado.id ? "Fechar" : "Detalhes"}</button></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {detalhe && (
        <section ref={detalheRef} className="meus-chamados-detalhe" aria-label="Detalhes do chamado">
          <h3>Chamado {formatarProtocolo(detalhe.id)}</h3>
          <p><strong>Setor:</strong> {detalhe.setor}</p>
          <p><strong>Descrição:</strong> {detalhe.descricao}</p>
          <p><strong>Aberto em:</strong> {formatarData(detalhe.criado_em)}</p>
          <p><strong>Última atualização:</strong> {formatarData(detalhe.atualizado_em)}</p>
          <p><strong>Status:</strong> {detalhe.status}</p>
          <div className="meus-chamados-observacoes">
            <strong>Observações da equipe de TI:</strong>
            <p>{detalhe.observacoes?.trim() || "Nenhuma observação registrada até o momento."}</p>
          </div>
          <button type="button" onClick={() => setSelecionado(null)}>Fechar detalhes</button>
        </section>
      )}
    </main>
  );
}
