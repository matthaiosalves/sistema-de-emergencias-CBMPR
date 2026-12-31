"""Roda as checagens da Soda sobre o banco do projeto, lendo DATABASE_URL (a senha nunca vai para arquivo nem para a tela).

Uso (na pasta modelos, com o ambiente da Soda):
    DATABASE_URL=postgres://usuario:senha@localhost:5433/chamados .venv-soda/Scripts/python soda/rodar.py
"""
import os
import subprocess
import sys
from urllib.parse import unquote, urlparse

PASTA = os.path.dirname(os.path.abspath(__file__))


def ambiente_do_banco(url):
    """Variáveis que o configuration.yml lê, a partir do endereço do banco."""
    if not url:
        raise SystemExit("Defina DATABASE_URL com o endereço do banco, ex.: postgres://usuario:senha@localhost:5433/chamados")
    partes = urlparse(url)
    return {
        "SODA_HOST": partes.hostname or "localhost", "SODA_PORT": str(partes.port or 5432),
        "SODA_USER": unquote(partes.username or ""), "SODA_PASSWORD": unquote(partes.password or ""),
        "SODA_DATABASE": partes.path.lstrip("/"),
    }


def main():
    ambiente = {**os.environ, **ambiente_do_banco(os.environ.get("DATABASE_URL", "")), "PYTHONUTF8": "1"}
    executavel = os.path.join(os.path.dirname(sys.executable), "soda")
    comando = [executavel, "scan", "-d", "chamados", "-c", os.path.join(PASTA, "configuration.yml"), os.path.join(PASTA, "checks.yml")]
    return subprocess.run(comando, env=ambiente).returncode


if __name__ == "__main__":
    sys.exit(main())
