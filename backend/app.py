"""API Flask do Synapstria: autenticação, atendimentos com IA, chamados, usuários e relatórios."""

import os
import sqlite3
from functools import wraps

from dotenv import load_dotenv
from flask import Flask, jsonify, request, session, g
from werkzeug.security import check_password_hash, generate_password_hash
from flask_cors import CORS
from google import genai
from google.genai import types

from database import conectar, inicializar_banco
from classificador import classificar_chamado, contingencia


load_dotenv()

app = Flask(__name__)
CHAVE_SESSAO = os.getenv("FLASK_SECRET_KEY")
if not CHAVE_SESSAO or len(CHAVE_SESSAO) < 32:
    raise RuntimeError("Configure FLASK_SECRET_KEY no backend/.env (minimo 32 caracteres).")
app.config.update(
    SECRET_KEY=CHAVE_SESSAO,
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
    SESSION_COOKIE_SECURE=False,  # Somente ambiente local HTTP
    PERMANENT_SESSION_LIFETIME=__import__("datetime").timedelta(hours=8),
)
inicializar_banco()

CORS(app, resources={
    r"/*": {"origins": "http://localhost:5173", "supports_credentials": True}
})

CHAVE_API = os.getenv("GEMINI_API_KEY")

cliente = (
    genai.Client(api_key=CHAVE_API)
    if CHAVE_API else None
)

MODELO = "gemini-3.5-flash-lite"

INSTRUCOES = """
Voce e um assistente virtual de suporte de TI
para um ambiente hospitalar.

Ajude funcionarios com problemas relacionados a:
- Computadores e notebooks
- Impressoras
- Redes e internet
- Sistemas hospitalares
- Equipamentos de informatica

Regras:
1. Responda sempre em portugues do Brasil.
2. Seja educado, claro e objetivo.
3. Ofereca orientacoes tecnicas seguras de nivel N1.
4. Nunca solicite senhas ou dados de pacientes.
5. Nao invente procedimentos internos do hospital.
6. Nao forneca diagnosticos ou orientacoes medicas.
7. Se nao conseguir resolver, recomende a equipe de TI.
8. Nao recomende alterar equipamentos clinicos
   ou sistemas criticos sem autorizacao.
9. Nao afirme que um chamado foi registrado.
   O registro e realizado pelo sistema.
"""


# Valida e limita o texto recebido antes do processamento.
def texto_valido(valor, limite):
    return (
        isinstance(valor, str)
        and bool(valor.strip())
        and len(valor.strip()) <= limite
    )


# Consulta um atendimento pelo identificador informado.
def buscar_atendimento(conexao, atendimento_id):
    return conexao.execute(
        """
        SELECT *
        FROM atendimentos
        WHERE id = ?
        """,
        (atendimento_id,)
    ).fetchone()


# Restringe a consulta conforme o perfil e a autoria do atendimento.
def pode_consultar_atendimento(atendimento, usuario):
    # Colaboradores acessam exclusivamente seus registros. TI/Admin consultam o geral.
    return (usuario["perfil"] in ("ti", "administrador")
            or atendimento["usuario_id"] == usuario["id"])


# Autenticacao e autorizacao: validar o perfil no banco em cada requisicao.
PERFIS = ("colaborador", "ti", "administrador")


@app.before_request
# Verifica a origem de requisições que alteram dados.
def validar_origem():
    # Evita requisicoes de escrita de outras origens no navegador.
    # Requisicoes sem Origin (como testes locais via PowerShell) sao aceitas.
    if request.method in ("POST", "PUT", "PATCH", "DELETE"):
        origem = request.headers.get("Origin")
        if origem and origem not in (
            "http://localhost:5173", "http://localhost:5000",
            "http://127.0.0.1:5000"
        ):
            return jsonify({"erro": "Origem nao permitida."}), 403


# Recupera a conta autenticada e seu perfil atualizado.
def usuario_atual():
    if hasattr(g, "usuario_carregado"):
        return g.usuario_carregado
    g.usuario_carregado = None
    usuario_id = session.get("usuario_id")
    if type(usuario_id) is not int:
        return None
    with conectar() as conexao:
        registro = conexao.execute(
            "SELECT id, nome, email, perfil, ativo FROM usuarios WHERE id = ? AND excluido_em IS NULL AND excluido_em IS NULL",
            (usuario_id,)
        ).fetchone()
    if registro is None or registro["ativo"] != 1 or registro["perfil"] not in PERFIS:
        session.clear()
        return None
    g.usuario_carregado = dict(registro)
    return g.usuario_carregado


