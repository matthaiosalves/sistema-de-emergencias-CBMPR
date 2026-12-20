"""Gera a distância por estrada entre os municípios com um OSRM local. Roda uma vez.

Uso: python estradas.py http://localhost:5055
"""
import json
import os
import sys
import urllib.request

PASTA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "backend", "src")

if __name__ == "__main__":
    with open(os.path.join(PASTA, "municipios-pr.json"), encoding="utf-8") as arquivo:
        locais = json.load(arquivo)
    nomes = sorted(locais)
    pontos = ";".join(f"{locais[n][1]},{locais[n][0]}" for n in nomes)  # o OSRM pede longitude primeiro
    with urllib.request.urlopen(f"{sys.argv[1]}/table/v1/driving/{pontos}?annotations=distance", timeout=600) as resposta:
        metros = json.load(resposta)["distances"]
    km = [[None if m is None else round(m / 1000) for m in linha] for linha in metros]
    with open(os.path.join(PASTA, "distancias-pr.json"), "w", encoding="utf-8") as arquivo:
        json.dump({"fonte": "OSRM sobre o mapa do OpenStreetMap (região Sul)", "nomes": nomes, "km": km}, arquivo, separators=(",", ":"))
    print(len(nomes), "municipios;", sum(v is None for linha in km for v in linha), "pares sem rota")
