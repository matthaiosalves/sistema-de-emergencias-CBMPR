"""Total de ocorrências do estado por dia, com o clima. Regressão Ridge."""
import numpy as np
import pandas as pd
from sklearn.linear_model import RidgeCV

from previsao import feriados

# A previsão registrada de um dia sai na véspera, sem o dia anterior completo.
ANTECEDENCIA_TESTE = 2
# O volume muda de patamar ao longo do ano: o erro das últimas semanas corrige a previsão.
JANELA_VIES = 28


def vies_recente(real, previsto):
    return float((real - previsto).iloc[-JANELA_VIES:].mean())


def _variaveis(total, clima, h):
    """h: quantos dias separam o último dado conhecido do dia previsto."""
    dias = total.index
    base = total.shift(h)
    x = pd.DataFrame(index=dias)
    semanas = [total.shift(7 * k) for k in range(max(1, -(-h // 7)), 9)]
    x["media_semanas"] = pd.concat(semanas, axis=1).mean(axis=1)
    x["ultimo"] = base
    x["ultimos7"] = base.rolling(7).mean()
    x["ultimos28"] = base.rolling(28).mean()
    for i in range(7):
        x[f"semana{i}"] = (dias.dayofweek == i).astype(float)
    especiais = set().union(*(feriados(a) for a in range(dias[0].year, dias[-1].year + 2)))
    um = pd.Timedelta(days=1)
    x["feriado"] = [float(d.date() in especiais) for d in dias]
    x["vespera"] = [float((d + um).date() in especiais) for d in dias]
    x["pos"] = [float((d - um).date() in especiais) for d in dias]
    x["pagamento"] = ((dias.day >= 5) & (dias.day <= 9)).astype(float)
    tempo = clima.reindex(dias)
    for coluna in tempo:
        x[coluna] = tempo[coluna]
    x["chuva_ontem"] = clima.chuva.shift(1).reindex(dias)
    return x


def _prever(x, total, treino, alvo):
    """Aprende o desvio em relação à média das semanas e soma a correção recente."""
    a, b = x.loc[treino], x.loc[alvo]
    escala = a.std().replace(0, 1)
    media = a.mean()
    base = a.media_semanas
    modelo = RidgeCV(alphas=np.logspace(-2, 3, 20)).fit((a - media) / escala, total[treino] - base)
    ajustado = base + modelo.predict((a - media) / escala)
    return b.media_semanas.to_numpy() + modelo.predict((b - media) / escala) + vies_recente(total[treino], ajustado)


def prever_diario(total, clima, previsto_na_vespera, dias_teste=60):
    futuro = pd.date_range(total.index[-1] + pd.Timedelta(days=1), periods=7)
    serie = total.reindex(total.index.append(futuro))

    # Teste: cada semana é prevista só com o passado e com o clima que se previa na véspera.
    x = _variaveis(serie, clima, ANTECEDENCIA_TESTE).loc[total.index].dropna()
    na_vespera = clima.copy()
    na_vespera.update(previsto_na_vespera)
    previsto = _variaveis(serie, na_vespera, ANTECEDENCIA_TESTE).loc[x.index]
    dias = x.index[-dias_teste:]
    teste = {}
    for i in range(0, len(dias), 7):
        bloco = dias[i:i + 7]
        treino = x.index[x.index <= bloco[0] - pd.Timedelta(days=ANTECEDENCIA_TESTE)]
        junto = pd.concat([x.loc[treino], previsto.loc[bloco]])
        teste.update(zip(bloco, _prever(junto, total, treino, bloco)))

    adiante = {}
    for h, dia in enumerate(futuro, start=1):
        tudo = _variaveis(serie, clima, h)
        treino = tudo.loc[total.index].dropna().index
        alvo = tudo.loc[[dia]].ffill(axis=0).fillna(tudo.loc[treino].mean())
        adiante[dia] = float(_prever(pd.concat([tudo.loc[treino], alvo]), total, treino, [dia])[0])

    texto = lambda d: {k.strftime("%Y-%m-%d"): round(float(v), 1) for k, v in d.items()}
    erro = float(np.mean([abs(total[d] - v) for d, v in teste.items()]))
    return {"futuro": texto(adiante), "teste": texto(teste), "erro": round(erro, 1)}


def ajustar(previsao, totais):
    """Reparte o total diário entre regiões e horas, na proporção do modelo por hora."""
    estado = {d["dia"]: d["total"] for d in previsao["regioes"]["PARANA"]}
    for dias in previsao["regioes"].values():
        for d in dias:
            if d["dia"] in totais and estado.get(d["dia"]):
                fator = totais[d["dia"]] / estado[d["dia"]]
                d["total"] = round(d["total"] * fator, 1)
                d["horas"] = [round(h * fator, 2) for h in d["horas"]]
