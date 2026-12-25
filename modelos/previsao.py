"""Previsão de ocorrências por região, dia e hora."""
from datetime import date, timedelta

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.linear_model import PoissonRegressor
from sklearn.metrics import mean_poisson_deviance

from cidades import por_cidade

SEMANAS = 8
HORIZONTE = 7  # todas as variáveis olham pelo menos 7 dias para trás


def pascoa(ano):
    a, b, c = ano % 19, ano // 100, ano % 100
    d, e = b // 4, b % 4
    g = (8 * b + 13) // 25
    h = (19 * a + b - d - g + 15) % 30
    i, k = c // 4, c % 4
    l = (32 + 2 * e + 2 * i - h - k) % 7
    m = (a + 11 * h + 19 * l) // 433
    mes = (h + l - 7 * m + 90) // 25
    return date(ano, mes, (h + l - 7 * m + 33 * mes + 19) % 32)


def feriados(ano):
    """Feriados nacionais, mais carnaval e Corpus Christi."""
    fixos = [(1, 1), (4, 21), (5, 1), (9, 7), (10, 12), (11, 2), (11, 15), (11, 20), (12, 25)]
    domingo = pascoa(ano)
    moveis = [domingo + timedelta(days=n) for n in (-48, -47, -2, 60)]
    return {date(ano, m, d) for m, d in fixos} | set(moveis)


def grade(dados, cidades, adiante=0):
    """Uma linha por região, dia e hora, inclusive onde não houve nada."""
    dias = pd.to_datetime(dados.dia)
    regiao = dados.municipio.where(dados.municipio.isin(cidades), "DEMAIS")
    contagem = dados.assign(dia=dias, regiao=regiao).groupby(["regiao", "hora", "dia"]).size()

    regioes = [*cidades] + (["DEMAIS"] if (regiao == "DEMAIS").any() else [])
    calendario = pd.date_range(dias.min(), dias.max() + pd.Timedelta(days=adiante))
    indice = pd.MultiIndex.from_product([regioes, range(24), calendario], names=["regiao", "hora", "dia"])
    t = contagem.reindex(indice, fill_value=0).rename("total").astype(float).reset_index()
    t.loc[t.dia > dias.max(), "total"] = np.nan

    serie = t.groupby(["regiao", "hora"]).total
    semanas = pd.concat([serie.shift(7 * k) for k in range(1, SEMANAS + 1)], axis=1)
    t["semana_anterior"] = semanas.iloc[:, 0]
    t["media_semana"] = semanas.mean(axis=1)
    diario = t.groupby(["regiao", "dia"]).total.sum(min_count=1)
    recente = diario.groupby("regiao").transform(lambda s: s.shift(HORIZONTE).rolling(28, min_periods=7).mean()) / 24
    t["media_28d"] = t.set_index(["regiao", "dia"]).index.map(recente)

    especiais = set().union(*(feriados(a) for a in range(calendario[0].year, calendario[-1].year + 2)))
    t["dia_semana"] = t.dia.dt.dayofweek
    t["mes"] = t.dia.dt.month
    t["feriado"] = t.dia.dt.date.isin(especiais).astype(int)
    t["vespera"] = (t.dia + pd.Timedelta(days=1)).dt.date.isin(especiais).astype(int)
    t["codigo"] = t.regiao.map({nome: i for i, nome in enumerate(regioes)})
    t = t.join(_calendario(calendario), on="dia")
    return t


def _calendario(calendario):
    """Variáveis que dependem só da data (nunca do que aconteceu): emenda, data comemorativa e a distância,
    até 7 dias, do próximo e do último feriado."""
    from datas import comemorativas, emendas  # aqui para não circular: datas importa `feriados` deste arquivo

    anos = range(calendario[0].year - 1, calendario[-1].year + 2)
    feriado = pd.DatetimeIndex(sorted(pd.to_datetime(list(set().union(*(feriados(a) for a in anos))))))
    emenda = set(pd.to_datetime(list(set().union(*(emendas(a) for a in anos)))))
    comemorativa = set(pd.to_datetime(list(set().union(*(comemorativas(a) for a in anos)))))

    def ate(dia):
        proximos = feriado[feriado >= dia]
        return min(7, (proximos[0] - dia).days) if len(proximos) else 7

    def desde(dia):
        passados = feriado[feriado <= dia]
        return min(7, (dia - passados[-1]).days) if len(passados) else 7

    return pd.DataFrame({
        "emenda": [int(d in emenda) for d in calendario],
        "comemorativa": [int(d in comemorativa) for d in calendario],
        "dias_ate_feriado": [float(ate(d)) for d in calendario],
        "dias_desde_feriado": [float(desde(d)) for d in calendario],
    }, index=calendario)


