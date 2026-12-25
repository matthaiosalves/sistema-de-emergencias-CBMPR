"""Atualiza as tabelas (dbt), a previsão e a cobertura. `--uma-vez` roda só um ciclo."""
import json
import os
import subprocess
import sys
import time
import unicodedata
from datetime import datetime, timedelta
from urllib.parse import unquote, urlparse
from zoneinfo import ZoneInfo

import pandas as pd
import psycopg

from avaliacao import avaliar
from cidades import conferir_cidades
from cobertura import cenarios, validar
from conferencia import conferir, saude
from lacunas import dias_incompletos
from gravidade import prever_gravidade
from horizontes import DIAS_TESTE as DIAS_HORIZONTES, para_o_painel, por_horizonte, refinar
from diario import ALFA_VIES, MEIA_VIDA_DIAS, VERSAO_MODELO, ajustar, alertas, prever_diario, prever_grupos
import clima
from previsao import prever, recorte_continuo
from subiu import o_que_subiu

PASTA = os.path.dirname(os.path.abspath(__file__))
MUNICIPIOS = os.environ.get("MUNICIPIOS_JSON", os.path.join(PASTA, "..", "backend", "src", "municipios-pr.json"))

TABELA = """
CREATE SCHEMA IF NOT EXISTS modelos;
CREATE TABLE IF NOT EXISTS modelos.resultados (
    nome text PRIMARY KEY, dados jsonb NOT NULL, gerado_em timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS modelos.previsoes (
    dia date PRIMARY KEY, total real NOT NULL, modelo text NOT NULL, feito_em timestamptz NOT NULL DEFAULT now());
ALTER TABLE modelos.previsoes ADD COLUMN IF NOT EXISTS versao text;
-- Cada previsão feita, sem apagar as anteriores: dá para comparar versões do modelo e o erro por antecedência.
CREATE TABLE IF NOT EXISTS modelos.previsoes_historico (
    dia date NOT NULL, feito_em timestamptz NOT NULL DEFAULT now(), total real NOT NULL,
    modelo text NOT NULL, versao text NOT NULL, PRIMARY KEY (dia, feito_em));
-- O total previsto de cada cidade para cada dia, para conferir depois com o que aconteceu ali.
CREATE TABLE IF NOT EXISTS modelos.previsoes_cidade (
    dia date NOT NULL, regiao text NOT NULL, total real NOT NULL, feito_em timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (dia, regiao))
"""


def chave(nome):
    return "".join(c for c in unicodedata.normalize("NFD", nome) if not unicodedata.combining(c)).upper().strip()


def ler(variavel, *caminho):
    """Arquivo do projeto; no contêiner o caminho vem da variável de ambiente."""
    try:
        with open(os.environ.get(variavel, os.path.join(PASTA, "..", "backend", *caminho)), encoding="utf-8") as arquivo:
            return json.load(arquivo)
    except FileNotFoundError:
        return None


def rodar_dbt(url):
    partes = urlparse(url)
    ambiente = {
        **os.environ,
        "DBT_HOST": partes.hostname, "DBT_PORT": str(partes.port or 5432),
        "DBT_USER": partes.username, "DBT_PASSWORD": unquote(partes.password or ""),
        "DBT_DBNAME": partes.path.lstrip("/"), "PYTHONUTF8": "1",
    }
    pasta = os.path.join(PASTA, "dbt")
    subprocess.run(["dbt", "build", "--quiet", "--project-dir", pasta, "--profiles-dir", pasta], env=ambiente, check=True)


def gravar(conexao, nome, dados):
    dados["geradoEm"] = datetime.now(ZoneInfo("America/Sao_Paulo")).isoformat(timespec="minutes")
    conexao.execute(
        "INSERT INTO modelos.resultados (nome, dados) VALUES (%s, %s) "
        "ON CONFLICT (nome) DO UPDATE SET dados = EXCLUDED.dados, gerado_em = now()",
        (nome, json.dumps(dados, ensure_ascii=False)),
    )


