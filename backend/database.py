
import sqlite3
from pathlib import Path

# Banco de dados localizado na pasta backend
CAMINHO_BANCO = Path(__file__).resolve().parent / "hospital.db"


def conectar():
    conexao = sqlite3.connect(CAMINHO_BANCO)
    conexao.row_factory = sqlite3.Row
    conexao.execute("PRAGMA foreign_keys = ON")
    return conexao


def inicializar_banco():
    with conectar() as conexao:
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
        conexao.commit()
