"""Utilitário de linha de comando para cadastrar usuários com senha protegida por hash."""

import sqlite3
from getpass import getpass

from werkzeug.security import generate_password_hash

from database import conectar, inicializar_banco


PERFIS_PERMITIDOS = ("colaborador", "ti", "administrador")


# Solicita os dados, valida o perfil e grava a senha como hash.
def cadastrar_usuario():
    print("\n=== Synapstria - Cadastro de usuario ===")

    nome = input("Nome completo: ").strip()
    email = input("E-mail: ").strip().lower()
    perfil = input("Perfil (colaborador/ti/administrador): ").strip().lower()

    if not nome or len(nome) > 150:
        print("Erro: informe um nome de ate 150 caracteres.")
        return

    if (
        not email
        or len(email) > 254
        or email.count("@") != 1
        or not all(email.split("@"))
        or any(caractere.isspace() for caractere in email)
    ):
        print("Erro: informe um e-mail valido.")
        return

    if perfil not in PERFIS_PERMITIDOS:
        print("Erro: perfil invalido.")
        return

    with conectar() as conexao:
        existente = conexao.execute(
            "SELECT id FROM usuarios WHERE email = ?",
            (email,)
        ).fetchone()

    if existente is not None:
        print("E-mail ja cadastrado. Nenhuma alteracao realizada.")
        return

    senha = getpass("Digite a senha: ")
    confirmacao = getpass("Confirme a senha: ")

    if senha != confirmacao:
        print("Erro: as senhas nao coincidem.")
        return

    if len(senha) < 8 or len(senha) > 1024:
        print("Erro: a senha deve ter entre 8 e 1024 caracteres.")
        return

    senha_hash = generate_password_hash(senha)

    try:
        with conectar() as conexao:
            conexao.execute(
                """
                INSERT INTO usuarios (nome, email, senha_hash, perfil)
                VALUES (?, ?, ?, ?)
                """,
                (nome, email, senha_hash, perfil)
            )
            conexao.commit()
    except sqlite3.IntegrityError:
        print("Erro: e-mail ja cadastrado ou dados invalidos.")
        return

    print("Usuario cadastrado com sucesso!")


if __name__ == "__main__":
    inicializar_banco()
    cadastrar_usuario()
