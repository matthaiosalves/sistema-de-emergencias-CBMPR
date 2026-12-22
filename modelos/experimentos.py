"""Experimentos com o modelo do total do dia, com três travas contra enganar a si mesmo.

1. **Período congelado:** os últimos 90 dias do teste não aparecem enquanto se experimenta. Só `--final` os abre,
   uma vez por versão, e isso fica registrado.
2. **Registro:** cada variante testada entra em `experimentos.csv`. Quanto mais se tenta, maior a chance de a melhor
   ser só sorte; o relatório diz quantas já foram tentadas.
3. **Diferença com erro-padrão:** o ganho sobre a referência vem com a incerteza (dias pareados). Menos de 2 erros-padrão
   é ruído, não ganho.

Uso (dentro de modelos/, com DATABASE_URL apontando para o banco):

    python experimentos.py "ALFA_VIES=0.1"            # uma variante: constantes de diario.py trocadas
    python experimentos.py --final "ALFA_VIES=0.1"    # abre o período congelado (uma vez por versão)
"""
import contextlib
import csv
import datetime
import os
import pickle
import sys
from unittest import mock

import numpy as np
import pandas as pd

JANELA = 730        # dias de teste, semana a semana, sempre só com o passado e o clima previsto na véspera
CONGELADO = 90      # os mais recentes ficam fechados
PASTA = os.path.dirname(os.path.abspath(__file__))
REGISTRO = os.path.join(PASTA, "experimentos.csv")
CACHE = os.path.join(PASTA, ".cache", "experimentos.pkl")
COLUNAS = ["data", "versao", "variante", "mae_selecao", "diferenca", "erro_padrao", "tentativas", "congelado_aberto", "mae_congelado"]


def estatistica(erro_variante, erro_referencia):
    """Diferença média do erro absoluto (variante − referência) e seu erro-padrão, nos mesmos dias. Negativa = melhorou."""
    d = (pd.Series(erro_variante).abs() - pd.Series(erro_referencia).abs()).dropna()
    return float(d.mean()), float(d.std(ddof=1) / np.sqrt(len(d)))


def veredito(diferenca, erro_padrao):
    if abs(diferenca) < 2 * erro_padrao:
        return "ruído (menos de 2 erros-padrão)"
    return "melhora real" if diferenca < 0 else "piora real"


def tentativas(caminho=REGISTRO):
    if not os.path.exists(caminho):
        return 0
    with open(caminho, encoding="utf-8") as arquivo:
        return sum(1 for _ in csv.DictReader(arquivo))


def final_ja_aberto(versao, caminho=REGISTRO):
    if not os.path.exists(caminho):
        return False
    with open(caminho, encoding="utf-8") as arquivo:
        return any(l["versao"] == versao and l["congelado_aberto"] == "sim" for l in csv.DictReader(arquivo))


def registrar(linha, caminho=REGISTRO):
    novo = not os.path.exists(caminho)
    with open(caminho, "a", encoding="utf-8", newline="") as arquivo:
        escritor = csv.DictWriter(arquivo, fieldnames=COLUNAS)
        if novo:
            escritor.writeheader()
        escritor.writerow({c: linha.get(c, "") for c in COLUNAS})


def carregar():
    if os.path.exists(CACHE) and datetime.date.fromtimestamp(os.path.getmtime(CACHE)) == datetime.date.today():
        return pickle.load(open(CACHE, "rb"))
    import psycopg
    import clima
    with psycopg.connect(os.environ["DATABASE_URL"]) as conexao:
        linhas = conexao.execute("SELECT dia, count(*) FROM analytics.stg_ocorrencias WHERE dia < current_date GROUP BY dia ORDER BY dia").fetchall()
    total = pd.Series({pd.Timestamp(d): float(n) for d, n in linhas}).asfreq("D", fill_value=0)
    observado, vespera = clima.buscar(total.index[0].date(), datetime.date.today(), dias_teste=JANELA)
    os.makedirs(os.path.dirname(CACHE), exist_ok=True)
    pickle.dump((total, observado, vespera), open(CACHE, "wb"))
    return total, observado, vespera


def erros(total, observado, vespera, ajustes):
    import diario
    with mock.patch.multiple(diario, **ajustes) if ajustes else contextlib.nullcontext():
        teste = diario.prever_diario(total, observado, vespera, dias_teste=JANELA)["teste"]
    previsto = pd.Series({pd.Timestamp(k): v for k, v in teste.items()})
    return total.reindex(previsto.index) - previsto


def ler_ajustes(texto):
    """'ALFA_VIES=0.1,MEIA_VIDA_DIAS=730' -> {'ALFA_VIES': 0.1, 'MEIA_VIDA_DIAS': 730}"""
    saida = {}
    for parte in filter(None, (texto or "").split(",")):
        nome, valor = parte.split("=")
        saida[nome.strip()] = eval(valor, {}, {})  # só números e textos digitados por quem roda
    return saida


def main(argumentos):
    import diario
    final = "--final" in argumentos
    texto = next((a for a in argumentos if not a.startswith("--")), "")
    ajustes = ler_ajustes(texto)
    total, observado, vespera = carregar()
    base = erros(total, observado, vespera, {})
    variante = erros(total, observado, vespera, ajustes) if ajustes else base
    selecao = base.index[:-CONGELADO]
    dif, ep = estatistica(variante[selecao], base[selecao])
    linha = {"data": datetime.date.today().isoformat(), "versao": diario.VERSAO_MODELO, "variante": texto or "(referência)",
             "mae_selecao": round(float(variante[selecao].abs().mean()), 2), "diferenca": round(dif, 3), "erro_padrao": round(ep, 3),
             "tentativas": tentativas() + 1, "congelado_aberto": ""}
    print(f"Variante: {linha['variante']}\nErro por dia (seleção, {len(selecao)} dias): {linha['mae_selecao']} "
          f"(referência {base[selecao].abs().mean():.2f}); diferença {dif:+.3f} ± {ep:.3f}: {veredito(dif, ep)}.\n"
          f"Esta é a tentativa nº {linha['tentativas']}: com tantas, a melhor de todas tende a ser em parte sorte.")
    if final:
        if final_ja_aberto(diario.VERSAO_MODELO):
            sys.exit("O período congelado já foi aberto para esta versão. Mude a versão do modelo antes de abrir de novo.")
        congelado = base.index[-CONGELADO:]
        d, e = estatistica(variante[congelado], base[congelado])
        linha.update(congelado_aberto="sim", mae_congelado=round(float(variante[congelado].abs().mean()), 2))
        print(f"PERÍODO CONGELADO ({CONGELADO} dias): erro {linha['mae_congelado']} (referência {base[congelado].abs().mean():.2f}); "
              f"diferença {d:+.3f} ± {e:.3f}: {veredito(d, e)}. Aberto uma vez; registrado.")
    registrar(linha)


if __name__ == "__main__":
    main(sys.argv[1:])
