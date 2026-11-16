import "./Relatorios.css";
import BotoesRelatorios from "./BotoesRelatorios";

export default function Relatorios() {
  return (
    <main aria-label="Relatórios" className="syn-relatorios-pagina">
      <h2 style={{ color: "#103451", marginBottom: 6 }}>Relatórios</h2>
      <p style={{ color: "#526978", margin: "0 0 20px" }}>Consulte e exporte informações dos chamados e atendimentos do Synapstria.</p>
      <BotoesRelatorios />
    </main>
  );
}
