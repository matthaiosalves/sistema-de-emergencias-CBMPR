"""Chuva, temperatura e vento do Open-Meteo. Só coordenadas e datas saem daqui."""
import json
import urllib.request
from datetime import timedelta

import pandas as pd

# Curitiba, Londrina, Maringá, Cascavel e Ponta Grossa: a média representa o estado.
CIDADES = [(-25.43, -49.27), (-23.31, -51.16), (-23.42, -51.94), (-24.96, -53.46), (-25.09, -50.16)]
VARIAVEIS = {"precipitation_sum": "chuva", "temperature_2m_max": "temperatura", "temperature_2m_min": "temperatura_min", "wind_gusts_10m_max": "rajada"}
HORARIAS = {"precipitation": ("chuva", "sum"), "temperature_2m": ("temperatura", "max"), "wind_gusts_10m": ("rajada", "max")}
# A mínima da véspera sai da mesma série horária de temperatura (o menor valor do dia).
MINIMA_HORARIA = ("temperature_2m", "temperatura_min")


def _pedir(endereco, parametros):
    lat = ",".join(str(a) for a, _ in CIDADES)
    lon = ",".join(str(b) for _, b in CIDADES)
    url = f"{endereco}?latitude={lat}&longitude={lon}&timezone=America%2FSao_Paulo&{parametros}"
    with urllib.request.urlopen(url, timeout=90) as resposta:
        return json.load(resposta)


def _media(tabelas):
    return sum(tabelas) / len(tabelas)


def _diario(endereco, parametros):
    tabelas = []
    for cidade in _pedir(endereco, f"{parametros}&daily={','.join(VARIAVEIS)}"):
        t = pd.DataFrame(cidade["daily"]).set_index("time").rename(columns=VARIAVEIS)
        t.index = pd.to_datetime(t.index)
        tabelas.append(t.astype(float))
    return _media(tabelas)


def buscar(inicio, hoje, dias_teste=60):
    """Devolve (clima observado e previsto adiante, previsão que existia na véspera)."""
    arquivo = _diario("https://archive-api.open-meteo.com/v1/archive",
                      f"start_date={inicio}&end_date={hoje - timedelta(days=1)}")
    recente = _diario("https://api.open-meteo.com/v1/forecast", "past_days=10&forecast_days=8")
    observado = arquivo.combine_first(recente)
    # A previsão do tempo manda nos dias que ainda não aconteceram.
    observado = recente[recente.index >= pd.Timestamp(hoje)].combine_first(observado)

    nomes = [f"{v}_previous_day1" for v in HORARIAS]
    partes = []
    for cidade in _pedir("https://previous-runs-api.open-meteo.com/v1/forecast",
                         f"start_date={hoje - timedelta(days=dias_teste + 1)}&end_date={hoje - timedelta(days=1)}&hourly={','.join(nomes)}"):
        h = pd.DataFrame(cidade["hourly"])
        h.index = pd.to_datetime(h.pop("time"))
        tabela = pd.DataFrame({
            nome: getattr(h[f"{variavel}_previous_day1"].astype(float).resample("D"), como)()
            for variavel, (nome, como) in HORARIAS.items()
        })
        tabela[MINIMA_HORARIA[1]] = h[f"{MINIMA_HORARIA[0]}_previous_day1"].astype(float).resample("D").min()
        partes.append(tabela)
    return observado, _media(partes)
