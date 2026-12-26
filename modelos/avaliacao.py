"""Avaliação do modelo diário: contra referências simples, honestidade da faixa e onde ele erra mais."""
import numpy as np
import pandas as pd

from conferencia import MARGEM_ABAIXO, MARGEM_ACIMA, nivel_de_construcao
from previsao import feriados

ANTECEDENCIA = 2  # o mesmo do teste: a previsão de um dia sai na véspera, sem o dia anterior completo
DIAS = ["segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado", "domingo"]


def metricas(real, previsto):
    """Erro médio (em ocorrências por dia), viés (previsto menos real; negativo = subestimou) e dias de acerto."""
    erro = previsto - real
    return {
        "erro": round(float(erro.abs().mean()), 1),
        "vies": round(float(erro.mean()), 1),
        "erroPct": round(float((erro.abs() / real).mean() * 100), 1),
        "acertos": round(float(((erro >= -MARGEM_ABAIXO * real) & (erro <= MARGEM_ACIMA * real)).mean() * 100)),
        "dias": int(len(real)),
    }


def referencias(total, dias, antecedencia=ANTECEDENCIA):
    """Previsões sem modelo, só com o que se sabia na véspera: qualquer modelo precisa ganhar delas."""
    semanas = range(-(-antecedencia // 7), 9)
    passadas = pd.concat([total.shift(7 * k) for k in semanas], axis=1).mean(axis=1)
    return {
        "Mesmo dia da semana (8 semanas)": passadas.reindex(dias),
        "Média dos últimos 7 dias": total.shift(antecedencia).rolling(7).mean().reindex(dias),
        "Igual à semana passada": total.shift(7 * -(-antecedencia // 7)).reindex(dias),
    }


def calibracao(real, previsto, nivel=0.8, janela=60, minimo=30):
    """A faixa de cada dia sai só dos erros dos dias anteriores, como na previsão de verdade.
    Devolve em quantos % dos dias o real caiu dentro, abaixo e acima da faixa."""
    razao = (real / previsto - 1).dropna()
    cauda = (1 - nivel_de_construcao(nivel)) / 2  # `nivel` é o que se quer cobrir; a faixa é montada um pouco mais larga
    dentro = abaixo = acima = 0
    for i in range(minimo, len(razao)):
        passado = razao.iloc[max(0, i - janela):i]
        baixo, alto = np.quantile(passado, [cauda, 1 - cauda])
        baixo, alto = min(baixo, -0.01), max(alto, 0.01)
        if razao.iloc[i] < baixo:
            abaixo += 1
        elif razao.iloc[i] > alto:
            acima += 1
        else:
            dentro += 1
    n = dentro + abaixo + acima
    # "abaixo" é o real abaixo da faixa (o modelo superestimou); "acima", o real acima (subestimou).
    return {"nominal": round(nivel * 100), "dias": n, "observado": round(100 * dentro / n, 1),
            "abaixo": round(100 * abaixo / n, 1), "acima": round(100 * acima / n, 1)}


def _tipo_do_dia(dia, especiais):
    um = pd.Timedelta(days=1)
    if dia.date() in especiais:
        return "Feriado"
    if (dia + um).date() in especiais:
        return "Véspera de feriado"
    if (dia - um).date() in especiais:
        return "Dia seguinte a feriado"
    return "Dia comum"


def por_segmento(real, previsto):
    """Erro e viés por dia da semana, tipo de dia e tamanho do movimento (quartis do que aconteceu)."""
    anos = range(real.index[0].year, real.index[-1].year + 2)
    especiais = set().union(*(feriados(a) for a in anos))
    quartil = pd.qcut(real.rank(method="first"), 4, labels=["Dias mais calmos", "Abaixo do comum", "Acima do comum", "Dias mais movimentados"])
    grupos = {
        "Dia da semana": pd.Series([DIAS[d.dayofweek] for d in real.index], index=real.index),
        "Tipo de dia": pd.Series([_tipo_do_dia(d, especiais) for d in real.index], index=real.index),
        "Movimento do dia": quartil.astype(str),
    }
    saida = []
    for grupo, rotulos in grupos.items():
        ordem = DIAS if grupo == "Dia da semana" else list(dict.fromkeys(rotulos))
        if grupo == "Movimento do dia":
            ordem = ["Dias mais calmos", "Abaixo do comum", "Acima do comum", "Dias mais movimentados"]
        for nome in ordem:
            filtro = rotulos == nome
            if not filtro.any():
                continue
            m = metricas(real[filtro], previsto[filtro])
            saida.append({"grupo": grupo, "nome": nome, "dias": m["dias"], "erro": m["erro"], "vies": m["vies"]})
    return saida


def avaliar(total, teste, antecedencia=ANTECEDENCIA):
    """Tudo o que o painel mostra sobre a qualidade do modelo, a partir de dias que ele não viu.
    `teste` é a previsão de cada dia feita só com o passado: uma série por data, ou um dicionário "AAAA-MM-DD" -> previsto."""
    if isinstance(teste, dict):
        teste = pd.Series(list(teste.values()), index=pd.to_datetime(list(teste)))
    teste = teste.sort_index()
    real = total[teste.index]
    modelo = metricas(real, teste)
    comparacao = [{"nome": nome, **metricas(real, p.reindex(real.index))}
                  for nome, p in referencias(total, real.index, antecedencia).items()]
    melhor = min(comparacao, key=lambda r: r["erro"])
    return {
        "periodo": [str(teste.index[0].date()), str(teste.index[-1].date())],
        "modelo": modelo,
        "referencias": comparacao,
        "melhorReferencia": melhor["nome"],
        "ganhoPct": round(100 * (1 - modelo["erro"] / melhor["erro"])) if melhor["erro"] else 0,
        "calibracao": calibracao(real, teste),
        "segmentos": por_segmento(real, teste),
    }