# Protege rotas para os perfis de acesso autorizados.
def exigir_perfis(*perfis):
    def decorador(funcao):
        @wraps(funcao)
        def protegida(*args, **kwargs):
            usuario = usuario_atual()
            if usuario is None:
                return jsonify({"erro": "Autenticacao necessaria."}), 401
            if usuario["perfil"] not in perfis:
                return jsonify({"erro": "Acesso nao autorizado para este perfil."}), 403
            return funcao(*args, **kwargs)
        return protegida
    return decorador


@app.route("/sessao", methods=["GET"])
# Informa ao frontend se existe uma sessão válida.
def consultar_sessao():
    usuario = usuario_atual()
    if usuario is None:
        return jsonify({"autenticado": False}), 401
    return jsonify({"autenticado": True, "usuario": usuario})


@app.route("/logout", methods=["POST"])
# Encerra a sessão autenticada.
def logout():
    session.clear()
    return jsonify({"mensagem": "Sessao encerrada."})


@app.route("/", methods=["GET"])
# Disponibiliza a resposta básica de funcionamento da API.
def inicio():
    return jsonify({
        "mensagem": "API do TCC - Chatbot Hospitalar funcionando!",
        "status": "online"
    })


@app.route("/atendimentos", methods=["POST"])
@exigir_perfis("colaborador", "ti", "administrador")
# Registra uma nova sessão de atendimento com o assistente.
def iniciar_atendimento():
    dados = request.get_json(silent=True) or {}

    setor = dados.get("setor")
    descricao = dados.get("descricao")

    if not texto_valido(setor, 100):
        return jsonify({
            "erro": "Informe um setor valido."
        }), 400

    if not texto_valido(descricao, 2000):
        return jsonify({
            "erro": "Informe uma descricao valida."
        }), 400

    # A triagem de prioridade acontece somente quando se solicita um chamado.
    classificacao = contingencia(descricao)

    try:
        with conectar() as conexao:
            cursor = conexao.execute(
                """
                INSERT INTO atendimentos (
                    setor, descricao, categoria, usuario_id
                )
                VALUES (?, ?, ?, ?)
                """,
                (
                    setor.strip(),
                    descricao.strip(),
                    classificacao["categoria"],
                    usuario_atual()["id"]
                )
            )

            atendimento_id = cursor.lastrowid
            conexao.commit()

        return jsonify({
            "mensagem": "Atendimento iniciado.",
            "atendimento_id": atendimento_id,
            "resultado": "Em atendimento"
        }), 201

    except Exception:
        app.logger.exception("Erro ao iniciar atendimento")
        return jsonify({
            "erro": "Nao foi possivel iniciar o atendimento."
        }), 500


