"""Total de ocorrências do estado por dia, com o clima. Regressão Ridge."""
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.linear_model import RidgeCV

from conferencia import nivel_de_construcao
from datas import comemorativas, emendas
from previsao import feriados

# A previsão registrada de um dia sai na véspera, sem o dia anterior completo.
ANTECEDENCIA_TESTE = 2
# O volume muda de patamar ao longo do ano: o erro das últimas semanas corrige a previsão. Média móvel exponencial
# (nível local, o que um filtro de Kalman de nível faz em regime): cada dia pesa 5% menos que o seguinte, meia-vida de uns 14 dias.
# Testada em dois anos de dias que o modelo não viu: melhor que a média simples de 28 dias e que janelas de 14 ou 56.
ALFA_VIES = 0.05
# O padrão muda devagar (o dia da semana pesa diferente de um ano para outro): o passado vale menos a cada ano.
# Testado em dois anos de dias que o modelo não viu: erro de 25,7 para 25,1 por dia, nos dois anos.
MEIA_VIDA_DIAS = 365
# v1 tratava todo o histórico igual; v2 dá mais peso ao recente; v3 faz a média do Ridge com um modelo de árvores
# (25,98 → 23,97 por dia em 365 dias que o modelo não viu). v4 soma a temperatura mínima e a amplitude térmica, o
# calendário (dia do mês, mês, semana do ano, dias para o Natal), a correção do erro por média exponencial e árvores
# mais rasas: em 730 dias não vistos, 23,43 → 22,71 por dia (−3,1%), nos dois anos (22,66→22,10 e 24,20→23,31).
VERSAO_MODELO = "diario-ridge-arvores-v4"

# Botões de experimento (os valores abaixo reproduzem o v4 exatamente). `experimentos.py "NOME=valor"` troca um por vez.
PESO_LINEAR = 0.5          # quanto o Ridge pesa na média com as árvores
ARV_PROF = 2               # profundidade das árvores
ARV_ITER = 300
ARV_LR = 0.05
ARV_FOLHA = 20
ARV_PERDA = "poisson"
ARV_SEMENTES = 1           # mais de 1: média de várias árvores com sorteio de variáveis (bagging)
EXTRAS = ()                # variáveis extras, pelo nome (veja _extras)
# Variáveis que entraram só para um tipo de ocorrência. Incêndio: dias seguidos sem chuva (estudo de 31/12/2026: erro 3,2% menor
# na escolha (2,2 erros-padrão), 3,8% em anos antigos (3,6) e 5,4% no período congelado (2,3), aberto uma vez).
EXTRAS_POR_GRUPO = {"Incêndio": ("seco",)}
TERCEIRO = None            # terceiro modelo na média: "rf", "et" ou "glm"
PESO_TERCEIRO = 1 / 3


def pesos_recentes(n):
    """Peso de cada dia do treino, do mais antigo ao mais novo: o último vale 1 e cada ano para trás vale metade."""
    return 0.5 ** ((n - 1 - np.arange(n)) / MEIA_VIDA_DIAS)


def vies_recente(real, previsto):
    return float((real - previsto).ewm(alpha=ALFA_VIES).mean().iloc[-1])


DIAS = ["segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado", "domingo"]
# Nível recente do movimento: explica o ponto de partida, não o que há de especial no dia.
RECENTES = {"media_semanas", "ultimo", "ultimos7", "ultimos28", "ultimos3", "ultimos14", "desvio28", "tendencia", "ano_passado"}


def _numero(v, casas=0):
    return f"{v:.{casas}f}".replace(".", ",")