def registrar(conexao, previsao, dados, hoje):
    """Guarda a previsão dos dias que ainda não começaram e confere os que já terminaram."""
    modelo = previsao.get("escolhidoDia", previsao["escolhido"])
    versao = (previsao.get("versao") or {}).get("modelo", modelo)
    for dia in previsao["regioes"]["PARANA"]:
        if dia["dia"] > str(hoje):
            conexao.execute(
                "INSERT INTO modelos.previsoes (dia, total, modelo, versao) VALUES (%s, %s, %s, %s) "
                "ON CONFLICT (dia) DO UPDATE SET total = EXCLUDED.total, modelo = EXCLUDED.modelo, "
                "versao = EXCLUDED.versao, feito_em = now()",
                (dia["dia"], dia["total"], modelo, versao),
            )
            conexao.execute("INSERT INTO modelos.previsoes_historico (dia, total, modelo, versao) VALUES (%s, %s, %s, %s)",
                            (dia["dia"], dia["total"], modelo, versao))
    registradas = [(str(d), t) for d, t in conexao.execute("SELECT dia, total FROM modelos.previsoes WHERE dia < %s", (hoje,))]
    reais = {str(d): n for d, n in dados.dia.value_counts().items()}
    incompletos = dias_incompletos(dados)
    previsao["conferencia"] = conferir(registradas, previsao.pop("simuladas"), reais, incompletos=incompletos)
    em_uso = previsao.get("escolhidoDia", previsao["escolhido"])
    erro_teste = next(m["erroDiaEstado"] for m in previsao["modelos"] if m["nome"] == em_uso)
    previsao["saude"] = saude(previsao["conferencia"], erro_teste)
    registrar_cidades(conexao, previsao, dados, hoje, incompletos)


DIAS_CONFERENCIA_CIDADE = 30


def registrar_cidades(conexao, previsao, dados, hoje, incompletos=None):
    """Guarda a previsão de cada cidade para os dias futuros e confere os dias que já passaram, cidade por cidade."""
    simuladas = previsao.pop("simuladasCidades", {})
    regioes = [r for r in previsao["regioes"] if r != "PARANA"]
    for regiao in regioes:
        for dia in previsao["regioes"][regiao]:
            if dia["dia"] > str(hoje):
                conexao.execute(
                    "INSERT INTO modelos.previsoes_cidade (dia, regiao, total) VALUES (%s, %s, %s) "
                    "ON CONFLICT (dia, regiao) DO UPDATE SET total = EXCLUDED.total, feito_em = now()",
                    (dia["dia"], regiao, dia["total"]))
    if "cidades" not in previsao:
        return
    registradas = {}
    for dia, regiao, total in conexao.execute("SELECT dia, regiao, total FROM modelos.previsoes_cidade WHERE dia < %s", (hoje,)):
        registradas.setdefault(regiao, []).append((str(dia), total))
    # Cidade sem nenhuma ocorrência num dia também conta (real 0): por isso a tabela traz todos os dias.
    regiao_de = dados.municipio.where(dados.municipio.isin(regioes), "DEMAIS")
    tabela = dados.assign(regiao=regiao_de).groupby(["regiao", "dia"]).size().unstack(fill_value=0)
    reais = {regiao: {str(d): int(n) for d, n in linha.items()} for regiao, linha in tabela.iterrows()}
    previsao["cidades"]["conferencia"] = conferir_cidades(registradas, simuladas, reais, DIAS_CONFERENCIA_CIDADE, incompletos)


NOME_DIARIO = "Diário com previsão do tempo"
DIAS_VALIDACAO = 60
DIAS_EXPLICADOS = 30  # dias passados que o painel sabe explicar
DIAS_AVALIACAO = 365  # um ano de dias que o modelo não viu, para compará-lo com as referências


