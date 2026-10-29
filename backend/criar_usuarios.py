
from getpass import getpass

from werkzeug.security import generate_password_hash

from database import conectar, inicializar_banco


def cadastrar_usuario(nome, usuario, perfil):
    print(f"\nCadastro: {nome} ({usuario})")

    senha = getpass("Digite a senha: ")
    confirmacao = getpass("Confirme a senha: ")

    if senha != confirmacao:
        print("Erro: as senhas nao coincidem.")
        return

    if len(senha) < 8:
        print("Erro: a senha deve ter pelo menos 8 caracteres.")
        return

    senha_hash = generate_password_hash(senha)

    with conectar() as conexao:
        existente = conexao.execute(
            "SELECT id FROM usuarios WHERE usuario = ?",
            (usuario,)
        ).fetchone()

        if existente:
            print("Usuario ja cadastrado. Nenhuma alteracao realizada.")
            return

        conexao.execute(
            """
            INSERT INTO usuarios (
                nome, usuario, senha_hash, perfil
            )
            VALUES (?, ?, ?, ?)
            """,
            (nome, usuario, senha_hash, perfil)
        )

        conexao.commit()

    print("Usuario cadastrado com sucesso!")


if __name__ == "__main__":
    inicializar_banco()

    cadastrar_usuario(
        "Recepcao Hospitalar",
        "recepcao",
        "setor"
    )

    cadastrar_usuario(
        "Tecnico de TI",
        "tecnico",
        "tecnico"
    )

    print("\nCadastro finalizado.")
