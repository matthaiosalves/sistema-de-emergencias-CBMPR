"""Conferência por cidade: onde o modelo acerta, e quanto, em dias que ele não viu.

O acerto de uma cidade é o real cair dentro da faixa esperada (Poisson, 80%), não chegar perto de um número."""
import pandas as pd
from scipy.stats import poisson

NIVEL = 0.8  # a faixa esperada deixa 80% dos dias no meio, 10% para cada lado


def faixa(previsto):
    """Menor e maior contagem esperadas num dia, pela contagem de Poisson em torno do previsto.

    Numa cidade pequena a ocorrência do dia é quase sorteio: com 17 por dia, de 12 a 23 é o normal. Medir o acerto
    por um ponto (de 10% abaixo a 25% acima) reprovaria até um modelo perfeito em metade dos dias."""
    if previsto <= 0:
        return 0, 0
    cauda = (1 - NIVEL) / 2
    return int(poisson.ppf(cauda + 1e-9, previsto)), int(poisson.ppf(1 - cauda, previsto))


def dentro(previsto, real):
    baixo, alto = faixa(previsto)
    return bool(baixo <= real <= alto)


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
            "dentroDaFaixa": round(100 * sum(dentro(p, r) for p, r in zip(d.previsto, d.total)) / len(d)),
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
            baixo, alto = faixa(previsto)
            linha = {"dia": dia, "previsto": round(float(previsto), 1), "real": real,
                     "diferenca": round(float(previsto) - real, 1), "acertou": bool(baixo <= real <= alto), "simulada": simulada,
                     "min": baixo, "max": alto}
            if dia in incompletos:
                linha.update(acertou=None, incompleto=incompletos[dia])
            linhas.append(linha)
        saida[regiao] = linhas[:limite]
    return saida
