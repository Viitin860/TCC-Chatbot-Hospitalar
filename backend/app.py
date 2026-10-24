
from flask import Flask, jsonify

# Cria a aplicação Flask.
app = Flask(__name__)


# Rota inicial para verificar se a API está funcionando.
@app.route("/", methods=["GET"])
def inicio():
    return jsonify({
        "mensagem": "API do TCC - Chatbot Hospitalar funcionando!",
        "status": "online"
    })


# Inicia o servidor local de desenvolvimento.
if __name__ == "__main__":
    app.run(debug=True, port=5000)
