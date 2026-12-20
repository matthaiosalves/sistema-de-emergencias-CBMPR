"""Onde colocar N bases de ambulância para cobrir o maior número de atendimentos."""
import math

import numpy as np
from scipy.optimize import Bounds, LinearConstraint, milp

RAIOS_KM = [20, 30, 50, 80]
MAXIMO_BASES = 30


def distancia_km(a, b):
    """Linha reta entre dois pontos (lat, lon); não considera estradas."""
    lat1, lon1, lat2, lon2 = map(math.radians, (*a, *b))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(h))


def cobrir(demanda, locais, raio_km, bases):
    """Problema de cobertura máxima, resolvido de forma exata (programação inteira)."""
    nomes = sorted(demanda)
    n = len(nomes)
    alcanca = np.array([[distancia_km(locais[i], locais[j]) <= raio_km for j in nomes] for i in nomes], dtype=float)
    # Variáveis: x[j] = há base em j; y[i] = o município i fica coberto.
    objetivo = np.concatenate([np.zeros(n), -np.array([demanda[i] for i in nomes], dtype=float)])
    restricoes = [
        LinearConstraint(np.hstack([-alcanca, np.eye(n)]), -np.inf, 0),
        LinearConstraint(np.concatenate([np.ones(n), np.zeros(n)]), 0, bases),
    ]
    inteiras = np.concatenate([np.ones(n), np.zeros(n)])
    solucao = milp(objetivo, constraints=restricoes, integrality=inteiras, bounds=Bounds(0, 1),
                   options={"time_limit": 30})
    if solucao.x is None:
        raise RuntimeError(f"Sem solução: {solucao.message}")
    escolhidas = [nomes[j] for j in range(n) if solucao.x[j] > 0.5]
    cobertos = [i for i in nomes if any(distancia_km(locais[i], locais[b]) <= raio_km for b in escolhidas)]
    return {"bases": escolhidas, "coberto": sum(demanda[i] for i in cobertos)}


def cenarios(demanda, locais, raios=RAIOS_KM, maximo=MAXIMO_BASES):
    conhecida = {m: n for m, n in demanda.items() if m in locais}
    total = sum(conhecida.values())
    resposta = {}
    for raio in raios:
        resposta[str(raio)] = {}
        for p in range(1, maximo + 1):
            r = cobrir(conhecida, locais, raio, p)
            resposta[str(raio)][str(p)] = {"bases": r["bases"], "pct": round(100 * r["coberto"] / total, 1) if total else 0}
    return {
        "raios": raios,
        "maximo": maximo,
        "total": total,
        "semCoordenada": sum(demanda.values()) - total,
        "locais": {m: [*locais[m], n] for m, n in conhecida.items()},
        "cenarios": resposta,
    }
