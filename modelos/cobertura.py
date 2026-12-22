"""Onde colocar N bases de ambulância para cobrir o maior número de atendimentos."""
import math

import numpy as np
from scipy.optimize import Bounds, LinearConstraint, milp

RAIOS_KM = [20, 30, 50, 80]
MAXIMO_BASES = 30


def distancia_km(a, b):
    """Linha reta entre dois pontos (lat, lon), usada quando não há o arquivo das estradas."""
    lat1, lon1, lat2, lon2 = map(math.radians, (*a, *b))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(h))


def medida(locais, estradas=None):
    """Distância da base ao município: pela estrada quando conhecida, senão em linha reta."""
    posicao = {nome: i for i, nome in enumerate(estradas["nomes"])} if estradas else {}

    def km(base, destino):
        if base in posicao and destino in posicao and estradas["km"][posicao[base]][posicao[destino]] is not None:
            return estradas["km"][posicao[base]][posicao[destino]]
        return distancia_km(locais[base], locais[destino])

    return km


MAIORES_DESCOBERTAS = 10


def cobertos_por(demanda, bases, raio_km, km):
    return sum(n for i, n in demanda.items() if any(km(b, i) <= raio_km for b in bases))


def cobrir(demanda, locais, raio_km, bases, km=None):
    """Problema de cobertura máxima, resolvido de forma exata (programação inteira)."""
    km = km or medida(locais)
    nomes = sorted(demanda)
    n = len(nomes)
    alcanca = np.array([[km(j, i) <= raio_km for j in nomes] for i in nomes], dtype=float)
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
    return {"bases": escolhidas, "coberto": cobertos_por(demanda, escolhidas, raio_km, km)}


def cenarios(demanda, locais, raios=RAIOS_KM, maximo=MAXIMO_BASES, estradas=None, atuais=()):
    km = medida(locais, estradas)
    conhecida = {m: n for m, n in demanda.items() if m in locais}
    total = sum(conhecida.values())
    resposta = {}
    for raio in raios:
        resposta[str(raio)] = {}
        for p in range(1, maximo + 1):
            r = cobrir(conhecida, locais, raio, p, km)
            resposta[str(raio)][str(p)] = {"bases": r["bases"], "pct": round(100 * r["coberto"] / total, 1) if total else 0}
    # Como está hoje, e o máximo que o mesmo número de cidades cobriria.
    hoje = sorted(a for a in atuais if a in locais)
    percentual = lambda coberto: round(100 * coberto / total, 1) if total else 0
    def descobertas(raio):
        fora = [(n, m) for m, n in conhecida.items() if all(km(b, m) > raio for b in hoje)]
        fora.sort(key=lambda par: (-par[0], par[1]))
        return [{"nome": m, "atendimentos": n, "km": round(min(km(b, m) for b in hoje))} for n, m in fora[:MAIORES_DESCOBERTAS]]

    atual = hoje and {
        "bases": hoje,
        "descobertas": {str(r): descobertas(r) for r in raios},
        "pct": {str(r): percentual(cobertos_por(conhecida, hoje, r, km)) for r in raios},
        "otimo": {str(r): percentual(cobrir(conhecida, locais, r, len(hoje), km)["coberto"]) for r in raios},
    }
    return {
        "estradas": bool(estradas),
        "atual": atual or None,
        "raios": raios,
        "maximo": maximo,
        "total": total,
        "semCoordenada": sum(demanda.values()) - total,
        "locais": {m: [*locais[m], n] for m, n in conhecida.items()},
        "cenarios": resposta,
    }


def validar(passado, recente, locais, raios=RAIOS_KM, bases=20, estradas=None):
    """As bases escolhidas com o passado ainda servem para o período mais recente?

    Escolhe as bases só com a demanda do passado e mede quanto elas cobrem do que aconteceu depois,
    contra o que as melhores bases para o período recente cobririam."""
    km = medida(locais, estradas)
    antes = {m: n for m, n in passado.items() if m in locais}
    depois = {m: n for m, n in recente.items() if m in locais}
    total_antes, total_depois = sum(antes.values()), sum(depois.values())
    pct = lambda coberto, total: round(100 * coberto / total, 1) if total else 0.0
    saida = {}
    for raio in raios:
        escolhidas = cobrir(antes, locais, raio, bases, km)
        otimo = cobrir(depois, locais, raio, bases, km)
        no_recente = pct(cobertos_por(depois, escolhidas["bases"], raio, km), total_depois)
        melhor = max(pct(otimo["coberto"], total_depois), no_recente)  # o solver tem limite de tempo
        saida[str(raio)] = {
            "bases": escolhidas["bases"],
            "passado": pct(escolhidas["coberto"], total_antes),
            "recente": no_recente,
            "otimoRecente": melhor,
            "perda": round(melhor - no_recente, 1),
        }
    return saida
