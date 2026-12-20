"""Total de ocorrências do estado por dia, com o clima. Regressão Ridge."""
import numpy as np
import pandas as pd
from sklearn.linear_model import RidgeCV

from datas import comemorativas, emendas
from previsao import feriados

# A previsão registrada de um dia sai na véspera, sem o dia anterior completo.
ANTECEDENCIA_TESTE = 2
# O volume muda de patamar ao longo do ano: o erro das últimas semanas corrige a previsão.
JANELA_VIES = 28


def vies_recente(real, previsto):
    return float((real - previsto).iloc[-JANELA_VIES:].mean())


def _grupo(coluna):
    """Nome, em português, do fator a que a variável pertence."""
    if coluna in ("chuva", "chuva_ontem"):
        return "Chuva"
    if coluna == "temperatura":
        return "Temperatura"
    if coluna == "rajada":
        return "Vento"
    if coluna.startswith("semana") and coluna != "semana_atual":
        return "Dia da semana"
    if coluna in ("feriado", "vespera", "pos", "emenda"):
        return "Feriado e emendas"
    if coluna == "comemorativa":
        return "Data comemorativa"
    if coluna == "pagamento":
        return "Início do mês (pagamentos)"
    return "Movimento recente"


def _variaveis(total, clima, h, datas=True):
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
    if datas:
        anos = range(dias[0].year, dias[-1].year + 2)
        comemorativo = set().union(*(comemorativas(a) for a in anos))
        emenda = set().union(*(emendas(a) for a in anos))
        x["comemorativa"] = [float(d.date() in comemorativo) for d in dias]
        x["emenda"] = [float(d.date() in emenda) for d in dias]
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
    vies = vies_recente(total[treino], ajustado)
    z = (b - media) / escala
    previsto = b.media_semanas.to_numpy() + modelo.predict(z) + vies

    # Contribuição de cada fator em relação a um dia médio. Num modelo linear ela é exatamente o valor SHAP:
    # coeficiente x (valor - média). Base + soma dos fatores = previsão.
    efeitos = z * modelo.coef_
    base_media = float(base.mean() + modelo.intercept_)
    detalhe = []
    for i in range(len(b)):
        fatores = {"Movimento recente": float(b.media_semanas.iloc[i] - base.mean()), "Correção do erro recente": vies}
        for coluna in b.columns:
            nome = _grupo(coluna)
            fatores[nome] = fatores.get(nome, 0.0) + float(efeitos.iloc[i][coluna])
        detalhe.append({
            "base": round(base_media, 1), "total": round(float(previsto[i]), 1), "tipico": round(float(b.media_semanas.iloc[i]), 1),
            "fatores": sorted(({"nome": n, "efeito": round(v, 1)} for n, v in fatores.items() if abs(v) >= 0.05),
                              key=lambda f: -abs(f["efeito"])),
        })
    return previsto, detalhe


def nivel_do_alerta(pct):
    """Peso do alerta pelo tamanho do desvio: atenção (10 a 15%), alto (15 a 25%) e crítico (25% ou mais)."""
    return "critico" if abs(pct) >= 25 else "alto" if abs(pct) >= 15 else "atencao"


def alertas(explicacao, limite_pct=10):
    """Dias previstos bem acima ou abaixo do normal para o mesmo dia da semana, com os motivos."""
    avisos = []
    for dia, e in explicacao.items():
        pct = round(100 * (e["total"] / e["tipico"] - 1))
        if abs(pct) >= limite_pct:
            motivos = [f for f in e["fatores"] if f["nome"] != "Movimento recente"][:3]
            avisos.append({"dia": dia, "pct": pct, "nivel": nivel_do_alerta(pct), "fatores": motivos})
    return avisos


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
        teste.update(zip(bloco, _prever(junto, total, treino, bloco)[0]))

    adiante, explicacao = {}, {}
    for h, dia in enumerate(futuro, start=1):
        tudo = _variaveis(serie, clima, h)
        treino = tudo.loc[total.index].dropna().index
        alvo = tudo.loc[[dia]].ffill(axis=0).fillna(tudo.loc[treino].mean())
        previsto, detalhe = _prever(pd.concat([tudo.loc[treino], alvo]), total, treino, [dia])
        adiante[dia] = float(previsto[0])
        explicacao[dia] = detalhe[0]

    texto = lambda d: {k.strftime("%Y-%m-%d"): round(float(v), 1) for k, v in d.items()}
    erro = float(np.mean([abs(total[d] - v) for d, v in teste.items()]))
    explicacao = {d.strftime("%Y-%m-%d"): e for d, e in explicacao.items()}
    return {"futuro": texto(adiante), "teste": texto(teste), "erro": round(erro, 1), "explicacao": explicacao}


def ajustar(previsao, totais):
    """Reparte o total diário entre regiões e horas, na proporção do modelo por hora."""
    estado = {d["dia"]: d["total"] for d in previsao["regioes"]["PARANA"]}
    for dias in previsao["regioes"].values():
        for d in dias:
            if d["dia"] in totais and estado.get(d["dia"]):
                fator = totais[d["dia"]] / estado[d["dia"]]
                d["total"] = round(d["total"] * fator, 1)
                d["horas"] = [round(h * fator, 2) for h in d["horas"]]
