"""Atualiza as tabelas (dbt), a previsão e a cobertura. `--uma-vez` roda só um ciclo."""
import json
import os
import subprocess
import sys
import time
from datetime import datetime
from urllib.parse import unquote, urlparse
from zoneinfo import ZoneInfo

import pandas as pd
import psycopg

from cobertura import cenarios
from conferencia import conferir
from previsao import prever

PASTA = os.path.dirname(os.path.abspath(__file__))
MUNICIPIOS = os.environ.get("MUNICIPIOS_JSON", os.path.join(PASTA, "..", "backend", "src", "municipios-pr.json"))

TABELA = """
CREATE SCHEMA IF NOT EXISTS modelos;
CREATE TABLE IF NOT EXISTS modelos.resultados (
    nome text PRIMARY KEY, dados jsonb NOT NULL, gerado_em timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS modelos.previsoes (
    dia date PRIMARY KEY, total real NOT NULL, modelo text NOT NULL, feito_em timestamptz NOT NULL DEFAULT now())
"""


def rodar_dbt(url):
    partes = urlparse(url)
    ambiente = {
        **os.environ,
        "DBT_HOST": partes.hostname, "DBT_PORT": str(partes.port or 5432),
        "DBT_USER": partes.username, "DBT_PASSWORD": unquote(partes.password or ""),
        "DBT_DBNAME": partes.path.lstrip("/"), "PYTHONUTF8": "1",
    }
    pasta = os.path.join(PASTA, "dbt")
    subprocess.run(["dbt", "build", "--quiet", "--project-dir", pasta, "--profiles-dir", pasta], env=ambiente, check=True)


def gravar(conexao, nome, dados):
    dados["geradoEm"] = datetime.now(ZoneInfo("America/Sao_Paulo")).isoformat(timespec="minutes")
    conexao.execute(
        "INSERT INTO modelos.resultados (nome, dados) VALUES (%s, %s) "
        "ON CONFLICT (nome) DO UPDATE SET dados = EXCLUDED.dados, gerado_em = now()",
        (nome, json.dumps(dados, ensure_ascii=False)),
    )


def registrar(conexao, previsao, dados, hoje):
    """Guarda a previsão dos dias que ainda não começaram e confere os que já terminaram."""
    for dia in previsao["regioes"]["PARANA"]:
        if dia["dia"] > str(hoje):
            conexao.execute(
                "INSERT INTO modelos.previsoes (dia, total, modelo) VALUES (%s, %s, %s) "
                "ON CONFLICT (dia) DO UPDATE SET total = EXCLUDED.total, modelo = EXCLUDED.modelo, feito_em = now()",
                (dia["dia"], dia["total"], previsao["escolhido"]),
            )
    registradas = [(str(d), t) for d, t in conexao.execute("SELECT dia, total FROM modelos.previsoes WHERE dia < %s", (hoje,))]
    reais = {str(d): n for d, n in dados.dia.value_counts().items()}
    previsao["conferencia"] = conferir(registradas, previsao.pop("simuladas"), reais)


def ciclo(url):
    rodar_dbt(url)
    hoje = datetime.now(ZoneInfo("America/Sao_Paulo")).date()
    with psycopg.connect(url) as conexao:
        conexao.execute(TABELA)
        linhas = conexao.execute(
            "SELECT dia, hora, municipio, grupo FROM analytics.stg_ocorrencias WHERE dia < %s", (hoje,)
        ).fetchall()
        dados = pd.DataFrame(linhas, columns=["dia", "hora", "municipio", "grupo"])
        if dados.dia.nunique() < 120:
            print(f"Histórico curto ({dados.dia.nunique()} dias): são precisos 120 para prever.")
        else:
            previsao = prever(dados)
            registrar(conexao, previsao, dados, hoje)
            gravar(conexao, "previsao", previsao)
            print(f"Previsão: {previsao['escolhido']}", previsao["modelos"])
        # Ambulâncias atendem acidentes e emergências médicas.
        atendimentos = dados[dados.grupo.isin(["APH", "Acidente de Transito"])]
        with open(MUNICIPIOS, encoding="utf-8") as arquivo:
            locais = json.load(arquivo)
        cobertura = cenarios(atendimentos.municipio.value_counts().to_dict(), locais)
        cobertura["periodo"] = [str(dados.dia.min()), str(dados.dia.max())]
        gravar(conexao, "cobertura", cobertura)
        print(f"Cobertura: {cobertura['total']} atendimentos, {cobertura['semCoordenada']} sem coordenada.")


if __name__ == "__main__":
    url = os.environ["DATABASE_URL"]
    horas = float(os.environ.get("INTERVALO_HORAS", "6"))
    while True:
        try:
            ciclo(url)
        except Exception as erro:  # o serviço tenta de novo no próximo ciclo
            print(f"Falha: {erro}", file=sys.stderr)
            if "--uma-vez" in sys.argv:
                raise
        if "--uma-vez" in sys.argv:
            break
        sys.stdout.flush()
        time.sleep(horas * 3600)
