"""Migração auxiliar dos usuários para a estrutura de autenticação do sistema."""


import sqlite3
from database import conectar


# Adapta os usuários existentes à estrutura de autenticação.
def migrar_usuarios():
    conexao = conectar()

    try:
        conexao.execute("BEGIN IMMEDIATE")

        # Evita executar a migracao novamente
        colunas = [
            coluna["name"]
            for coluna in conexao.execute(
                "PRAGMA table_info(usuarios)"
            ).fetchall()
        ]

        if "email" in colunas:
            print("A tabela ja possui a coluna email.")
            conexao.rollback()
            return

        # Preserva os registros existentes
        conexao.execute("""
            CREATE TABLE usuarios_nova (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                nome TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                senha_hash TEXT NOT NULL,
                perfil TEXT NOT NULL
                    CHECK (
                        perfil IN (
                            'colaborador',
                            'ti',
                            'administrador'
                        )
                    ),
                ativo INTEGER NOT NULL DEFAULT 1,
                criado_em TEXT NOT NULL
                    DEFAULT (datetime('now', 'localtime'))
            )
        """)

        conexao.execute("""
            INSERT INTO usuarios_nova (
                id, nome, email, senha_hash,
                perfil, ativo, criado_em
            )
            SELECT
                id,
                nome,
                CASE usuario
                    WHEN 'recepcao'
                        THEN 'recepcao@example.com'
                    WHEN 'tecnico'
                        THEN 'tecnico@example.com'
                END,
                senha_hash,
                CASE perfil
                    WHEN 'setor' THEN 'colaborador'
                    WHEN 'tecnico' THEN 'ti'
                END,
                ativo,
                criado_em
            FROM usuarios
        """)

        conexao.execute("DROP TABLE usuarios")

        conexao.execute("""
            ALTER TABLE usuarios_nova
            RENAME TO usuarios
        """)

        conexao.commit()
        print("Migracao realizada com sucesso!")

    except sqlite3.Error as erro:
        conexao.rollback()
        print(f"Erro na migracao: {erro}")

    finally:
        conexao.close()


if __name__ == "__main__":
    migrar_usuarios()
