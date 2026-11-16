"""Inicialização e evolução do banco SQLite, preservando registros existentes."""

import sqlite3
from pathlib import Path

# Banco de dados localizado na pasta backend
CAMINHO_BANCO = Path(__file__).resolve().parent / "hospital.db"


# Abre uma conexão SQLite com a configuração usada pela aplicação.
def conectar():
    conexao = sqlite3.connect(CAMINHO_BANCO)
    conexao.row_factory = sqlite3.Row
    conexao.execute("PRAGMA foreign_keys = ON")
    return conexao


# Cria tabelas e aplica ajustes aditivos sem apagar os dados existentes.
def inicializar_banco():
    with conectar() as conexao:

        # Tabela de chamados ja existente
        # CREATE TABLE IF NOT EXISTS preserva os registros anteriores
        conexao.execute("""
            CREATE TABLE IF NOT EXISTS chamados (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                setor TEXT NOT NULL,
                descricao TEXT NOT NULL,
                categoria TEXT NOT NULL DEFAULT 'Outros',
                prioridade TEXT NOT NULL DEFAULT 'Normal',
                nivel TEXT NOT NULL DEFAULT 'N1',
                status TEXT NOT NULL DEFAULT 'Aberto',
                origem TEXT NOT NULL DEFAULT 'Web',
                observacoes TEXT,
                criado_em TEXT NOT NULL
                    DEFAULT (datetime('now', 'localtime')),
                atualizado_em TEXT NOT NULL
                    DEFAULT (datetime('now', 'localtime'))
            )
        """)

        # Migracao aditiva: preserva todos os chamados e o campo nivel legado.
        colunas = {linha["name"] for linha in conexao.execute("PRAGMA table_info(chamados)")}
        if "justificativa_prioridade" not in colunas:
            conexao.execute("ALTER TABLE chamados ADD COLUMN justificativa_prioridade TEXT")
        if "origem_classificacao" not in colunas:
            conexao.execute("ALTER TABLE chamados ADD COLUMN origem_classificacao TEXT")

        # Vínculo de autoria para chamados novos e registros anteriores.
        if "usuario_id" not in colunas:
            conexao.execute("ALTER TABLE chamados ADD COLUMN usuario_id INTEGER")

        # Cada atendimento representa uma tentativa de suporte
        # com ajuda da inteligencia artificial
        conexao.execute("""
            CREATE TABLE IF NOT EXISTS atendimentos (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                setor TEXT NOT NULL,
                descricao TEXT NOT NULL,
                categoria TEXT NOT NULL DEFAULT 'Outros',
                resultado TEXT NOT NULL DEFAULT 'Em atendimento'
                    CHECK (
                        resultado IN (
                            'Em atendimento',
                            'Resolvido pela IA',
                            'Encaminhado para TI'
                        )
                    ),
                chamado_id INTEGER,
                criado_em TEXT NOT NULL
                    DEFAULT (datetime('now', 'localtime')),
                finalizado_em TEXT,
                FOREIGN KEY (chamado_id)
                    REFERENCES chamados(id)
            )
        """)

        colunas_atendimentos = {linha["name"] for linha in conexao.execute("PRAGMA table_info(atendimentos)")}
        if "usuario_id" not in colunas_atendimentos:
            conexao.execute("ALTER TABLE atendimentos ADD COLUMN usuario_id INTEGER")

        # Historico de mensagens de cada atendimento
        conexao.execute("""
            CREATE TABLE IF NOT EXISTS interacoes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                atendimento_id INTEGER NOT NULL,
                autor TEXT NOT NULL
                    CHECK (autor IN ('usuario', 'bot')),
                mensagem TEXT NOT NULL,
                criado_em TEXT NOT NULL
                    DEFAULT (datetime('now', 'localtime')),
                FOREIGN KEY (atendimento_id)
                    REFERENCES atendimentos(id)
            )
        """)

        # Indices para facilitar consultas futuras
        conexao.execute("""
            CREATE INDEX IF NOT EXISTS
                idx_atendimentos_resultado
            ON atendimentos(resultado)
        """)

        conexao.execute("""
            CREATE INDEX IF NOT EXISTS
                idx_interacoes_atendimento
            ON interacoes(atendimento_id)
        """)

        # Estrutura de autenticação utilizada pelo protótipo
       
        # Usuarios para autenticacao do Synapstria
        conexao.execute("""
            CREATE TABLE IF NOT EXISTS usuarios (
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

        # Exclusao logica: migracao aditiva, sem recriar tabela ou apagar registros.
        colunas_usuarios = {linha["name"] for linha in conexao.execute("PRAGMA table_info(usuarios)")}
        if "excluido_em" not in colunas_usuarios:
            conexao.execute("ALTER TABLE usuarios ADD COLUMN excluido_em TEXT")
        if "email_original" not in colunas_usuarios:
            conexao.execute("ALTER TABLE usuarios ADD COLUMN email_original TEXT")

        conexao.commit()
