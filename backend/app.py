
from flask import Flask, jsonify
from flask_cors import CORS

app = Flask(__name__)

# Permite requisicoes do frontend React local
CORS(app, resources={
    r"/*": {"origins": "http://localhost:5173"}
})

@app.route("/", methods=["GET"])
def inicio():
    return jsonify({
        "mensagem": "API do TCC - Chatbot Hospitalar funcionando!",
        "status": "online"
    })

if __name__ == "__main__":
    app.run(debug=True, port=5000)
