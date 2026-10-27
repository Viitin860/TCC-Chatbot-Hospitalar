import unicodedata


def normalizar(texto):
    texto = (texto or "").lower()

    return "".join(
        caractere
        for caractere in unicodedata.normalize("NFD", texto)
        if unicodedata.category(caractere) != "Mn"
    )


def classificar_chamado(descricao):
    texto = normalizar(descricao)

    regras = [
        {
            "palavras": [
                "sistema hospitalar",
                "prontuario",
                "sistema fora do ar",
                "sistema indisponivel"
            ],
            "categoria": "Sistemas",
            "prioridade": "Crítica",
            "nivel": "N2"
        },
        {
            "palavras": [
                "wi-fi",
                "wifi",
                "internet",
                "rede",
                "roteador",
                "conexao"
            ],
            "categoria": "Redes",
            "prioridade": "Alta",
            "nivel": "N2"
        },
        {
            "palavras": [
                "impressora",
                "impressao",
                "imprimir",
                "scanner"
            ],
            "categoria": "Impressoras",
            "prioridade": "Normal",
            "nivel": "N1"
        },
        {
            "palavras": [
                "computador",
                "notebook",
                "monitor",
                "teclado",
                "mouse",
                "hardware"
            ],
            "categoria": "Hardware",
            "prioridade": "Normal",
            "nivel": "N1"
        }
    ]

    for regra in regras:
        if any(
            palavra in texto
            for palavra in regra["palavras"]
        ):
            return {
                "categoria": regra["categoria"],
                "prioridade": regra["prioridade"],
                "nivel": regra["nivel"]
            }

    return {
        "categoria": "Outros",
        "prioridade": "Normal",
        "nivel": "N1"
    }