NUMERICAS = ["media_semana", "semana_anterior", "media_28d", "feriado", "vespera", "emenda", "comemorativa", "dias_ate_feriado", "dias_desde_feriado"]
CATEGORIAS = ["codigo", "hora", "dia_semana", "mes"]


def media(treino):
    return lambda alvo: alvo.media_semana.to_numpy()


def poisson(treino):
    def matriz(t):
        partes = [np.log(t[c].to_numpy() + 0.05) for c in ("media_semana", "media_28d")]
        partes += [t.feriado.to_numpy(), t.vespera.to_numpy()]
        for coluna, tamanho in (("codigo", int(treino.codigo.max()) + 1), ("hora", 24), ("dia_semana", 7)):
            partes += list(np.eye(tamanho)[t[coluna].to_numpy()].T)
        return np.column_stack(partes)

    modelo = PoissonRegressor(alpha=1e-4, max_iter=500).fit(matriz(treino), treino.total)
    return lambda alvo: modelo.predict(matriz(alvo))


def boosting(treino):
    colunas = CATEGORIAS + NUMERICAS
    modelo = HistGradientBoostingRegressor(
        loss="poisson", learning_rate=0.05, max_iter=300, min_samples_leaf=100,
        categorical_features=[True] * len(CATEGORIAS) + [False] * len(NUMERICAS), random_state=0,
    )
    modelo.fit(treino[colunas], treino.total)
    return lambda alvo: modelo.predict(alvo[colunas])


def corrigido(treino):
    """Poisson ajustado pelo quanto errou o total nas últimas quatro semanas já conhecidas."""
    return lambda alvo: _corrigido(treino, alvo)


def _corrigido(treino, alvo):
    recentes = treino[treino.dia > treino.dia.max() - pd.Timedelta(days=35)]
    todos = pd.concat([recentes, alvo])
    previsto = poisson(treino)(todos)
    diario = todos.assign(previsto=previsto).dropna(subset=["total"]).groupby("dia")[["total", "previsto"]].sum()

    def fator(dia):
        # Só o que já se sabia uma semana antes: a previsão olha sete dias à frente.
        janela = diario[(diario.index > dia - pd.Timedelta(days=35)) & (diario.index <= dia - pd.Timedelta(days=HORIZONTE))]
        return janela.total.sum() / janela.previsto.sum() if len(janela) else 1.0

    fatores = {dia: fator(dia) for dia in alvo.dia.unique()}
    return previsto[len(recentes):] * alvo.dia.map(fatores).to_numpy()


MODELOS = [("Média das 8 semanas", media), ("Regressão de Poisson", poisson), ("Gradient boosting", boosting),
           ("Poisson com correção de erros", corrigido)]


def recorte_continuo(dados):
    """Só o trecho depois do último dia sem nenhum registro: um buraco é falta de coleta, não calmaria."""
    dias = pd.to_datetime(pd.Series(sorted(dados.dia.unique())))
    falta = dias.diff() > pd.Timedelta(days=1)
    if not falta.any():
        return dados
    inicio = dias[falta[falta].index[-1]].date()
    return dados[dados.dia >= inicio]


COLUNAS = CATEGORIAS + NUMERICAS
INTEIRAS = {c: int for c in ("codigo", "hora", "dia_semana", "mes")}


