
import os

from dotenv import load_dotenv
from flask import Flask, jsonify, request
from flask_cors import CORS
from google import genai
from google.genai import types

# Carrega as variaveis do arquivo .env
load_dotenv()

app = Flask(__name__)

# Permite a comunicacao com o React
CORS(app, resources={
    r"/*": {"origins": "http://localhost:5173"}
})

# Configuracao do Gemini
CHAVE_API = os.getenv("GEMINI_API_KEY")

cliente = (
    genai.Client(api_key=CHAVE_API)
    if CHAVE_API else None
)

# Modelo inicial de teste
MODELO = "gemini-3.5-flash-lite"

INSTRUCOES = """
Voce e um assistente virtual de suporte de TI
para um ambiente hospitalar.

Sua funcao e auxiliar funcionarios com problemas
tecnicos relacionados a:
- Computadores e notebooks
- Impressoras
- Redes e conexao com a internet
- Sistemas hospitalares
- Equipamentos de informatica
- Abertura e encaminhamento de chamados

Regras:
1. Responda sempre em portugues do Brasil.
2. Seja educado, claro e objetivo.
3. Ofereca orientacoes tecnicas seguras.
4. Nunca solicite senhas ou dados de pacientes.
5. Nao invente procedimentos internos do hospital.
6. Nao forneca diagnosticos ou orientacoes medicas.
7. Se nao conseguir resolver, recomende
   encaminhamento para a equipe de TI.
8. Nao recomende alterar equipamentos clinicos
   ou sistemas criticos sem autorizacao.
"""

@app.route("/", methods=["GET"])
def inicio():
    return jsonify({
        "mensagem": "API do TCC - Chatbot Hospitalar funcionando!",
        "status": "online"
    })


@app.route("/chat", methods=["POST"])
def chat():
    dados = request.get_json(silent=True) or {}
    mensagem = dados.get("mensagem")

    if not isinstance(mensagem, str) or not mensagem.strip():
        return jsonify({
            "erro": "Informe uma mensagem valida."
        }), 400

    if len(mensagem) > 2000:
        return jsonify({
            "erro": "Mensagem muito longa."
        }), 400

    if cliente is None:
        return jsonify({
            "erro": "Chave Gemini nao configurada."
        }), 503

    try:
        resposta = cliente.models.generate_content(
            model=MODELO,
            contents=mensagem.strip(),
            config=types.GenerateContentConfig(
                system_instruction=INSTRUCOES,
                temperature=0.3,
                max_output_tokens=500
            )
        )

        texto = resposta.text

        if not texto:
            return jsonify({
                "erro": "A IA nao retornou uma resposta."
            }), 502

        return jsonify({
            "resposta": texto,
            "origem": "gemini"
        })

    except Exception as erro:
        # Registra o erro apenas no terminal local
        app.logger.error(
            "Erro na API Gemini: %s",
            type(erro).__name__
        )

        return jsonify({
            "erro": "Falha ao consultar o Gemini. "
                    "Verifique o terminal do Flask."
        }), 502


if __name__ == "__main__":
    app.run(debug=True, port=5000)
