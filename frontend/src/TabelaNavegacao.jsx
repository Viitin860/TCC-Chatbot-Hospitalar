// Pesquisa, ordenação e paginação reutilizáveis nas tabelas do sistema.

import { useEffect, useMemo, useState } from "react";
import "./TabelaNavegacao.css";

// Padroniza texto para permitir busca sem diferenças de acentos.
function normalizar(valor) {
  return String(valor ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");
}

export function useTabelaNavegacao(registros, { pesquisar, ordenar, chaveFiltros = "" }) {
  const [busca, setBusca] = useState("");
  const [ordem, setOrdem] = useState("recentes");
  const [porPagina, setPorPagina] = useState(10);
  const [pagina, setPagina] = useState(1);

  useEffect(() => { setPagina(1); }, [chaveFiltros]);

  const encontrados = useMemo(() => {
    const termo = normalizar(busca.trim());
    return registros.filter((item) => !termo || pesquisar(item).some((valor) => normalizar(valor).includes(termo)))
      .sort((a, b) => ordenar(a, b, ordem));
  }, [registros, busca, ordem, pesquisar, ordenar]);
  const totalPaginas = Math.max(1, Math.ceil(encontrados.length / porPagina));
  const paginaAtual = Math.min(pagina, totalPaginas);
  const visiveis = encontrados.slice((paginaAtual - 1) * porPagina, paginaAtual * porPagina);
  return {
    busca, setBusca: (valor) => { setBusca(valor); setPagina(1); },
    ordem, setOrdem: (valor) => { setOrdem(valor); setPagina(1); },
    porPagina, setPorPagina: (valor) => { setPorPagina(Number(valor)); setPagina(1); },
    pagina: paginaAtual, setPagina, totalPaginas, encontrados, visiveis,
  };
}

// Renderiza os controles de pesquisa, ordenação e navegação.
export default function TabelaNavegacao({ tabela, tipo = "data", rotulo = "registros" }) {
  const { busca, setBusca, ordem, setOrdem, porPagina, setPorPagina, pagina, setPagina, totalPaginas, encontrados } = tabela;
  return (
    <div className="syn-tabela-controles">
      <div className="syn-tabela-campos">
        <label>Pesquisar
          <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder={`Pesquisar ${rotulo}...`} />
        </label>
        <label>Ordenar por
          <select value={ordem} onChange={(e) => setOrdem(e.target.value)}>
            {tipo === "nome" ? <><option value="az">Nome (A–Z)</option><option value="za">Nome (Z–A)</option><option value="recentes">Cadastro mais recente</option><option value="antigos">Cadastro mais antigo</option></> : <><option value="recentes">Mais recentes</option><option value="antigos">Mais antigos</option></>}
          </select>
        </label>
        <label>Registros por página
          <select value={porPagina} onChange={(e) => setPorPagina(e.target.value)}>
            {[10, 20, 50, 100].map((quantidade) => <option key={quantidade} value={quantidade}>{quantidade}</option>)}
          </select>
        </label>
      </div>
      <div className="syn-tabela-rodape">
        <span role="status">{encontrados.length} {rotulo} encontrado(s) · Página {pagina} de {totalPaginas}</span>
        <div className="syn-tabela-paginas">
          <button type="button" disabled={pagina <= 1} onClick={() => setPagina(1)} aria-label="Primeira página">«</button>
          <button type="button" disabled={pagina <= 1} onClick={() => setPagina(pagina - 1)}>Anterior</button>
          <span>{pagina} / {totalPaginas}</span>
          <button type="button" disabled={pagina >= totalPaginas} onClick={() => setPagina(pagina + 1)}>Próxima</button>
          <button type="button" disabled={pagina >= totalPaginas} onClick={() => setPagina(totalPaginas)} aria-label="Última página">»</button>
        </div>
      </div>
    </div>
  );
}