def _fator(coluna, valor, dia):
    """(nome, detalhe, nível recente) de uma variável, com o valor que a explica."""
    if coluna.startswith("semana") and coluna[6:].isdigit():
        return "Dia da semana", DIAS[dia.dayofweek], False
    nomes = {
        "chuva": ("Chuva prevista", f"{_numero(valor, 1)} mm"),
        "chuva_ontem": ("Chuva do dia anterior", f"{_numero(valor, 1)} mm"),
        "temperatura": ("Temperatura máxima", f"{_numero(valor)} °C"),
        "rajada": ("Rajadas de vento", f"{_numero(valor)} km/h"),
        "feriado": ("Feriado", "sim" if valor else "não"),
        "vespera": ("Véspera de feriado", "sim" if valor else "não"),
        "pos": ("Dia depois de feriado", "sim" if valor else "não"),
        "emenda": ("Emenda de feriado", "sim" if valor else "não"),
        "comemorativa": ("Data comemorativa", "sim" if valor else "não"),
        "pagamento": ("Início do mês (pagamentos)", "sim" if valor else "não"),
        "temperatura_min": ("Temperatura mínima", f"{_numero(valor)} °C"),
        "amplitude": ("Amplitude térmica", f"{_numero(valor)} °C"),
        "dia_mes": ("Dia do mês", f"dia {_numero(valor)}"),
        "mes": ("Época do ano", f"mês {_numero(valor)}"),
        "semana_ano": ("Época do ano", f"semana {_numero(valor)}"),
        "dias_natal": ("Fim de ano", f"{_numero(valor)} dias do Natal"),
        "fim_de_ano": ("Fim de ano", "sim" if valor else "não"),
        "media_semanas": ("Mesmo dia da semana nas últimas semanas", f"{_numero(valor)} por dia"),
        "ultimo": ("Dia mais recente conhecido", f"{_numero(valor)} por dia"),
        "ultimos7": ("Média dos últimos 7 dias", f"{_numero(valor)} por dia"),
        "ultimos28": ("Média dos últimos 28 dias", f"{_numero(valor)} por dia"),
        "ultimos3": ("Média dos últimos 3 dias", f"{_numero(valor)} por dia"),
        "ultimos14": ("Média dos últimos 14 dias", f"{_numero(valor)} por dia"),
        "desvio28": ("Oscilação dos últimos 28 dias", f"{_numero(valor)} por dia"),
        "tendencia": ("Tendência recente", f"{_numero(valor)} por dia"),
        "ano_passado": ("Mesmo dia da semana um ano atrás", f"{_numero(valor)} por dia"),
        "seco": ("Dias seguidos sem chuva", f"{_numero(valor)} dias"),
        "chuva3": ("Chuva dos 3 dias anteriores", f"{_numero(valor, 1)} mm"),
        "chuva7": ("Chuva dos 7 dias anteriores", f"{_numero(valor, 1)} mm"),
        "chuva14": ("Chuva dos 14 dias anteriores", f"{_numero(valor, 1)} mm"),
        "chuva30": ("Chuva dos 30 dias anteriores", f"{_numero(valor, 1)} mm"),
        "tmax7": ("Máxima média dos 7 dias anteriores", f"{_numero(valor)} °C"),
        "dtemp": ("Mudança de temperatura", f"{_numero(valor)} °C"),
        "luz": ("Horas de luz do dia", f"{_numero(valor, 1)} h"),
    }
    nome, detalhe = nomes[coluna]
    return nome, detalhe, coluna in RECENTES


def _variaveis(total, clima, h, datas=True, extras=None):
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
    # Calendário: o que muda ao longo do mês e do ano além dos feriados.
    x["dia_mes"] = dias.day.astype(float)
    x["mes"] = dias.month.astype(float)
    x["semana_ano"] = dias.isocalendar().week.astype(float).to_numpy()
    natais = pd.to_datetime([f"{a}-12-25" for a in range(dias[0].year, dias[-1].year + 2)])
    x["dias_natal"] = np.minimum([min(abs((d - n).days) for n in natais) for d in dias], 30).astype(float)
    x["fim_de_ano"] = ((dias.month == 12) & (dias.day >= 18) | (dias.month == 1) & (dias.day <= 6)).astype(float)
    tempo = clima.reindex(dias)
    for coluna in tempo:
        x[coluna] = tempo[coluna]
    if "temperatura_min" in tempo:
        x["amplitude"] = tempo["temperatura"] - tempo["temperatura_min"]
    x["chuva_ontem"] = clima.chuva.shift(1).reindex(dias)
    _extras(x, total, clima, dias, h, EXTRAS if extras is None else extras)
    return x


