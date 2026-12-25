"""Dias em que a coleta parou: o dia chega com ocorrências faltando e o modelo parece errar à toa."""

# O estado todo registra algo a cada hora, de dia e de madrugada. Em 6 anos de histórico nenhum dia teve 5 horas
# seguidas vazias; 4 horas seguidas aconteceu uma vez. Daí o limite: 5 horas seguidas sem nenhum registro.
HORAS_SEGUIDAS = 5


def dias_incompletos(dados, horas_seguidas=HORAS_SEGUIDAS):
    """`dados`: uma linha por ocorrência, com `dia` e `hora`. Devolve {dia: maior sequência de horas vazias}
    só dos dias em que essa sequência chega ao limite."""
    if dados.empty:
        return {}
    tabela = dados.groupby(["dia", "hora"]).size().unstack(fill_value=0).reindex(columns=range(24), fill_value=0)
    resultado = {}
    for dia, linha in tabela.iterrows():
        maior = atual = 0
        for vazia in (linha.to_numpy() == 0):
            atual = atual + 1 if vazia else 0
            maior = max(maior, atual)
        if maior >= horas_seguidas:
            resultado[str(dia)] = int(maior)
    return resultado