def com_clima(previsao, dados, hoje):
    """O modelo diário só assume o total do estado se errar menos que o modelo por hora."""
    if os.environ.get("CLIMA", "1") == "0":
        return None
    try:
        total = pd.to_datetime(dados.dia).value_counts().sort_index().asfreq("D", fill_value=0).astype(float)
        observado, na_vespera = clima.buscar(total.index[0].date(), hoje, dias_teste=DIAS_AVALIACAO)
        diario = prever_diario(total, observado, na_vespera, explicar=DIAS_EXPLICADOS)
        grupos = prever_grupos(dados, observado, na_vespera)
    except Exception as erro:  # sem internet ou serviço fora: fica o modelo por hora
        print(f"Sem o clima: {erro}", file=sys.stderr)
        return None
    previsao["grupos"] = grupos
    longo = None
    try:
        longo = prever_diario(total, observado, na_vespera, dias_teste=DIAS_AVALIACAO)["teste"]
        previsao["avaliacao"] = avaliar(total, longo)
    except Exception as erro:  # a avaliação é um extra: sem ela o painel só esconde o quadro
        print(f"Sem a avaliação: {erro}", file=sys.stderr)
    atual = next(m for m in previsao["modelos"] if m["nome"] == previsao["escolhido"])
    previsao["modelos"].append({"nome": NOME_DIARIO, "erroHora": None, "desvio": None, "erroDiaEstado": diario["erro"]})
    if diario["erro"] < atual["erroDiaEstado"]:
        try:
            # Erro e faixa de cada distância (1 a 7 dias), com o tempo que se previa em cada uma; corrige as distâncias longas.
            por_h = {1: na_vespera, **clima.buscar_horizontes(hoje, DIAS_HORIZONTES)}
            estatisticas = por_horizonte(total, observado, por_h)
            diario["futuro"], diario["intervalos"], diario["explicacao"] = refinar(diario, estatisticas)
            previsao["horizontes"] = para_o_painel(estatisticas)
        except Exception as erro:  # sem isso o painel fica com a faixa antiga, que é larga demais mas não está errada
            print(f"Sem o erro por distância: {erro}", file=sys.stderr)
        ajustar(previsao, diario["futuro"])
        previsao["escolhidoDia"] = NOME_DIARIO
        previsao["versao"] = {"modelo": VERSAO_MODELO, "meiaVidaDias": MEIA_VIDA_DIAS, "alfaVies": ALFA_VIES,
                              "treinadoAte": str(total.index[-1].date()), "dias": int(len(total))}
        previsao["simuladas"] = list(diario["teste"].items())
        previsao["passado"] = diario["passado"]
        try:  # o que ficou acima ou abaixo do normal vem direto do banco: é um extra
            for dia, subiu in o_que_subiu(dados, DIAS_EXPLICADOS).items():
                if dia in previsao["passado"]:
                    previsao["passado"][dia].update(subiu)
        except Exception as erro:
            print(f"Sem o que subiu: {erro}", file=sys.stderr)
        previsao["explicacao"] = diario["explicacao"]
        previsao["intervalos"] = diario["intervalos"]
        previsao["alertas"] = alertas(diario["explicacao"])
    return longo


def com_gravidade(previsao, conexao, continuo, hoje, teste=None):
    """Graves e óbitos esperados no estado: o total previsto de cada dia × a proporção recente. É um extra."""
    try:
        linhas = conexao.execute(
            """SELECT dia, count(*), count(*) FILTER (WHERE gravidade = 'Grave'), count(*) FILTER (WHERE gravidade = 'Óbito')
               FROM analytics.stg_ocorrencias WHERE dia < %s AND dia >= %s GROUP BY dia""",
            (hoje, continuo.dia.min()),
        ).fetchall()
        diario = pd.DataFrame(linhas, columns=["dia", "total", "graves", "obitos"])
        diario.index = pd.to_datetime(diario.pop("dia"))
        diario = diario.sort_index().asfreq("D", fill_value=0).astype(float)
        totais = {d["dia"]: d["total"] for d in previsao["regioes"]["PARANA"]}
        # Sem o clima não há previsão simulada dos dias passados: a conferência fica de fora em vez de usar o total real.
        previsao["gravidade"] = prever_gravidade(diario, totais, teste if teste else {})
        previsao["gravidade"]["porMes"] = {
            c: [[str(m.date())[:7], int(v)] for m, v in diario[c].resample("MS").sum().items()] for c in ("graves", "obitos")
        }
    except Exception as erro:
        print(f"Sem graves e óbitos: {erro}", file=sys.stderr)