def _extras(x, total, clima, dias, h, extras=()):
    """Variáveis em teste. Todas respondem: eu saberia isso na véspera? (`total` só com shift de h dias ou mais)."""
    base = total.shift(h)
    for nome in extras:
        if nome == "ultimos3":
            x[nome] = base.rolling(3).mean()
        elif nome == "ultimos14":
            x[nome] = base.rolling(14).mean()
        elif nome == "desvio28":
            x[nome] = base.rolling(28).std()
        elif nome == "tendencia":
            x[nome] = base.rolling(7).mean() - base.rolling(28).mean()
        elif nome == "ano_passado":
            # o mesmo dia da semana, um ano (52 semanas) atrás, com os 3 dias de cada lado: tudo bem antes do dia previsto
            x[nome] = pd.concat([total.shift(364 + k) for k in range(-3, 4)], axis=1).mean(axis=1)
        elif nome == "seco":
            seco = (clima.chuva.shift(1) < 1.0).astype(float)  # chuva de ontem para trás
            x[nome] = seco.groupby((seco == 0).cumsum()).cumsum().reindex(dias)
        elif nome == "chuva3":
            x[nome] = clima.chuva.shift(1).rolling(3).sum().reindex(dias)
        elif nome == "chuva7":
            x[nome] = clima.chuva.shift(1).rolling(7).sum().reindex(dias)
        elif nome == "chuva14":
            x[nome] = clima.chuva.shift(1).rolling(14).sum().reindex(dias)
        elif nome == "chuva30":
            x[nome] = clima.chuva.shift(1).rolling(30).sum().reindex(dias)
        elif nome == "tmax7":
            x[nome] = clima.temperatura.shift(1).rolling(7).mean().reindex(dias)
        elif nome == "dtemp":
            x[nome] = (clima.temperatura - clima.temperatura.shift(1)).reindex(dias)
        elif nome == "luz":
            dia_do_ano = dias.dayofyear.to_numpy()
            declinacao = 0.409 * np.sin(2 * np.pi * (dia_do_ano - 81) / 365)
            latitude = np.radians(-25.0)
            x[nome] = 24 / np.pi * np.arccos(np.clip(-np.tan(latitude) * np.tan(declinacao), -1, 1))
        else:
            raise KeyError(nome)


def _prever(x, total, treino, alvo):
    """Aprende o desvio em relação à média das semanas e soma a correção recente."""
    a, b = x.loc[treino], x.loc[alvo]
    escala = a.std().replace(0, 1)
    media = a.mean()
    base = a.media_semanas
    modelo = RidgeCV(alphas=np.logspace(-2, 3, 20)).fit((a - media) / escala, total[treino] - base, sample_weight=pesos_recentes(len(a)))
    ajustado = base + modelo.predict((a - media) / escala)
    vies = vies_recente(total[treino], ajustado)
    z = (b - media) / escala
    linear = b.media_semanas.to_numpy() + modelo.predict(z) + vies
    # Segundo modelo: árvores com perda de Poisson, que acham interações sozinhas (calor e fim de semana, por exemplo).
    # Também leva a correção do erro recente. O total é a média dos dois.
    ajustadas, previstas = [], []
    for semente in range(ARV_SEMENTES):
        extra = {"max_features": 0.7} if ARV_SEMENTES > 1 else {}
        arvores = HistGradientBoostingRegressor(loss=ARV_PERDA, max_iter=ARV_ITER, learning_rate=ARV_LR, max_depth=ARV_PROF,
                                                min_samples_leaf=ARV_FOLHA, l2_regularization=1.0, random_state=semente, **extra)
        arvores.fit(a, total[treino], sample_weight=pesos_recentes(len(a)))
        ajustadas.append(arvores.predict(a))
        previstas.append(arvores.predict(b))
    com_arvores = np.mean(previstas, axis=0) + vies_recente(total[treino], pd.Series(np.mean(ajustadas, axis=0), index=a.index))
    previsto = PESO_LINEAR * linear + (1 - PESO_LINEAR) * com_arvores
    if TERCEIRO:
        previsto = (1 - PESO_TERCEIRO) * previsto + PESO_TERCEIRO * _terceiro(a, b, total[treino])

    # Contribuição de cada fator em relação a um dia médio. Num modelo linear ela é exatamente o valor SHAP:
    # coeficiente x (valor - média). Base + soma dos fatores = previsão.
    efeitos = z * modelo.coef_
    base_media = float(base.mean() + modelo.intercept_)
    detalhe = []
    for i in range(len(b)):
        dia = pd.Timestamp(alvo[i])
        fatores = {}
        for coluna in b.columns:
            efeito = float(efeitos.iloc[i][coluna])
            if coluna == "media_semanas":
                efeito += float(b.media_semanas.iloc[i] - base.mean())  # o ponto de partida também é dessa variável
            nome, texto, recente = _fator(coluna, float(b[coluna].iloc[i]), dia)
            antigo = fatores.get(nome)
            fatores[nome] = {"nome": nome, "efeito": (antigo["efeito"] if antigo else 0.0) + efeito, "detalhe": texto, "nivel": recente}
        # O Ridge explica cada fator; o que a média com as árvores soma ou tira aparece à parte, para a conta fechar.
        fatores["Segundo modelo (árvores)"] = {"nome": "Segundo modelo (árvores)", "efeito": float(previsto[i] - linear[i]),
                                              "detalhe": "interações que o modelo linear não vê", "nivel": True}
        fatores["Correção do erro recente"] = {"nome": "Correção do erro recente", "efeito": vies,
                                               "detalhe": f"{_numero(vies, 1)} por dia (média dos últimos dias, os mais recentes pesam mais)", "nivel": True}
        detalhe.append({
            "base": round(base_media, 1), "total": round(float(previsto[i]), 1), "tipico": round(float(b.media_semanas.iloc[i]), 1),
            "fatores": sorted(({**f, "efeito": round(f["efeito"], 1)} for f in fatores.values() if abs(f["efeito"]) >= 0.05),
                              key=lambda f: -abs(f["efeito"])),
        })
    return previsto, detalhe


