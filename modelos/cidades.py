"""Conferência por cidade: onde o modelo acerta, e quanto, em dias que ele não viu."""
import pandas as pd

from conferencia import acertou as acertou_com_minimo

MINIMO = 1  # numa cidade pequena, errar por 1 ocorrência ainda é acerto


def acertou(previsto, real):
    return acertou_com_minimo(previsto, real, MINIMO)


def por_cidade(teste):
    """`teste`: uma linha por região, dia e hora, com `total` (real), `previsto` e `simples` (a média do mesmo dia da semana).

    Devolve o resumo de cada região, da mais movimentada para a menos, e a previsão simulada de cada dia."""
    dias = teste.groupby(["regiao", "dia"])[["total", "previsto", "simples"]].sum()
    resumo, simuladas = [], {}
    for regiao, d in dias.groupby(level="regiao"):
        d = d.droplevel("regiao")
        erro = (d.previsto - d.total).abs().mean()
        simples = (d.simples - d.total).abs().mean()
        if simples:
            ganho = round(100 * (1 - erro / simples))
        else:
            ganho = 0 if not erro else -100
        resumo.append({
            "nome": regiao, "dias": int(len(d)), "porDia": round(float(d.total.mean()), 2),
            "erro": round(float(erro), 2), "vies": round(float((d.previsto - d.total).mean()), 2),
            "erroSimples": round(float(simples), 2), "ganhoPct": int(ganho),
            "acertos": round(100 * sum(acertou(p, r) for p, r in zip(d.previsto, d.total)) / len(d)),
        })
        simuladas[regiao] = [(dia.strftime("%Y-%m-%d"), round(float(p), 1)) for dia, p in d.previsto.items()]
    resumo.sort(key=lambda r: -r["porDia"])
    return resumo, simuladas


def conferir_cidades(registradas, simuladas, reais, limite=30, incompletos=None):
    """Por região, a conferência dos dias mais recentes. A previsão guardada antes do dia vale mais que a simulada.

    `reais` traz todos os dias de cada região, inclusive os sem nenhuma ocorrência (aí o real é 0).
    `incompletos`: {dia: horas} em que a coleta parou; esses dias não contam como acerto nem erro."""
    incompletos = incompletos or {}
    saida = {}
    for regiao, previsoes in simuladas.items():
        previstas = {dia: (total, True) for dia, total in previsoes}
        previstas.update({dia: (total, False) for dia, total in registradas.get(regiao, [])})
        linhas = []
        for dia in sorted(previstas, reverse=True):
            if dia not in reais.get(regiao, {}):
                continue
            previsto, simulada = previstas[dia]
            real = int(reais[regiao][dia])
            linha = {"dia": dia, "previsto": round(float(previsto), 1), "real": real,
                     "diferenca": round(float(previsto) - real, 1), "acertou": acertou(previsto, real), "simulada": simulada}
            if dia in incompletos:
                linha.update(acertou=None, incompleto=incompletos[dia])
            linhas.append(linha)
        saida[regiao] = linhas[:limite]
    return saida