def explicar_horas(predizer, conhecido, futuro, fundo=60, avaliacoes=57):
    """Valores SHAP de cada fator, para cada região, dia e hora prevista.

    O fundo de cada região são horas recentes dela mesma: o efeito de um fator é o quanto ele afasta aquela hora
    de uma hora normal da própria cidade. A base mais os efeitos fecham com a previsão da hora."""
    import shap

    def funcao(matriz):
        tabela = pd.DataFrame(matriz, columns=COLUNAS).astype(INTEIRAS)
        return np.asarray(predizer(tabela), dtype=float)

    regioes = {}
    for regiao, alvo in futuro.groupby("regiao"):
        passado = conhecido[conhecido.regiao == regiao].tail(24 * 56)
        referencia = passado[COLUNAS].sample(min(fundo, len(passado)), random_state=0).to_numpy(float)
        explicador = shap.Explainer(funcao, shap.maskers.Independent(referencia, max_samples=fundo), algorithm="permutation")
        alvo = alvo.sort_values(["dia", "hora"])
        valores = explicador(alvo[COLUNAS].to_numpy(float), max_evals=avaliacoes, silent=True)
        efeitos = np.round(valores.values, 3)
        base = np.round(valores.base_values, 3)
        numericas = alvo[["media_semana", "semana_anterior", "media_28d"]].to_numpy(float).round(2)
        dias = {}
        for dia in alvo.dia.drop_duplicates():
            linhas = np.where((alvo.dia == dia).to_numpy())[0]
            dias[dia.strftime("%Y-%m-%d")] = {
                "base": base[linhas].tolist(), "efeitos": efeitos[linhas].tolist(), "valores": numericas[linhas].tolist(),
            }
        regioes[regiao] = dias

    # O estado é a soma das regiões, hora a hora.
    estado = {}
    for dia in next(iter(regioes.values())):
        partes = [r[dia] for r in regioes.values()]
        estado[dia] = {
            "base": np.sum([p["base"] for p in partes], axis=0).round(3).tolist(),
            "efeitos": np.sum([p["efeitos"] for p in partes], axis=0).round(3).tolist(),
            "valores": np.sum([p["valores"] for p in partes], axis=0).round(2).tolist(),
        }
    return {"colunas": COLUNAS, "regioes": {"PARANA": estado, **regioes}}


def prever(dados, cidades=50, dias_teste=60):
    nomes = list(dados.municipio.value_counts().head(cidades).index)
    t = grade(dados, nomes, adiante=HORIZONTE)
    # As primeiras semanas não têm passado suficiente.
    conhecido = t[t.total.notna() & (t.dia >= t.dia.min() + pd.Timedelta(days=7 * SEMANAS))]
    corte = conhecido.dia.max() - pd.Timedelta(days=dias_teste)
    treino, teste = conhecido[conhecido.dia <= corte], conhecido[conhecido.dia > corte]

    resultados, diarios, previstos = [], {}, {}
    for nome, modelo in MODELOS:
        previsto = np.clip(modelo(treino)(teste), 1e-6, None)
        previstos[nome] = previsto
        por_dia = teste.assign(previsto=previsto).groupby("dia")[["total", "previsto"]].sum()
        diarios[nome] = por_dia.previsto
        resultados.append({
            "nome": nome,
            "erroHora": round(float(np.abs(teste.total - previsto).mean()), 3),
            "desvio": round(float(mean_poisson_deviance(teste.total, previsto)), 4),
            "erroDiaEstado": round(float((por_dia.total - por_dia.previsto).abs().mean()), 1),
        })
    escolhido = min(resultados, key=lambda r: r["desvio"])["nome"]

    futuro = t[t.total.isna()].copy()
    predizer = dict(MODELOS)[escolhido](conhecido)
    futuro["previsto"] = np.clip(predizer(futuro), 0, None)

    def dias_de(linhas):
        tabela = linhas.pivot_table(index="dia", columns="hora", values="previsto", aggfunc="sum")
        return [{"dia": d.strftime("%Y-%m-%d"), "total": round(float(v.sum()), 1), "horas": [round(float(x), 2) for x in v]}
                for d, v in tabela.iterrows()]

    horas = explicar_horas(predizer, conhecido, futuro) if escolhido != "Poisson com correção de erros" else None

    resumo, simuladas_cidades = por_cidade(teste.assign(previsto=previstos[escolhido], simples=teste.media_semana)[["regiao", "dia", "hora", "total", "previsto", "simples"]])

    return {
        "horas": horas,
        "cidades": {"periodo": [teste.dia.min().strftime("%Y-%m-%d"), teste.dia.max().strftime("%Y-%m-%d")], "resumo": resumo},
        "simuladasCidades": simuladas_cidades,
        "teste": [teste.dia.min().strftime("%Y-%m-%d"), teste.dia.max().strftime("%Y-%m-%d")],
        "modelos": resultados,
        "escolhido": escolhido,
        "simuladas": [(d.strftime("%Y-%m-%d"), round(float(v), 1)) for d, v in diarios[escolhido].items()],
        "regioes": {"PARANA": dias_de(futuro), **{r: dias_de(g) for r, g in futuro.groupby("regiao")}},
    }