def ciclo(url):
    rodar_dbt(url)
    hoje = datetime.now(ZoneInfo("America/Sao_Paulo")).date()
    with psycopg.connect(url) as conexao:
        conexao.execute(TABELA)
        linhas = conexao.execute(
            "SELECT dia, hora, municipio, grupo FROM analytics.stg_ocorrencias WHERE dia < %s", (hoje,)
        ).fetchall()
        dados = pd.DataFrame(linhas, columns=["dia", "hora", "municipio", "grupo"])
        continuo = recorte_continuo(dados)
        if continuo.dia.nunique() < 120:
            print(f"Histórico contínuo curto ({continuo.dia.nunique()} dias): são precisos 120 para prever.")
        else:
            previsao = prever(continuo)
            teste = com_clima(previsao, continuo, hoje)
            com_gravidade(previsao, conexao, continuo, hoje, teste)
            registrar(conexao, previsao, dados, hoje)
            gravar(conexao, "previsao", previsao)
            print(f"Previsão: {previsao['escolhido']}", previsao["modelos"])
        # Ambulâncias atendem acidentes e emergências médicas.
        atendimentos = dados[dados.grupo.isin(["APH", "Acidente de Transito"])]
        with open(MUNICIPIOS, encoding="utf-8") as arquivo:
            locais = json.load(arquivo)
        unidades = (ler("BATALHOES_JSON", "public", "batalhoes.json") or {}).get("unidades", [])
        cobertura = cenarios(
            atendimentos.municipio.value_counts().to_dict(), locais,
            estradas=ler("DISTANCIAS_JSON", "src", "distancias-pr.json"),
            atuais={chave(u["cidade"]) for u in unidades if u.get("cidade")},
        )
        cobertura["periodo"] = [str(dados.dia.min()), str(dados.dia.max())]
        # As bases escolhidas com o passado ainda servem para os últimos 60 dias?
        corte = atendimentos.dia.max() - timedelta(days=DIAS_VALIDACAO)
        n_bases = len(cobertura["atual"]["bases"]) if cobertura["atual"] else 20
        cobertura["validacao"] = {
            "dias": DIAS_VALIDACAO, "bases": n_bases,
            "raios": validar(atendimentos[atendimentos.dia <= corte].municipio.value_counts().to_dict(),
                             atendimentos[atendimentos.dia > corte].municipio.value_counts().to_dict(),
                             locais, raios=cobertura["raios"], bases=n_bases, estradas=ler("DISTANCIAS_JSON", "src", "distancias-pr.json")),
        }
        gravar(conexao, "cobertura", cobertura)
        print(f"Cobertura: {cobertura['total']} atendimentos, {cobertura['semCoordenada']} sem coordenada.")


if __name__ == "__main__":
    url = os.environ["DATABASE_URL"]
    horas = float(os.environ.get("INTERVALO_HORAS", "6"))
    while True:
        try:
            ciclo(url)
        except Exception as erro:  # o serviço tenta de novo no próximo ciclo
            print(f"Falha: {erro}", file=sys.stderr)
            if "--uma-vez" in sys.argv:
                raise
        if "--uma-vez" in sys.argv:
            break
        sys.stdout.flush()
        time.sleep(horas * 3600)
