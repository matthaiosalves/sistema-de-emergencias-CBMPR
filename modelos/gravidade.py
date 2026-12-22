"""Graves e óbitos esperados por dia no estado.

São eventos raros (cerca de 2% das ocorrências cada), então não se prevê a contagem exata: o que sai é a
expectativa (total previsto do dia × a proporção recente de graves e de óbitos, para aquele dia da semana),
uma faixa de 80% de Poisson e, para os óbitos, a chance de haver ao menos um no dia.
"""
import math

import pandas as pd

JANELA_DIAS = 365      # quanto do passado entra na proporção
ENCOLHIMENTO = 300     # ocorrências "virtuais" na proporção geral: dias da semana com pouco dado não disparam
AVALIACAO_DIAS = 365   # dias recentes conferidos; 90 davam resultado ao sabor do acaso (72% a 89% na faixa, conforme a janela)


def _poisson_cdf(k, media):
    return sum(math.exp(-media) * media ** i / math.factorial(i) for i in range(k + 1))


def _binomial_negativa_cdf(k, media, dispersao):
    """Contagem com variância = dispersão × média (maior que 1: o acaso é mais largo que o de Poisson)."""
    r = media / (dispersao - 1)
    p = 1 / dispersao
    pmf = p ** r
    total = pmf
    for i in range(k):
        pmf *= (i + r) / (i + 1) * (1 - p)
        total += pmf
    return total


def faixa_poisson(media, nivel=0.8, dispersao=1.0):
    """Menor e maior contagem que deixam `nivel` no meio (10% de cada lado, no 80%).

    Com `dispersao` > 1 a faixa alarga: dias ruins vêm em sequência (um temporal, um feriado), e Poisson pura subestima isso."""
    if media <= 0:
        return 0, 0
    cdf = (lambda k: _poisson_cdf(k, media)) if dispersao <= 1.05 else (lambda k: _binomial_negativa_cdf(k, media, dispersao))
    cauda = (1 - nivel) / 2
    baixo = 0
    while cdf(baixo) <= cauda:
        baixo += 1
    alto = baixo
    while cdf(alto) < 1 - cauda:
        alto += 1
    return baixo, alto


def dispersao(diario, coluna, ate, dias=AVALIACAO_DIAS):
    """Quanto a contagem varia além do acaso de Poisson, nos `dias` anteriores a `ate`: média de (real − esperado)² / esperado."""
    soma, n = 0.0, 0
    for dia in pd.date_range(pd.Timestamp(ate) - pd.Timedelta(days=dias), pd.Timestamp(ate) - pd.Timedelta(days=1)):
        if dia not in diario.index:
            continue
        media = float(diario.loc[dia, "total"]) * proporcoes(diario, coluna, dia)[dia.dayofweek]
        if media > 0:
            soma += (float(diario.loc[dia, coluna]) - media) ** 2 / media
            n += 1
    return max(1.0, soma / n) if n else 1.0


def proporcoes(diario, coluna, ate, janela=JANELA_DIAS, k=ENCOLHIMENTO):
    """Proporção de `coluna` por dia da semana (0 = segunda), puxada para a proporção geral quando há pouco dado.

    `diario` tem uma linha por dia, com `total`, `graves` e `obitos`; só entram os dias até `ate` (exclusive)."""
    passado = diario[(diario.index < pd.Timestamp(ate)) & (diario.index >= pd.Timestamp(ate) - pd.Timedelta(days=janela))]
    soma_total = float(passado["total"].sum())
    if soma_total <= 0:
        return {d: 0.0 for d in range(7)}
    geral = float(passado[coluna].sum()) / soma_total
    saida = {}
    for dia in range(7):
        parte = passado[passado.index.dayofweek == dia]
        saida[dia] = (float(parte[coluna].sum()) + k * geral) / (float(parte["total"].sum()) + k)
    return saida


def esperado(totais_previstos, diario, coluna, quando=None):
    """Para cada dia previsto: expectativa, faixa de 80% e chance de ao menos um (só quando ainda há dúvida)."""
    base = pd.Timestamp(min(totais_previstos)) if quando is None else pd.Timestamp(quando)
    taxa = proporcoes(diario, coluna, base)
    fator = dispersao(diario, coluna, base)
    saida = []
    for dia, total in totais_previstos.items():
        media = float(total) * taxa[pd.Timestamp(dia).dayofweek]
        baixo, alto = faixa_poisson(media, dispersao=fator)
        item = {"dia": str(dia), "esperado": round(media, 2), "min": baixo, "max": alto}
        # "Chance de haver ao menos um" só diz algo quando o esperado é pequeno; com vários por dia é sempre ~100%.
        if media < 3:
            item["chance"] = round(1 - math.exp(-media), 3)
        saida.append(item)
    return saida


def avaliar(diario, coluna, dias=AVALIACAO_DIAS, totais_teste=None):
    """O método conferido nos últimos `dias`, só com o que se sabia antes de cada um.

    O total do dia que entra na conta é o PREVISTO pelo modelo do total (`totais_teste`, a previsão simulada de cada
    dia passado), nunca o que de fato houve: usar o real daria ao método uma informação que ele não teria.
    Sem `totais_teste` (só em testes) usa o real e a conferência fica otimista.
    Compara com a conta mais simples (média diária dos últimos 28 dias) e vê se a faixa de 80% acerta cerca de 80%."""
    dias = min(dias, max(len(diario) // 3, 1))
    fim = diario.index.max()
    # A dispersão vem só dos dias anteriores à janela conferida: a faixa não "vê" o que está sendo testado.
    fator = dispersao(diario, coluna, fim - pd.Timedelta(days=dias - 1))
    erro_modelo, erro_simples, dentro, n = 0.0, 0.0, 0, 0
    for dia in pd.date_range(fim - pd.Timedelta(days=dias - 1), fim):
        real = float(diario.loc[dia, coluna])
        taxa = proporcoes(diario, coluna, dia)[dia.dayofweek]
        total_do_dia = float(diario.loc[dia, "total"])
        if totais_teste is not None:
            if str(dia.date()) not in totais_teste:
                continue
            total_do_dia = float(totais_teste[str(dia.date())])
        media = total_do_dia * taxa
        baixo, alto = faixa_poisson(media, dispersao=fator)
        recente = diario[(diario.index < dia) & (diario.index >= dia - pd.Timedelta(days=28))][coluna]
        erro_modelo += abs(media - real)
        erro_simples += abs(float(recente.mean()) - real)
        dentro += baixo <= real <= alto
        n += 1
    n = max(n, 1)
    return {"dias": n, "erroModelo": round(erro_modelo / n, 2), "erroSimples": round(erro_simples / n, 2),
            "dentroDaFaixa": round(100 * dentro / n, 1), "mediaReal": round(float(diario[coluna].iloc[-dias:].mean()), 2)}


def prever_gravidade(diario, totais_previstos, totais_teste=None):
    """`diario`: índice por dia, colunas total, graves e obitos (graves sem contar os óbitos)."""
    saida = {"taxas": {}, "avaliacao": {}}
    for coluna in ("graves", "obitos"):
        ate = pd.Timestamp(min(totais_previstos))
        saida[coluna] = esperado(totais_previstos, diario, coluna)
        saida["taxas"][coluna] = round(100 * float(proporcoes(diario, coluna, ate).get(ate.dayofweek, 0)), 2)
        if totais_teste is None or totais_teste:  # {} = sem previsão simulada: sem conferência, em vez de usar o real
            saida["avaliacao"][coluna] = avaliar(diario, coluna, totais_teste=totais_teste)
    saida["janelaDias"] = JANELA_DIAS
    return saida
