"""Compara as previsões com o que aconteceu."""

# Prever abaixo do que aconteceu é o erro que custa (falta gente); prever um pouco acima só deixa sobra.
# Por isso a tolerância é menor para baixo: acerta quem previu de 10% abaixo até 25% acima do que aconteceu.
# O limite de cima foi medido em 60 dias: de +25% em diante não ganha mais nada (todo o resto do erro é para baixo).
MARGEM_ABAIXO = 0.10
MARGEM_ACIMA = 0.25


# Uma faixa montada só com os erros anteriores é otimista: pedida a 80%, cobriu 77% dos dias (730 dias de teste, em
# qualquer janela de 60 a 365 dias; nas duas metades e nos 90 dias fechados deu 77%, 77% e 78%). Com 3 pontos a mais
# ela cobre 79%, 79% e 80% nesses mesmos trechos.
MARGEM_DA_FAIXA = 0.03


def nivel_de_construcao(nivel):
    """O nível com que a faixa é montada para cobrir `nivel` de verdade."""
    return min(0.99, nivel + MARGEM_DA_FAIXA)


def acertou(previsto, real, minimo=0):
    """`minimo`: diferença que sempre se perdoa, em ocorrências (cidades pequenas)."""
    diferenca = previsto - real
    return bool(-max(MARGEM_ABAIXO * real, minimo) <= diferenca <= max(MARGEM_ACIMA * real, minimo))


def conferir(registradas, simuladas, reais, limite=60, incompletos=None):
    """Listas de (dia, previsto). A registrada antes do dia vale mais que a simulada.

    `incompletos`: {dia: horas seguidas sem registro}. Nesse dia a coleta parou, então não há acerto nem erro a contar."""
    incompletos = incompletos or {}
    previstas = {dia: (total, True) for dia, total in simuladas}
    previstas.update({dia: (total, False) for dia, total in registradas})
    linhas = []
    for dia in sorted(previstas, reverse=True):
        if dia not in reais:
            continue
        previsto, simulada = previstas[dia]
        real = int(reais[dia])
        linha = {
            "dia": dia, "previsto": round(float(previsto), 1), "real": real,
            "diferenca": round(float(previsto) - real, 1),
            "acertou": acertou(previsto, real), "simulada": simulada,
        }
        if dia in incompletos:
            linha.update(acertou=None, incompleto=incompletos[dia])
        linhas.append(linha)
    return linhas[:limite]


MINIMO_DIAS = 7  # com menos que isso uma semana ruim não diz nada
JANELA = 14


def saude(linhas, erro_teste):
    """O erro das últimas semanas contra o erro que o modelo tinha no teste: avisa quando o padrão mudou."""
    linhas = [l for l in linhas if not l.get("incompleto")]  # coleta parada não é erro do modelo
    registradas = [l for l in linhas if not l["simulada"]]
    base = "registradas" if len(registradas) >= MINIMO_DIAS else "todas"
    recentes = (registradas if base == "registradas" else linhas)[:JANELA]  # as linhas vêm do dia mais novo ao mais antigo
    if len(recentes) < MINIMO_DIAS:
        return {"nivel": "ok", "dias": len(recentes), "base": base}
    erro = sum(abs(l["diferenca"]) for l in recentes) / len(recentes)
    acertos = sum(l["acertou"] for l in recentes) / len(recentes)
    razao = erro / erro_teste if erro_teste else 1.0
    nivel = "alerta" if razao >= 1.5 or acertos < 0.3 else "atencao" if razao >= 1.25 else "ok"
    return {"nivel": nivel, "erroRecente": round(erro, 1), "erroTeste": round(float(erro_teste), 1),
            "acertosRecentes": round(acertos * 100), "dias": len(recentes), "base": base}
