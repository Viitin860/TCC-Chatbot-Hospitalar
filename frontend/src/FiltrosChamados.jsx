// Filtros reutilizáveis para pesquisar chamados por período e situação.

import "./FiltrosChamados.css";

// As datas do SQLite são locais, no formato AAAA-MM-DD HH:MM:SS.
// A comparação usa apenas o dia e evita conversões indevidas de fuso horário.
export function aplicarFiltros(chamados, filtros) {
  if (filtros.inicio && filtros.fim && filtros.inicio > filtros.fim) return [];
  return chamados.filter((chamado) => {
    if (filtros.status !== "Todos" && chamado.status !== filtros.status) return false;
    const dia = typeof chamado.criado_em === "string" ? chamado.criado_em.slice(0, 10) : "";
    if (filtros.inicio && (!dia || dia < filtros.inicio)) return false;
    if (filtros.fim && (!dia || dia > filtros.fim)) return false;
    return true;
  });
}

// Apresenta os campos de filtragem e comunica as alterações.
export default function FiltrosChamados({ filtros, aoAlterar, total, exibidos }) {
  const atualizar = (campo, valor) => aoAlterar((anterior) => ({ ...anterior, [campo]: valor }));
  const intervaloInvalido = Boolean(filtros.inicio && filtros.fim && filtros.inicio > filtros.fim);
  return (
    <section className="syn-filtros" aria-label="Filtrar chamados">
      <div className="syn-filtros-campos">
        <label>Status
          <select value={filtros.status} onChange={(e) => atualizar("status", e.target.value)}>
            <option value="Todos">Todos os status</option>
            <option value="Aberto">Aberto</option>
            <option value="Em andamento">Em andamento</option>
            <option value="Resolvido">Resolvido</option>
          </select>
        </label>
        <label>Data inicial
          <input type="date" value={filtros.inicio} max={filtros.fim || undefined} onChange={(e) => atualizar("inicio", e.target.value)} />
        </label>
        <label>Data final
          <input type="date" value={filtros.fim} min={filtros.inicio || undefined} onChange={(e) => atualizar("fim", e.target.value)} />
        </label>
        <button type="button" onClick={() => aoAlterar({ status: "Todos", inicio: "", fim: "" })}>
          Limpar filtros
        </button>
      </div>
      {intervaloInvalido && <p className="syn-filtros-erro" role="alert">A data inicial não pode ser posterior à data final.</p>}
      <p className="syn-filtros-contagem" role="status">Exibindo <strong>{exibidos}</strong> de <strong>{total}</strong> chamados</p>
    </section>
  );
}
