// Conversão do identificador numérico do chamado em protocolo legível.

// Formata o ID do chamado sem alterar o identificador armazenado no banco.
// 1 -> AA0001; 9999 -> AA9999; 10000 -> AB0000.
export function formatarProtocolo(id) {
  const numero = Number(id);
  if (!Number.isSafeInteger(numero) || numero < 1) {
    throw new Error("ID de chamado inválido.");
  }

  const bloco = Math.floor(numero / 10000);
  const sufixo = String(numero % 10000).padStart(4, "0");

  if (bloco < 26 * 26) {
    const primeira = String.fromCharCode(65 + Math.floor(bloco / 26));
    const segunda = String.fromCharCode(65 + (bloco % 26));
    return `${primeira}${segunda}${sufixo}`;
  }

  // Após ZZ9999, mantém o prefixo AA e amplia a parte numérica.
  return `AA${String(numero - 26 * 26 * 10000).padStart(5, "0")}`;
}
