"""Configura o Metabase local: conta, conexão com o banco e um painel inicial."""
import os
import sys
import time
from urllib.parse import unquote, urlparse

import requests

URL = os.environ.get("METABASE_URL", "http://metabase:3000")
EMAIL = os.environ.get("METABASE_EMAIL", "admin@painel.local")
BANCO = "Ocorrências"
PAINEL = "Ocorrências dos Bombeiros"

CARTOES = [
    ("Ocorrências por mês", "line", 0, 0, 24,
     "select date_trunc('month', dia)::date as mes, sum(total) as ocorrencias from analytics.fct_ocorrencias_dia group by 1 order by 1"),
    ("Por tipo", "bar", 6, 0, 12,
     "select grupo, sum(total) as ocorrencias from analytics.fct_ocorrencias_dia group by 1 order by 2 desc limit 6"),
    ("Cidades com mais ocorrências", "row", 6, 12, 12,
     "select municipio, total from analytics.dim_municipio order by total desc limit 10"),
    ("Por hora do dia", "bar", 12, 0, 12,
     "select hora, sum(total) as ocorrencias from analytics.fct_ocorrencias_hora group by 1 order by 1"),
    ("Cidades com mais vítimas graves (mín. 300 com vítima)", "table", 12, 12, 12,
     "select municipio, com_vitima, pct_grave from analytics.dim_municipio where com_vitima >= 300 order by pct_grave desc limit 10"),
]


def esperar():
    for _ in range(90):
        try:
            if requests.get(f"{URL}/api/health", timeout=5).json().get("status") == "ok":
                return
        except (requests.RequestException, ValueError):
            pass
        time.sleep(4)
    sys.exit("O Metabase não respondeu. Suba com: docker compose --profile bi up -d metabase")


def main():
    senha = os.environ.get("METABASE_SENHA")
    if not senha:
        sys.exit("Defina METABASE_SENHA no arquivo .env da raiz.")
    esperar()
    http = requests.Session()

    def pedir(metodo, caminho, **corpo):
        resposta = http.request(metodo, f"{URL}/api/{caminho}", json=corpo or None, timeout=120)
        resposta.raise_for_status()
        return resposta.json() if resposta.content else None

    propriedades = pedir("GET", "session/properties")
    if not propriedades.get("has-user-setup"):
        sessao = pedir("POST", "setup", token=propriedades["setup-token"],
                       user={"email": EMAIL, "password": senha, "first_name": "Painel", "last_name": "Local"},
                       prefs={"site_name": PAINEL, "allow_tracking": False})
    else:
        sessao = pedir("POST", "session", username=EMAIL, password=senha)
    http.headers["X-Metabase-Session"] = sessao["id"]

    bancos = pedir("GET", "database")
    existente = next((b for b in bancos.get("data", bancos) if b["name"] == BANCO), None)
    origem = urlparse(os.environ["DATABASE_URL"])
    banco = existente or pedir("POST", "database", engine="postgres", name=BANCO, details={
        "host": origem.hostname, "port": origem.port or 5432, "dbname": origem.path.lstrip("/"),
        "user": origem.username, "password": unquote(origem.password or ""), "ssl": False})

    if any(p["name"] == PAINEL for p in pedir("GET", "dashboard")):
        print("Painel do Metabase já existe.")
        return
    cartoes = []
    for i, (nome, forma, linha, coluna, largura, sql) in enumerate(CARTOES):
        cartao = pedir("POST", "card", name=nome, display=forma, visualization_settings={},
                       dataset_query={"type": "native", "database": banco["id"], "native": {"query": sql}})
        cartoes.append({"id": -(i + 1), "card_id": cartao["id"], "row": linha, "col": coluna, "size_x": largura, "size_y": 6})
    painel = pedir("POST", "dashboard", name=PAINEL)
    pedir("PUT", f"dashboard/{painel['id']}", dashcards=cartoes)
    print(f"Pronto: http://localhost:3000/dashboard/{painel['id']}")


if __name__ == "__main__":
    main()