def _terceiro(a, b, y):
    """Um modelo de outra família, para a média errar de outro jeito. Leva a mesma correção do erro recente."""
    from sklearn.ensemble import ExtraTreesRegressor, RandomForestRegressor
    from sklearn.linear_model import PoissonRegressor
    w = pesos_recentes(len(a))
    if TERCEIRO == "glm":
        escala, media = a.std().replace(0, 1), a.mean()
        m = PoissonRegressor(alpha=1e-2, max_iter=1000).fit((a - media) / escala, y, sample_weight=w)
        ajust, pred = m.predict((a - media) / escala), m.predict((b - media) / escala)
    else:
        classe = RandomForestRegressor if TERCEIRO == "rf" else ExtraTreesRegressor
        m = classe(n_estimators=300, min_samples_leaf=5, max_features=0.5, random_state=0, n_jobs=-1).fit(a, y, sample_weight=w)
        ajust, pred = m.predict(a), m.predict(b)
    return pred + vies_recente(y, pd.Series(ajust, index=a.index))


def nivel_do_alerta(pct):
    """Peso do alerta pelo tamanho do desvio: atenção (10 a 15%), alto (15 a 25%) e crítico (25% ou mais)."""
    return "critico" if abs(pct) >= 25 else "alto" if abs(pct) >= 15 else "atencao"


def alertas(explicacao, limite_pct=10):
    """Dias previstos bem acima ou abaixo do normal para o mesmo dia da semana, com os motivos."""
    avisos = []
    for dia, e in explicacao.items():
        pct = round(100 * (e["total"] / e["tipico"] - 1))
        if abs(pct) >= limite_pct:
            motivos = [f for f in e["fatores"] if not f.get("nivel")][:3]
            avisos.append({"dia": dia, "pct": pct, "nivel": nivel_do_alerta(pct), "fatores": motivos})
    return avisos


def intervalos(total, teste, adiante, nivel=0.8):
    """Faixa em que o total do dia deve cair, a partir de quanto o modelo errou nos dias de teste (em %).
    O teste olha um dia à frente; para dias mais distantes a faixa abre com a raiz do horizonte."""
    razao = np.array([total[d] / v - 1 for d, v in teste.items() if v > 0])
    cauda = (1 - nivel_de_construcao(nivel)) / 2
    baixo, alto = np.quantile(razao, [cauda, 1 - cauda])
    baixo, alto = min(baixo, -0.01), max(alto, 0.01)  # nunca uma faixa de largura zero
    saida = {}
    for h, (dia, v) in enumerate(adiante.items(), start=1):
        abre = np.sqrt(h)
        saida[dia.strftime("%Y-%m-%d")] = [round(max(0.0, v * (1 + baixo * abre)), 1), round(v * (1 + alto * abre), 1)]
    return saida


def _explicar_passado(total, clima, na_vespera, x, treino, bloco, previstos, detalhe, depois_de):
    """Por que o modelo previu aquele número para um dia que já passou e quanto o tempo pesou na diferença.

    Só explicação: a previsão do dia continua feita com o tempo que se previa na véspera. O tempo que de fato fez entra
    apenas aqui, numa segunda conta ("e se o tempo previsto fosse o real?"), para medir o quanto ele explica."""
    com_tempo_real = _prever(pd.concat([x.loc[treino], x.loc[bloco]]), total, treino, bloco)[0]
    saida = {}
    for j, dia in enumerate(bloco):
        if dia <= depois_de:
            continue
        tempo = {c: {"previsto": round(float(na_vespera.loc[dia, c]), 1), "real": round(float(clima.loc[dia, c]), 1)}
                 for c in ("chuva", "temperatura", "rajada") if c in clima and c in na_vespera}
        saida[str(dia.date())] = {
            "previsto": round(float(previstos[j]), 1), "comTempoReal": round(float(com_tempo_real[j]), 1),
            "efeitoTempo": round(float(com_tempo_real[j] - previstos[j]), 1), "tempo": tempo,
            "tipico": detalhe[j]["tipico"], "fatores": [f for f in detalhe[j]["fatores"] if not f["nivel"]][:5],
        }
    return saida


