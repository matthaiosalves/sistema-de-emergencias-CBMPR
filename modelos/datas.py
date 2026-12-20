"""Datas que mudam o movimento: comemorativas e emendas de feriado."""
from datetime import date, timedelta

from previsao import feriados


def enesimo_dia_da_semana(ano, mes, dia_da_semana, n):
    """O n-ésimo dia da semana do mês (0 = segunda)."""
    primeiro = date(ano, mes, 1)
    return primeiro + timedelta(days=(dia_da_semana - primeiro.weekday()) % 7 + 7 * (n - 1))


def comemorativas(ano):
    """Não são feriados, mas mexem com o comportamento: Dia das Mães, Pais, Namorados, São João,
    Halloween, Black Friday e a Emancipação do Paraná (19/12, só ponto facultativo desde 2014)."""
    quinta_de_acao_de_gracas = enesimo_dia_da_semana(ano, 11, 3, 4)
    return {
        enesimo_dia_da_semana(ano, 5, 6, 2),
        enesimo_dia_da_semana(ano, 8, 6, 2),
        date(ano, 6, 12), date(ano, 6, 24), date(ano, 10, 31), date(ano, 12, 19),
        quinta_de_acao_de_gracas + timedelta(days=1),
    }


def emendas(ano):
    """Segunda antes de feriado na terça e sexta depois de feriado na quinta."""
    dias = set()
    for dia in feriados(ano):
        if dia.weekday() == 1:
            dias.add(dia - timedelta(days=1))
        if dia.weekday() == 3:
            dias.add(dia + timedelta(days=1))
    return dias
