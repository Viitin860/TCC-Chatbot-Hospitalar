
from flask import Flask, jsonify, request
from flask_cors import CORS

app = Flask(__name__)

CORS(app, resources={
    r"/*": {"origins": "http://localhost:5173"}
})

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
            "erro": "Informe uma mensagem válida."
        }), 400

    return jsonify({
        "resposta": (
            "Recebi sua solicitação: "
            + mensagem.strip()
            + ". Em breve poderei ajudar com o suporte de TI."
        )
    })

if __name__ == "__main__":
    app.run(debug=True, port=5000)
