// Painel IA: consulta do histórico de atendimentos e indicadores de resultado.

import TabelaNavegacao, { useTabelaNavegacao } from "./TabelaNavegacao";
import { useCallback, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import { formatarProtocolo } from "./protocolo";
import "./HistoricoAtendimentos.css";

const API = "http://localhost:5000";

// Formata a data local do atendimento para apresentação.
function formatarData(valor) {
  if (!valor) return "Não informada";
  const p = String(valor).match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
  return p ? `${p[3]}/${p[2]}/${p[1]}${p[4] ? ` às ${p[4]}:${p[5]}` : ""}` : String(valor);
}

// Obtém o identificador exibido para o atendimento.
function protocolo(item) {
  return item.resultado === "Resolvido pela IA"
    ? `IA${String(item.id).padStart(4, "0")}`
    : item.chamado_id ? formatarProtocolo(item.chamado_id) : "Não informado";
}

const pesquisarAtendimento = (item) => [protocolo(item), item.colaborador, item.setor, item.descricao, item.resultado];
const ordenarAtendimento = (a, b, ordem) => {
  const dataA = String(a.finalizado_em || a.criado_em || "");
  const dataB = String(b.finalizado_em || b.criado_em || "");
  const resultado = dataA.localeCompare(dataB) || (Number(a.id) - Number(b.id));
  return ordem === "antigos" ? resultado : -resultado;
};

// Apresenta os indicadores e registros de atendimentos da IA.
export default function HistoricoAtendimentos() {
  const [itens, setItens] = useState([]);
  const [dataInicial, setDataInicial] = useState("");
  const [dataFinal, setDataFinal] = useState("");
  const detalheRef = useRef(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [detalhe, setDetalhe] = useState(null);
  const [abrindo, setAbrindo] = useState(false);
  const [erroDetalhe, setErroDetalhe] = useState("");

  useEffect(() => {
    if (!detalhe || !detalheRef.current) return;
    const frame = window.requestAnimationFrame(() => {
      detalheRef.current?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        block: "start"
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [detalhe]);

  const carregar = useCallback(async (signal) => {
    setCarregando(true);
    setErro("");
    try {
      const resposta = await fetch(`${API}/historico-atendimentos`, { credentials: "include", signal });
      const dados = await resposta.json().catch(() => ({}));
      if (!resposta.ok) throw new Error(dados.erro || "Não foi possível consultar o histórico.");
      setItens(Array.isArray(dados.atendimentos) ? dados.atendimentos : []);
      setDetalhe(null);
    } catch (falha) {
      if (falha.name === "AbortError") return;
      setErro(falha.message);
      setItens([]);
    } finally {
      if (!signal?.aborted) setCarregando(false);
    }
  }, []);

  useEffect(() => {
    const controle = new AbortController();
    carregar(controle.signal);
    return () => controle.abort();
  }, [carregar]);

  async function abrirDetalhes(item) {
    if (detalhe?.atendimento.id === item.id) { setDetalhe(null); return; }
    setAbrindo(true);
    setErroDetalhe("");
    setDetalhe(null);
    try {
      const resposta = await fetch(`${API}/atendimentos/${item.id}`, { credentials: "include" });
      const dados = await resposta.json().catch(() => ({}));
      if (!resposta.ok) throw new Error(dados.erro || "Não foi possível consultar as mensagens.");
      setDetalhe(dados);
    } catch (falha) {
      setErroDetalhe(falha.message);
    } finally {
      setAbrindo(false);
    }
  }

  // Os cards contam todos os atendimentos finalizados; a tabela lista apenas os resolvidos pela IA.
  const filtrados = itens.filter((item) => {
    if (item.resultado !== "Resolvido pela IA") return false;
    const dia = String(item.finalizado_em || item.criado_em || "").slice(0, 10);
    return (!dataInicial || dia >= dataInicial) && (!dataFinal || dia <= dataFinal);
  });
  const tabela = useTabelaNavegacao(filtrados, { pesquisar: pesquisarAtendimento, ordenar: ordenarAtendimento, chaveFiltros: `${dataInicial}|${dataFinal}` });
  const resolvidos = itens.filter((item) => item.resultado === "Resolvido pela IA").length;
  const encaminhados = itens.filter((item) => item.resultado === "Encaminhado para TI").length;

  return (
    <main className="historico-ia" aria-label="Painel IA">
      <header className="historico-ia-topo">
        <div><h2>Painel IA</h2><p>Acompanhe os atendimentos realizados e consulte as resoluções da IA.</p></div>
        <button type="button" onClick={() => carregar()} disabled={carregando || abrindo}>Atualizar</button>
      </header>
      <div className="historico-ia-indicadores">
        <div><span>Atendimentos realizados</span><strong>{itens.length}</strong></div>
        <div><span>Resolvidos pela IA</span><strong>{resolvidos}</strong></div>
        <div><span>Encaminhados à TI</span><strong>{encaminhados}</strong></div>
      </div>
      <div className="historico-ia-filtros">
        <label htmlFor="ia-data-inicial">Data inicial</label>
        <input id="ia-data-inicial" type="date" value={dataInicial} max={dataFinal || undefined} onChange={(e) => { setDataInicial(e.target.value); setDetalhe(null); }} />
        <label htmlFor="ia-data-final">Data final</label>
        <input id="ia-data-final" type="date" value={dataFinal} min={dataInicial || undefined} onChange={(e) => { setDataFinal(e.target.value); setDetalhe(null); }} />
        <button type="button" className="historico-ia-limpar" onClick={() => { setDataInicial(""); setDataFinal(""); setDetalhe(null); }} disabled={!dataInicial && !dataFinal}>Limpar datas</button>
        <span role="status">{filtrados.length} resolvido(s) pela IA</span>
      </div>
      {!erro && !carregando && <TabelaNavegacao tabela={tabela} rotulo="atendimentos" />}
      {carregando && <p role="status">Carregando histórico...</p>}
      {erro && <p role="alert" className="historico-ia-erro">{erro}</p>}
      {!erro && !carregando && filtrados.length === 0 && <p>Nenhum atendimento resolvido pela IA encontrado neste período.</p>}
      {!erro && !carregando && filtrados.length > 0 && (
        <div className="historico-ia-tabela-scroll">
          <table className="historico-ia-tabela">
            <thead><tr><th>Protocolo</th><th>Colaborador</th><th>Setor</th><th>Problema</th><th>Data</th><th>Resultado</th><th>Ações</th></tr></thead>
            <tbody>{tabela.visiveis.map((item) => (
              <tr key={item.id}>
                <td><strong>{protocolo(item)}</strong></td>
                <td>{item.colaborador || "Não identificado"}</td>
                <td>{item.setor}</td>
                <td><span className="historico-ia-descricao" title={item.descricao}>{item.descricao}</span></td>
                <td>{formatarData(item.finalizado_em || item.criado_em)}</td>
                <td>{item.resultado}</td>
                <td><button type="button" disabled={abrindo} onClick={() => abrirDetalhes(item)}>{detalhe?.atendimento.id === item.id ? "Fechar" : "Detalhes"}</button></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {erroDetalhe && <p className="historico-ia-erro" role="alert">{erroDetalhe}</p>}
      {detalhe && (
        <section ref={detalheRef} className="historico-ia-detalhe" aria-label="Detalhes do atendimento">
          <h3>Atendimento {protocolo(detalhe.atendimento)}</h3>
          <p><strong>Setor:</strong> {detalhe.atendimento.setor}</p>
          <p><strong>Problema:</strong> {detalhe.atendimento.descricao}</p>
          <p><strong>Iniciado em:</strong> {formatarData(detalhe.atendimento.criado_em)}</p>
          <p><strong>Finalizado em:</strong> {formatarData(detalhe.atendimento.finalizado_em)}</p>
          <p><strong>Resultado:</strong> {detalhe.atendimento.resultado}</p>
          <h4>Conversa registrada</h4>
          {detalhe.interacoes?.length ? (
            <ol className="historico-ia-conversa">{detalhe.interacoes.map((msg) => (
              <li key={msg.id}><strong>{msg.autor === "usuario" ? "Colaborador" : "Synapstria IA"}</strong><div className="historico-ia-mensagem"><ReactMarkdown>{msg.mensagem}</ReactMarkdown></div></li>
            ))}</ol>
          ) : <p>Não há mensagens registradas neste atendimento.</p>}
          <button type="button" onClick={() => setDetalhe(null)}>Fechar detalhes</button>
        </section>
      )}
    </main>
  );
}
