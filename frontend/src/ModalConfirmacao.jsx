// Modal reutilizável para confirmação de ações importantes.

import { useEffect, useRef } from "react";
import "./ModalConfirmacao.css";

// Exibe a confirmação e trata as ações de cancelar ou prosseguir.
export default function ModalConfirmacao({ configuracao, aoFechar, aoConfirmar }) {
  const botaoPrincipal = useRef(null);

  useEffect(() => {
    if (!configuracao) return;
    const anterior = document.activeElement;
    botaoPrincipal.current?.focus();
    function aoTeclar(evento) {
      if (evento.key === "Escape") aoFechar();
    }
    document.addEventListener("keydown", aoTeclar);
    return () => {
      document.removeEventListener("keydown", aoTeclar);
      anterior?.focus?.();
    };
  }, [configuracao, aoFechar]);

  if (!configuracao) return null;
  return (
    <div className="syn-modal-fundo" onMouseDown={(evento) => {
      if (evento.target === evento.currentTarget) aoFechar();
    }}>
      <section className="syn-modal" role="dialog" aria-modal="true" aria-labelledby="syn-modal-titulo" aria-describedby="syn-modal-mensagem">
        <div className="syn-modal-cabecalho">
          <div className="syn-modal-icone" aria-hidden="true">?</div>
          <h2 id="syn-modal-titulo">{configuracao.titulo}</h2>
          <button type="button" className="syn-modal-fechar" onClick={aoFechar} aria-label="Fechar janela">×</button>
        </div>
        <p id="syn-modal-mensagem">{configuracao.mensagem}</p>
        {configuracao.detalhes?.length > 0 && (
          <div className="syn-modal-detalhes">
            {configuracao.detalhes.map(({ rotulo, valor }) => (
              <p key={rotulo}><strong>{rotulo}:</strong> {valor}</p>
            ))}
          </div>
        )}
        <div className="syn-modal-acoes">
          {!configuracao.somenteAviso && <button type="button" className="syn-modal-cancelar" onClick={aoFechar}>Cancelar</button>}
          <button ref={botaoPrincipal} type="button" className="syn-modal-confirmar" onClick={aoConfirmar}>{configuracao.textoConfirmar || "Confirmar"}</button>
        </div>
      </section>
    </div>
  );
}
