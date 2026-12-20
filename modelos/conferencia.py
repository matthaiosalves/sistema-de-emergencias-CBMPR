"""Compara as previsões com o que aconteceu."""

MARGEM = 0.10  # até 10% de diferença conta como acerto


def conferir(registradas, simuladas, reais, limite=60):
    """Listas de (dia, previsto). A registrada antes do dia vale mais que a simulada."""
    previstas = {dia: (total, True) for dia, total in simuladas}
    previstas.update({dia: (total, False) for dia, total in registradas})
    linhas = []
    for dia in sorted(previstas, reverse=True):
        if dia not in reais:
            continue
        previsto, simulada = previstas[dia]
        real = int(reais[dia])
        linhas.append({
            "dia": dia, "previsto": round(float(previsto), 1), "real": real,
            "diferenca": round(float(previsto) - real, 1),
            "acertou": bool(abs(previsto - real) <= MARGEM * real), "simulada": simulada,
        })
    return linhas[:limite]
