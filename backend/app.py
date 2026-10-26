
import os

from dotenv import load_dotenv
from flask import Flask, jsonify, request
from flask_cors import CORS
from google import genai
from google.genai import types
from database import conectar, inicializar_banco

# Carrega as variaveis do arquivo .env
load_dotenv()

app = Flask(__name__)
# Inicializa as tabelas do banco de dados
inicializar_banco()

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


@app.route("/chamados", methods=["POST"])
def criar_chamado():
    dados = request.get_json(silent=True) or {}

    setor = dados.get("setor")
    descricao = dados.get("descricao")

    if not isinstance(setor, str) or not setor.strip():
        return jsonify({
            "erro": "Informe um setor valido."
        }), 400

    if not isinstance(descricao, str) or not descricao.strip():
        return jsonify({
            "erro": "Informe uma descricao valida."
        }), 400

    setor = setor.strip()
    descricao = descricao.strip()

    if len(setor) > 100 or len(descricao) > 2000:
        return jsonify({
            "erro": "Dados excedem o limite permitido."
        }), 400

    try:
        with conectar() as conexao:
            cursor = conexao.execute(
                """
                INSERT INTO chamados (setor, descricao)
                VALUES (?, ?)
                """,
                (setor, descricao)
            )
            chamado_id = cursor.lastrowid
            conexao.commit()

        return jsonify({
            "mensagem": "Chamado registrado com sucesso!",
            "id": chamado_id,
            "status": "Aberto"
        }), 201

    except Exception:
        app.logger.exception("Erro ao registrar chamado")
        return jsonify({
            "erro": "Nao foi possivel registrar o chamado."
        }), 500


@app.route("/chamados", methods=["GET"])
def listar_chamados():
    try:
        with conectar() as conexao:
            registros = conexao.execute(
                """
                SELECT * FROM chamados
                ORDER BY id DESC
                """
            ).fetchall()

        chamados = [dict(registro) for registro in registros]

        return jsonify({
            "total": len(chamados),
            "chamados": chamados
        })

    except Exception:
        app.logger.exception("Erro ao listar chamados")
        return jsonify({
            "erro": "Nao foi possivel consultar os chamados."
        }), 500


if __name__ == "__main__":
    app.run(debug=True, port=5000)