@app.route("/chat", methods=["POST"])
@exigir_perfis("colaborador", "ti", "administrador")
# Processa mensagens, consulta o Gemini e registra o histórico do atendimento.
def chat():
    dados = request.get_json(silent=True) or {}

    mensagem = dados.get("mensagem")
    atendimento_id = dados.get("atendimento_id")

    if not texto_valido(mensagem, 2000):
        return jsonify({
            "erro": "Informe uma mensagem valida de ate 2000 caracteres."
        }), 400

    if atendimento_id is not None:
        if type(atendimento_id) is not int or atendimento_id <= 0:
            return jsonify({
                "erro": "Identificador de atendimento invalido."
            }), 400

        with conectar() as conexao:
            atendimento = buscar_atendimento(
                conexao, atendimento_id
            )

            if atendimento is None:
                return jsonify({
                    "erro": "Atendimento nao encontrado."
                }), 404

            if not pode_consultar_atendimento(atendimento, usuario_atual()):
                return jsonify({"erro": "Atendimento nao encontrado."}), 404

            if atendimento["resultado"] != "Em atendimento":
                return jsonify({
                    "erro": "Este atendimento ja foi finalizado."
                }), 409

    if cliente is None:
        return jsonify({
            "erro": "Chave Gemini nao configurada."
        }), 503

    try:
        # Recupera o historico deste atendimento
        historico = []

        if atendimento_id is not None:
            with conectar() as conexao:
                registros = conexao.execute(
                    """
                    SELECT autor, mensagem
                    FROM interacoes
                    WHERE atendimento_id = ?
                    ORDER BY id
                    """,
                    (atendimento_id,)
                ).fetchall()

            for registro in registros:
                papel = (
                    "user"
                    if registro["autor"] == "usuario"
                    else "model"
                )

                historico.append(
                    types.Content(
                        role=papel,
                        parts=[
                            types.Part.from_text(
                                text=registro["mensagem"]
                            )
                        ]
                    )
                )

        historico.append(
            types.Content(
                role="user",
                parts=[
                    types.Part.from_text(
                        text=mensagem.strip()
                    )
                ]
            )
        )

        resposta = cliente.models.generate_content(
            model=MODELO,
            contents=historico,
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

        # Salva as mensagens somente apos resposta valida
        if atendimento_id is not None:
            with conectar() as conexao:
                # Impede gravacao se o atendimento foi finalizado
                # enquanto a IA processava a resposta
                atendimento = buscar_atendimento(
                    conexao, atendimento_id
                )

                if atendimento is None or not pode_consultar_atendimento(atendimento, usuario_atual()):
                    return jsonify({"erro": "Atendimento nao encontrado."}), 404

                if atendimento["resultado"] != "Em atendimento":
                    return jsonify({
                        "erro": "Atendimento ja finalizado."
                    }), 409

                conexao.executemany(
                    """
                    INSERT INTO interacoes (
                        atendimento_id, autor, mensagem
                    )
                    VALUES (?, ?, ?)
                    """,
                    [
                        (
                            atendimento_id,
                            "usuario",
                            mensagem.strip()
                        ),
                        (
                            atendimento_id,
                            "bot",
                            texto
                        )
                    ]
                )

                conexao.commit()

        return jsonify({
            "resposta": texto,
            "origem": "gemini",
            "atendimento_id": atendimento_id
        })

    except Exception:
        app.logger.exception("Erro ao processar chat")
        return jsonify({
            "erro": "Falha ao consultar o Gemini."
        }), 502


# Solicita a classificação da descrição antes de abrir o chamado.
def triagem_para_chamado(descricao):
    return classificar_chamado(descricao, cliente=cliente, modelo=MODELO)


@app.route(
    "/atendimentos/<int:atendimento_id>/finalizar",
    methods=["POST"]
)
@exigir_perfis("colaborador", "ti", "administrador")
# Registra o desfecho do atendimento e trata o encaminhamento.
def finalizar_atendimento(atendimento_id):
    dados = request.get_json(silent=True) or {}
    resultado = dados.get("resultado")

    resultados_permitidos = [
        "Resolvido pela IA",
        "Encaminhado para TI"
    ]

    if resultado not in resultados_permitidos:
        return jsonify({
            "erro": "Resultado invalido."
        }), 400

    classificacao = None
    if resultado == "Encaminhado para TI":
        with conectar() as conexao:
            atendimento_previo = buscar_atendimento(conexao, atendimento_id)
        if atendimento_previo is None:
            return jsonify({"erro": "Atendimento nao encontrado."}), 404
        if not pode_consultar_atendimento(atendimento_previo, usuario_atual()):
            return jsonify({"erro": "Atendimento nao encontrado."}), 404
        if atendimento_previo["resultado"] != "Em atendimento":
            return jsonify({"erro": "Atendimento ja finalizado."}), 409
        classificacao = triagem_para_chamado(atendimento_previo["descricao"])
        if not classificacao["pertence_ti"]:
            return jsonify({"erro": "Solicitação fora do escopo da TI. " + classificacao["justificativa"],
                            "fora_escopo": True}), 422

    try:
        with conectar() as conexao:
            # Reserva a escrita antes de verificar o estado
            conexao.execute("BEGIN IMMEDIATE")

            atendimento = buscar_atendimento(
                conexao, atendimento_id
            )

            if atendimento is None:
                return jsonify({
                    "erro": "Atendimento nao encontrado."
                }), 404

            if not pode_consultar_atendimento(atendimento, usuario_atual()):
                return jsonify({"erro": "Atendimento nao encontrado."}), 404

            if atendimento["resultado"] != "Em atendimento":
                return jsonify({
                    "erro": "Atendimento ja finalizado."
                }), 409

            chamado_id = None

            if resultado == "Encaminhado para TI":
                cursor = conexao.execute(
                    """
                    INSERT INTO chamados (
                        setor,
                        descricao,
                        categoria,
                        prioridade,
                        nivel,
                        status,
                        origem,
                        justificativa_prioridade,
                        origem_classificacao,
                        usuario_id
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        atendimento["setor"],
                        atendimento["descricao"],
                        classificacao["categoria"],
                        classificacao["prioridade"],
                        "",  # Campo legado preservado, sem N1/N2 para novos chamados
                        "Aberto",
                        "Chatbot",
                        classificacao["justificativa"],
                        classificacao["origem_classificacao"],
                        atendimento["usuario_id"]
                    )
                )

                chamado_id = cursor.lastrowid

            conexao.execute(
                """
                UPDATE atendimentos
                SET resultado = ?,
                    chamado_id = ?,
                    finalizado_em = datetime('now', 'localtime')
                WHERE id = ?
                """,
                (
                    resultado,
                    chamado_id,
                    atendimento_id
                )
            )

            conexao.commit()

        return jsonify({
            "mensagem": "Atendimento finalizado com sucesso.",
            "atendimento_id": atendimento_id,
            "protocolo": f"IA{atendimento_id:04d}" if resultado == "Resolvido pela IA" else None,
            "resultado": resultado,
            "chamado_id": chamado_id,
            "prioridade": classificacao["prioridade"] if classificacao else None,
            "justificativa_prioridade": classificacao["justificativa"] if classificacao else None
        })

    except sqlite3.Error:
        app.logger.exception("Erro ao finalizar atendimento")
        return jsonify({
            "erro": "Nao foi possivel finalizar o atendimento."
        }), 500


@app.route("/historico-atendimentos", methods=["GET"])
@exigir_perfis("ti", "administrador")
# Lista os atendimentos autorizados para o painel de histórico.
def historico_atendimentos():
    try:
        with conectar() as conexao:
            registros = conexao.execute("""
                SELECT a.id, a.setor, a.descricao, a.categoria,
                       a.resultado, a.chamado_id, a.criado_em, a.finalizado_em,
                       u.nome AS colaborador
                FROM atendimentos a
                LEFT JOIN usuarios u ON u.id = a.usuario_id
                WHERE a.resultado IN ('Resolvido pela IA', 'Encaminhado para TI')
                ORDER BY a.id DESC
            """).fetchall()
        return jsonify({"atendimentos": [dict(r) for r in registros]})
    except sqlite3.Error:
        app.logger.exception("Erro ao consultar historico de atendimentos")
        return jsonify({"erro": "Nao foi possivel consultar o historico."}), 500


@app.route("/atendimentos/<int:atendimento_id>", methods=["GET"])
@exigir_perfis("colaborador", "ti", "administrador")
# Retorna os detalhes de um atendimento específico.
def consultar_atendimento(atendimento_id):
    with conectar() as conexao:
        atendimento = buscar_atendimento(
            conexao, atendimento_id
        )

        if atendimento is None:
            return jsonify({
                "erro": "Atendimento nao encontrado."
            }), 404

        if not pode_consultar_atendimento(atendimento, usuario_atual()):
            return jsonify({"erro": "Atendimento nao encontrado."}), 404

        interacoes = conexao.execute(
            """
            SELECT id, autor, mensagem, criado_em
            FROM interacoes
            WHERE atendimento_id = ?
            ORDER BY id
            """,
            (atendimento_id,)
        ).fetchall()

    return jsonify({
        "atendimento": dict(atendimento),
        "interacoes": [
            dict(interacao)
            for interacao in interacoes
        ]
    })


@app.route("/chamados", methods=["POST"])
@exigir_perfis("colaborador", "ti", "administrador")
# Valida a solicitação e registra o chamado no banco de dados.
def criar_chamado():
    dados = request.get_json(silent=True) or {}

    setor = dados.get("setor")
    descricao = dados.get("descricao")

    if not texto_valido(setor, 100):
        return jsonify({
            "erro": "Informe um setor valido."
        }), 400

    if not texto_valido(descricao, 2000):
        return jsonify({
            "erro": "Informe uma descricao valida."
        }), 400

    classificacao = triagem_para_chamado(descricao.strip())
    if not classificacao["pertence_ti"]:
        return jsonify({"erro": "Solicitação fora do escopo da TI. " + classificacao["justificativa"],
                        "fora_escopo": True}), 422

    try:
        with conectar() as conexao:
            cursor = conexao.execute(
                """
                INSERT INTO chamados (
                    setor,
                    descricao,
                    categoria,
                    prioridade,
                    nivel,
                    justificativa_prioridade,
                    origem_classificacao,
                    usuario_id
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    setor.strip(),
                    descricao.strip(),
                    classificacao["categoria"],
                    classificacao["prioridade"],
                    "",
                    classificacao["justificativa"],
                    classificacao["origem_classificacao"],
                    usuario_atual()["id"]
                )
            )

            chamado_id = cursor.lastrowid
            conexao.commit()

        return jsonify({
            "mensagem": "Chamado registrado com sucesso!",
            "id": chamado_id,
            "prioridade": classificacao["prioridade"],
            "justificativa_prioridade": classificacao["justificativa"],
            "status": "Aberto"
        }), 201

    except Exception:
        app.logger.exception("Erro ao registrar chamado")
        return jsonify({
            "erro": "Nao foi possivel registrar o chamado."
        }), 500


@app.route("/meus-chamados", methods=["GET"])
@exigir_perfis("colaborador", "ti", "administrador")
# Consulta apenas os chamados associados ao usuário da sessão.
def listar_meus_chamados():
    # O filtro usa exclusivamente a identidade da sessao, nunca um ID enviado pelo cliente.
    usuario = usuario_atual()
    try:
        with conectar() as conexao:
            registros = conexao.execute(
                """
                SELECT id, setor, descricao, status, observacoes, criado_em, atualizado_em
                FROM chamados
                WHERE usuario_id = ?
                ORDER BY id DESC
                """,
                (usuario["id"],)
            ).fetchall()
        return jsonify({"total": len(registros),
                        "chamados": [dict(registro) for registro in registros]})
    except sqlite3.Error:
        app.logger.exception("Erro ao consultar chamados do colaborador")
        return jsonify({"erro": "Nao foi possivel consultar seus chamados."}), 500


@app.route("/chamados", methods=["GET"])
@exigir_perfis("ti", "administrador")
# Lista chamados para os perfis autorizados.
def listar_chamados():
    try:
        with conectar() as conexao:
            registros = conexao.execute(
                """
                SELECT chamados.*, usuarios.nome AS colaborador
                FROM chamados
                LEFT JOIN usuarios ON usuarios.id = chamados.usuario_id
                ORDER BY chamados.id DESC
                """
            ).fetchall()

        return jsonify({
            "total": len(registros),
            "chamados": [
                dict(registro)
                for registro in registros
            ]
        })

    except Exception:
        app.logger.exception("Erro ao listar chamados")
        return jsonify({
            "erro": "Nao foi possivel consultar os chamados."
        }), 500

@app.route("/chamados/<int:chamado_id>", methods=["PATCH"])
@exigir_perfis("ti", "administrador")
# Atualiza as informações de atendimento de um chamado.
def atualizar_chamado(chamado_id):
    dados = request.get_json(silent=True)

    if not isinstance(dados, dict):
        return jsonify({
            "erro": "Envie um JSON valido."
        }), 400

    status = dados.get("status")
    observacoes = dados.get("observacoes")

    status_permitidos = [
        "Aberto",
        "Em andamento",
        "Resolvido"
    ]

    if status not in status_permitidos:
        return jsonify({
            "erro": "Status invalido."
        }), 400

    if not isinstance(observacoes, str):
        return jsonify({
            "erro": "Informe as observacoes como texto."
        }), 400

    if len(observacoes.strip()) > 2000:
        return jsonify({
            "erro": "As observacoes devem ter ate 2000 caracteres."
        }), 400

    try:
        with conectar() as conexao:
            cursor = conexao.execute(
                """
                UPDATE chamados
                SET status = ?,
                    observacoes = ?,
                    atualizado_em = datetime('now', 'localtime')
                WHERE id = ?
                """,
                (
                    status,
                    observacoes.strip(),
                    chamado_id
                )
            )

            if cursor.rowcount == 0:
                return jsonify({
                    "erro": "Chamado nao encontrado."
                }), 404

            chamado = conexao.execute(
                """
                SELECT chamados.*, usuarios.nome AS colaborador
                FROM chamados
                LEFT JOIN usuarios ON usuarios.id = chamados.usuario_id
                WHERE chamados.id = ?
                """,
                (chamado_id,)
            ).fetchone()

            conexao.commit()

        return jsonify({
            "mensagem": "Chamado atualizado com sucesso!",
            "chamado": dict(chamado)
        })

    except sqlite3.Error:
        app.logger.exception("Erro ao atualizar chamado")

        return jsonify({
            "erro": "Nao foi possivel atualizar o chamado."
        }), 500

@app.route("/login", methods=["POST"])
# Autentica o usuário e cria sua sessão.
def login():
    dados = request.get_json(silent=True)

    if not isinstance(dados, dict):
        return jsonify({
            "erro": "Envie um JSON valido."
        }), 400

    email = dados.get("email")
    senha = dados.get("senha")

    if (
        not isinstance(email, str)
        or not isinstance(senha, str)
        or not email.strip()
        or not senha
    ):
        return jsonify({
            "erro": "Informe email e senha."
        }), 400

    email = email.strip().lower()

    if len(email) > 254 or len(senha) > 1024:
        return jsonify({
            "erro": "Credenciais invalidas."
        }), 400

    try:
        with conectar() as conexao:
            registro = conexao.execute(
                """
                SELECT id, nome, email, senha_hash, perfil, ativo
                FROM usuarios
                WHERE email = ? AND excluido_em IS NULL
                """,
                (email,)
            ).fetchone()

        if (
            registro is None
            or registro["ativo"] != 1
            or not check_password_hash(
                registro["senha_hash"], senha
            )
        ):
            return jsonify({
                "erro": "Email ou senha incorretos."
            }), 401

        session.clear()
        session.permanent = True
        session["usuario_id"] = registro["id"]

        return jsonify({
            "mensagem": "Login realizado com sucesso.",
            "usuario": {
                "id": registro["id"],
                "nome": registro["nome"],
                "email": registro["email"],
                "perfil": registro["perfil"]
            }
        }), 200

    except Exception:
        app.logger.exception("Erro ao validar login")

        return jsonify({
            "erro": "Nao foi possivel realizar o login."
        }), 500



# Gerenciamento de usuarios: acesso exclusivo do administrador.
@app.route("/usuarios", methods=["GET"])
@exigir_perfis("administrador")
# Lista contas para a administração do sistema.
def listar_usuarios():
    try:
        with conectar() as conexao:
            registros = conexao.execute(
                """
                SELECT id, nome, email, perfil, ativo, criado_em
                FROM usuarios
                WHERE excluido_em IS NULL
                ORDER BY id
                """
            ).fetchall()
        return jsonify({
            "total": len(registros),
            "usuarios": [dict(registro) for registro in registros]
        })
    except sqlite3.Error:
        app.logger.exception("Erro ao listar usuarios")
        return jsonify({"erro": "Nao foi possivel listar usuarios."}), 500


@app.route("/usuarios", methods=["POST"])
@exigir_perfis("administrador")
# Valida e cria uma nova conta de usuário.
def cadastrar_usuario():
    dados = request.get_json(silent=True)
    if not isinstance(dados, dict):
        return jsonify({"erro": "Envie um JSON valido."}), 400

    nome = dados.get("nome")
    email = dados.get("email")
    senha = dados.get("senha")
    perfil = dados.get("perfil")

    if not texto_valido(nome, 100):
        return jsonify({"erro": "Informe um nome valido (ate 100 caracteres)."}), 400
    if not texto_valido(email, 254) or "@" not in email.strip():
        return jsonify({"erro": "Informe um email valido."}), 400
    if not isinstance(senha, str) or not 8 <= len(senha) <= 1024:
        return jsonify({"erro": "A senha deve ter entre 8 e 1024 caracteres."}), 400
    if perfil not in PERFIS:
        return jsonify({"erro": "Perfil invalido."}), 400

    email = email.strip().lower()
    nome = nome.strip()
    try:
        with conectar() as conexao:
            cursor = conexao.execute(
                """
                INSERT INTO usuarios (nome, email, senha_hash, perfil, ativo)
                VALUES (?, ?, ?, ?, 1)
                """,
                (nome, email, generate_password_hash(senha), perfil)
            )
            usuario_id = cursor.lastrowid
            conexao.commit()
        return jsonify({
            "mensagem": "Usuario cadastrado com sucesso.",
            "usuario": {
                "id": usuario_id, "nome": nome, "email": email,
                "perfil": perfil, "ativo": 1
            }
        }), 201
    except sqlite3.IntegrityError:
        return jsonify({"erro": "Este email ja esta cadastrado."}), 409
    except sqlite3.Error:
        app.logger.exception("Erro ao cadastrar usuario")
        return jsonify({"erro": "Nao foi possivel cadastrar o usuario."}), 500


@app.route("/usuarios/<int:usuario_id>", methods=["PATCH"])
@exigir_perfis("administrador")
# Altera dados de uma conta e protege o último administrador ativo.
def atualizar_usuario(usuario_id):
    dados = request.get_json(silent=True)
    if not isinstance(dados, dict):
        return jsonify({"erro": "Envie um JSON valido."}), 400
    if not dados or any(chave not in ("perfil", "ativo", "nome", "email", "senha") for chave in dados):
        return jsonify({"erro": "Informe perfil e/ou ativo."}), 400
    if "perfil" in dados and dados["perfil"] not in PERFIS:
        return jsonify({"erro": "Perfil invalido."}), 400
    if "ativo" in dados and type(dados["ativo"]) is not bool:
        return jsonify({"erro": "Ativo deve ser true ou false."}), 400

    if "nome" in dados and not texto_valido(dados["nome"], 100):
        return jsonify({"erro": "Informe um nome valido (ate 100 caracteres)."}), 400
    if "email" in dados and (not texto_valido(dados["email"], 254) or "@" not in dados["email"].strip()):
        return jsonify({"erro": "Informe um email valido."}), 400
    if "senha" in dados and (not isinstance(dados["senha"], str) or not 8 <= len(dados["senha"]) <= 1024):
        return jsonify({"erro": "A nova senha deve ter entre 8 e 1024 caracteres."}), 400

    try:
        with conectar() as conexao:
            # Bloqueio de escrita evita que duas alteracoes removam
            # simultaneamente os ultimos administradores ativos.
            conexao.execute("BEGIN IMMEDIATE")
            atual = conexao.execute(
                "SELECT id, nome, email, perfil, ativo FROM usuarios WHERE id = ? AND excluido_em IS NULL AND excluido_em IS NULL",
                (usuario_id,)
            ).fetchone()
            if atual is None:
                return jsonify({"erro": "Usuario nao encontrado."}), 404

            novo_perfil = dados.get("perfil", atual["perfil"])
            novo_ativo = int(dados["ativo"]) if "ativo" in dados else atual["ativo"]

            if (atual["perfil"] == "administrador" and atual["ativo"] == 1
                    and (novo_perfil != "administrador" or novo_ativo != 1)):
                quantidade = conexao.execute(
                    "SELECT COUNT(*) FROM usuarios WHERE perfil = 'administrador' AND ativo = 1 AND excluido_em IS NULL"
                ).fetchone()[0]
                if quantidade <= 1:
                    return jsonify({
                        "erro": "Nao e permitido remover o ultimo administrador ativo."
                    }), 409

            novo_nome = dados.get("nome", atual["nome"]).strip()
            novo_email = dados.get("email", atual["email"]).strip().lower()
            if "senha" in dados:
                conexao.execute(
                    "UPDATE usuarios SET nome = ?, email = ?, perfil = ?, ativo = ?, senha_hash = ? WHERE id = ?",
                    (novo_nome, novo_email, novo_perfil, novo_ativo,
                     generate_password_hash(dados["senha"]), usuario_id)
                )
            else:
                conexao.execute(
                    "UPDATE usuarios SET nome = ?, email = ?, perfil = ?, ativo = ? WHERE id = ?",
                    (novo_nome, novo_email, novo_perfil, novo_ativo, usuario_id)
                )
            atualizado = conexao.execute(
                """
                SELECT id, nome, email, perfil, ativo, criado_em
                FROM usuarios WHERE id = ?
                """,
                (usuario_id,)
            ).fetchone()
            conexao.commit()

        return jsonify({
            "mensagem": "Usuario atualizado com sucesso.",
            "usuario": dict(atualizado)
        })
    except sqlite3.IntegrityError:
        return jsonify({"erro": "Este email ja esta cadastrado."}), 409
    except sqlite3.Error:
        app.logger.exception("Erro ao atualizar usuario")
        return jsonify({"erro": "Nao foi possivel atualizar o usuario."}), 500





@app.route("/usuarios/<int:usuario_id>", methods=["DELETE"])
@exigir_perfis("administrador")
# Exclui logicamente a conta, preservando o histórico vinculado.
def excluir_usuario(usuario_id):
    # Exclusao logica: mantem id, nome e autoria de chamados/atendimentos.
    # Substitui email por identificador reservado para liberar o endereco original
    # sem reconstruir a restricao UNIQUE existente no SQLite.
    if usuario_atual()["id"] == usuario_id:
        return jsonify({"erro": "Nao e permitido excluir sua propria conta."}), 409
    try:
        with conectar() as conexao:
            conexao.execute("BEGIN IMMEDIATE")
            registro = conexao.execute(
                "SELECT id, email, perfil, ativo FROM usuarios WHERE id = ? AND excluido_em IS NULL",
                (usuario_id,)
            ).fetchone()
            if registro is None:
                return jsonify({"erro": "Usuario nao encontrado ou ja excluido."}), 404
            if registro["perfil"] == "administrador" and registro["ativo"] == 1:
                restantes = conexao.execute(
                    "SELECT COUNT(*) FROM usuarios WHERE perfil = 'administrador' AND ativo = 1 AND excluido_em IS NULL"
                ).fetchone()[0]
                if restantes <= 1:
                    return jsonify({"erro": "Nao e permitido excluir o ultimo administrador ativo."}), 409
            # Domínio reservado: nunca corresponde a um e-mail válido de login.
            email_reservado = f"excluido-{usuario_id}@usuarios.invalid"
            conexao.execute("""
                UPDATE usuarios SET ativo = 0, excluido_em = datetime('now', 'localtime'),
                    email_original = email, email = ?, senha_hash = ?
                WHERE id = ? AND excluido_em IS NULL
            """, (email_reservado, generate_password_hash(__import__('secrets').token_urlsafe(48)), usuario_id))
            conexao.commit()
        return jsonify({"mensagem": "Usuario excluido logicamente. Historico preservado."})
    except sqlite3.Error:
        app.logger.exception("Erro ao excluir usuario")
        return jsonify({"erro": "Nao foi possivel excluir o usuario."}), 500


# Relatórios PDF: acesso restrito aos perfis TI e administrador.
@app.route("/relatorios/<tipo>", methods=["GET"])
@exigir_perfis("ti", "administrador")
# Consulta dados e disponibiliza o relatório PDF solicitado.
def baixar_relatorio(tipo):
    if tipo not in ("chamados", "ia", "geral"):
        return jsonify({"erro": "Tipo de relatorio invalido."}), 404
    # Datas opcionais: sem datas, todo o historico; uma data, limite aberto.
    from datetime import date
    inicio = request.args.get("inicio", "").strip()
    fim = request.args.get("fim", "").strip()
    try:
        for valor in (inicio, fim):
            if valor and (len(valor) != 10 or date.fromisoformat(valor).isoformat() != valor):
                raise ValueError("Data invalida")
        if inicio and fim and inicio > fim:
            raise ValueError("Periodo invertido")
    except ValueError:
        return jsonify({"erro": "Informe datas validas; a data inicial nao pode ser posterior a final."}), 400
    try:
        from relatorios_pdf import gerar_relatorio
        # Consultas parametrizadas, com limites inclusivos.
        filtros_chamados = []
        filtros_atendimentos = ["a.resultado IN ('Resolvido pela IA', 'Encaminhado para TI')"]
        parametros = []
        if inicio:
            filtros_chamados.append("substr(c.criado_em, 1, 10) >= ?")
            filtros_atendimentos.append("substr(a.finalizado_em, 1, 10) >= ?")
        if fim:
            filtros_chamados.append("substr(c.criado_em, 1, 10) <= ?")
            filtros_atendimentos.append("substr(a.finalizado_em, 1, 10) <= ?")
        parametros = tuple(v for v in (inicio, fim) if v)
        where_chamados = "WHERE " + " AND ".join(filtros_chamados) if filtros_chamados else ""
        where_atendimentos = "WHERE " + " AND ".join(filtros_atendimentos)
        with conectar() as conexao:
            chamados = [dict(row) for row in conexao.execute(f"""
                SELECT c.*, u.nome AS colaborador
                FROM chamados c LEFT JOIN usuarios u ON u.id = c.usuario_id
                {where_chamados} ORDER BY c.id DESC
            """, parametros).fetchall()]
            atendimentos = [dict(row) for row in conexao.execute(f"""
                SELECT a.*, u.nome AS colaborador
                FROM atendimentos a LEFT JOIN usuarios u ON u.id = a.usuario_id
                {where_atendimentos} ORDER BY a.id DESC
            """, parametros).fetchall()]
        arquivo = gerar_relatorio(tipo, chamados, atendimentos, inicio, fim)
        from flask import send_file
        return send_file(arquivo, mimetype="application/pdf", as_attachment=True,
                         download_name=f"synapstria_relatorio_{tipo}_{inicio or 'inicio'}_{fim or 'fim'}.pdf")
    except Exception:
        app.logger.exception("Erro ao gerar relatorio PDF")
        return jsonify({"erro": "Nao foi possivel gerar o relatorio PDF."}), 500


if __name__ == "__main__":
    app.run(debug=True, port=5000)
