"""O que ficou acima ou abaixo do normal em um dia que já passou: por tipo de ocorrência e por cidade."""
import pandas as pd

SEMANAS = 8  # o normal é a média do mesmo dia da semana nas 8 semanas anteriores
TOPO = 3


def _destaques(contagem, dia):
    """Os que mais se afastaram do normal naquele dia, com o que houve e o que era de se esperar."""
    passadas = pd.concat([contagem[dia - pd.Timedelta(days=7 * k)] for k in range(1, SEMANAS + 1)], axis=1).mean(axis=1)
    linhas = pd.DataFrame({"real": contagem[dia], "normal": passadas}).round()
    linhas["diferenca"] = linhas.real - linhas.normal
    linhas = linhas[linhas.diferenca.abs() >= 1]
    linhas = linhas.reindex(linhas.diferenca.abs().sort_values(ascending=False, kind="stable").index).head(TOPO)
    return [{"nome": nome, "real": int(l.real), "normal": int(l.normal)} for nome, l in linhas.iterrows()]


def _tabela(contagem, dia):
    """Todos os tipos do dia, do mais frequente para o menos, cada um com o que houve e o normal (mesma conta dos destaques)."""
    passadas = pd.concat([contagem[dia - pd.Timedelta(days=7 * k)] for k in range(1, SEMANAS + 1)], axis=1).mean(axis=1)
    linhas = pd.DataFrame({"real": contagem[dia], "normal": passadas}).round()
    linhas = linhas[(linhas.real > 0) | (linhas.normal > 0)]
    linhas = linhas.reindex(linhas.real.sort_values(ascending=False, kind="stable").index)
    return [{"nome": nome, "real": int(l.real), "normal": int(l.normal)} for nome, l in linhas.iterrows()]


def o_que_subiu(dados, dias=30):
    """`dados`: uma linha por ocorrência (dia, municipio, grupo). Devolve, para cada um dos últimos `dias` dias,
    os tipos e as cidades que mais se afastaram do normal. Descreve o que mudou; não diz a causa."""
    t = dados.assign(dia=pd.to_datetime(dados.dia))
    fim = t.dia.max()
    calendario = pd.date_range(fim - pd.Timedelta(days=dias - 1 + 7 * SEMANAS), fim)
    por_grupo = t.groupby(["grupo", "dia"]).size().unstack(fill_value=0).reindex(columns=calendario, fill_value=0)
    por_cidade = t.groupby(["municipio", "dia"]).size().unstack(fill_value=0).reindex(columns=calendario, fill_value=0)
    return {str(dia.date()): {"grupos": _destaques(por_grupo, dia), "cidades": _destaques(por_cidade, dia), "tipos": _tabela(por_grupo, dia)}
            for dia in calendario[-dias:]}