def prever_diario(total, clima, previsto_na_vespera, dias_teste=60, explicar=0, extras=None):
    futuro = pd.date_range(total.index[-1] + pd.Timedelta(days=1), periods=7)
    serie = total.reindex(total.index.append(futuro))

    # Teste: cada semana é prevista só com o passado e com o clima que se previa na véspera.
    x = _variaveis(serie, clima, ANTECEDENCIA_TESTE, extras=extras).loc[total.index].dropna()
    na_vespera = clima.copy()
    na_vespera.update(previsto_na_vespera)
    previsto = _variaveis(serie, na_vespera, ANTECEDENCIA_TESTE, extras=extras).loc[x.index]
    dias = x.index[-dias_teste:]
    teste, passado = {}, {}
    for i in range(0, len(dias), 7):
        bloco = dias[i:i + 7]
        treino = x.index[x.index <= bloco[0] - pd.Timedelta(days=ANTECEDENCIA_TESTE)]
        junto = pd.concat([x.loc[treino], previsto.loc[bloco]])
        previstos, detalhe = _prever(junto, total, treino, bloco)
        teste.update(zip(bloco, previstos))
        if explicar and bloco[-1] > dias[-1] - pd.Timedelta(days=explicar):
            passado.update(_explicar_passado(total, clima, na_vespera, x, treino, bloco, previstos, detalhe, dias[-1] - pd.Timedelta(days=explicar)))

    adiante, explicacao = {}, {}
    for h, dia in enumerate(futuro, start=1):
        tudo = _variaveis(serie, clima, h, extras=extras)
        treino = tudo.loc[total.index].dropna().index
        alvo = tudo.loc[[dia]].ffill(axis=0).fillna(tudo.loc[treino].mean())
        previsto, detalhe = _prever(pd.concat([tudo.loc[treino], alvo]), total, treino, [dia])
        adiante[dia] = float(previsto[0])
        explicacao[dia] = detalhe[0]

    texto = lambda d: {k.strftime("%Y-%m-%d"): round(float(v), 1) for k, v in d.items()}
    erro = float(np.mean([abs(total[d] - v) for d, v in teste.items()]))
    explicacao = {d.strftime("%Y-%m-%d"): e for d, e in explicacao.items()}
    saida = {"futuro": texto(adiante), "teste": texto(teste), "erro": round(erro, 1), "explicacao": explicacao,
             "intervalos": intervalos(total, teste, adiante)}
    if explicar:
        saida["passado"] = passado
    return saida


def ajustar(previsao, totais):
    """Reparte o total diário entre regiões e horas, na proporção do modelo por hora."""
    estado = {d["dia"]: d["total"] for d in previsao["regioes"]["PARANA"]}
    for dias in previsao["regioes"].values():
        for d in dias:
            if d["dia"] in totais and estado.get(d["dia"]):
                fator = totais[d["dia"]] / estado[d["dia"]]
                d["total"] = round(d["total"] * fator, 1)
                d["horas"] = [round(h * fator, 2) for h in d["horas"]]
    # A explicação por hora acompanha o ajuste: tudo é multiplicado pelo mesmo fator.
    for regiao, dias in ((previsao.get("horas") or {}).get("regioes") or {}).items():
        for dia, e in dias.items():
            if dia in totais and estado.get(dia):
                fator = totais[dia] / estado[dia]
                e["base"] = [round(v * fator, 3) for v in e["base"]]
                e["efeitos"] = [[round(v * fator, 3) for v in linha] for linha in e["efeitos"]]


def prever_grupos(dados, clima, previsto_na_vespera, minimo=1000):
    """O mesmo modelo diário, para cada tipo de ocorrência com volume suficiente."""
    saida = {}
    for grupo, linhas in dados.groupby("grupo"):
        if len(linhas) < minimo:
            continue
        total = pd.to_datetime(linhas.dia).value_counts().sort_index()
        inicio = pd.to_datetime(dados.dia).min()
        total = total.reindex(pd.date_range(inicio, total.index.max()), fill_value=0).astype(float)
        r = prever_diario(total, clima, previsto_na_vespera, extras=EXTRAS_POR_GRUPO.get(grupo))
        saida[grupo] = {"futuro": r["futuro"], "erro": r["erro"], "media": round(float(total.iloc[-28:].mean()), 1)}
    return saida
