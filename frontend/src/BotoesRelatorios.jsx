// Ações para solicitar e baixar relatórios PDF disponibilizados pela API.

import { useState } from "react";

const API = "http://localhost:5000";
const opcoes = [
  { tipo: "chamados", titulo: "Relatório de chamados", descricao: "Protocolos, setores, prioridades e situação dos chamados." },
  { tipo: "ia", titulo: "Relatório da IA", descricao: "Atendimentos finalizados, resoluções e encaminhamentos." },
  { tipo: "geral", titulo: "Relatório geral", descricao: "Indicadores consolidados de chamados e atendimentos." },
];

// Disponibiliza os botões para geração e download de relatórios.
export default function BotoesRelatorios() {
  const [inicio, setInicio] = useState("");
  const [fim, setFim] = useState("");
  const [baixando, setBaixando] = useState("");
  const [erro, setErro] = useState("");

  async function baixar(tipo) {
    if (baixando) return;
    if (inicio && fim && inicio > fim) {
      setErro("A data inicial não pode ser posterior à data final.");
      return;
    }
    setBaixando(tipo);
    setErro("");
    try {
      const params = new URLSearchParams();
      if (inicio) params.set("inicio", inicio);
      if (fim) params.set("fim", fim);
      const query = params.toString();
      const resposta = await fetch(`${API}/relatorios/${tipo}${query ? `?${query}` : ""}`, { credentials: "include" });
      if (!resposta.ok) {
        const dados = await resposta.json().catch(() => ({}));
        throw new Error(dados.erro || (resposta.status === 403 ? "Acesso não autorizado." : "Não foi possível gerar o PDF."));
      }
      const blob = await resposta.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `synapstria_relatorio_${tipo}_${inicio || "inicio"}_${fim || "fim"}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (falha) {
      setErro(falha.message || "Não foi possível gerar o relatório.");
    } finally {
      setBaixando("");
    }
  }

  return (
    <section aria-label="Gerador de relatórios" style={{ padding: 22, border: "1px solid #d5e5ec", borderRadius: 12, background: "#fff" }}>
      <h3 style={{ margin: "0 0 8px", color: "#103451" }}>Gerador de relatórios</h3>
      <p style={{ margin: "0 0 18px", color: "#526978" }}>Escolha um período ou deixe as datas em branco para consultar todo o histórico.</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 14, marginBottom: 20 }}>
        <label style={{ display: "grid", gap: 6, fontWeight: 600 }}>Data inicial
          <input type="date" value={inicio} onChange={(e) => { setInicio(e.target.value); setErro(""); }} style={{ padding: 10, border: "1px solid #b8cbd3", borderRadius: 8 }} />
        </label>
        <label style={{ display: "grid", gap: 6, fontWeight: 600 }}>Data final
          <input type="date" value={fim} onChange={(e) => { setFim(e.target.value); setErro(""); }} style={{ padding: 10, border: "1px solid #b8cbd3", borderRadius: 8 }} />
        </label>
        <button type="button" onClick={() => { setInicio(""); setFim(""); setErro(""); }} style={{ alignSelf: "end", padding: 11, border: "1px solid #b8cbd3", borderRadius: 8, background: "#f6fafb", cursor: "pointer" }}>Limpar datas</button>
      </div>
      <div style={{ display: "grid", gap: 12 }}>
        {opcoes.map(({ tipo, titulo, descricao }) => (
          <div key={tipo} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12, padding: 14, border: "1px solid #d5e5ec", borderRadius: 9, background: "#f5fafc" }}>
            <div><strong style={{ color: "#103451" }}>{titulo}</strong><p style={{ margin: "5px 0 0", color: "#526978", fontSize: 13 }}>{descricao}</p></div>
            <button type="button" disabled={Boolean(baixando) || Boolean(inicio && fim && inicio > fim)} onClick={() => baixar(tipo)} style={{ background: "#087f8c", color: "white", border: 0, borderRadius: 7, padding: "10px 14px", cursor: baixando ? "wait" : "pointer", fontWeight: 600 }}>
              {baixando === tipo ? "Gerando PDF..." : "Baixar PDF"}
            </button>
          </div>
        ))}
      </div>
      {erro && <p role="alert" style={{ color: "#b42318" }}>{erro}</p>}
    </section>
  );
}
