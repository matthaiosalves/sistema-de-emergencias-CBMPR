"""Cenários de backend/features/modelos.feature (parte em Python)."""
import os
import unittest
from datetime import date, timedelta

import numpy as np
import pandas as pd

from cobertura import cenarios, cobrir, distancia_km, validar
from avaliacao import avaliar, calibracao, metricas, por_segmento, referencias
from conferencia import nivel_de_construcao
from cidades import conferir_cidades, dentro, faixa, por_cidade
from conferencia import acertou as acertou_total, conferir, saude
from lacunas import dias_incompletos
from subiu import o_que_subiu
from experimentos import estatistica, final_ja_aberto, ler_ajustes, registrar, tentativas, veredito
from horizontes import _erros_da_distancia, faixa_relativa, para_o_painel, por_horizonte, refinar
from gravidade import esperado, faixa_poisson, prever_gravidade, proporcoes
from datas import comemorativas, emendas
from diario import ANTECEDENCIA_TESTE, VERSAO_MODELO, ajustar, alertas, intervalos, pesos_recentes, prever_diario, prever_grupos, vies_recente
from previsao import feriados, grade, prever, recorte_continuo


def historico(dias=200):
    """Uma cidade movimentada às 18h e outra, menor, às 8h."""
    linhas = []
    for i in range(dias):
        dia = date(2026, 1, 1) + timedelta(days=i)
        linhas += [(dia, 18, "CASCAVEL")] * 4 + [(dia, 8, "TOLEDO")]
    return pd.DataFrame(linhas, columns=["dia", "hora", "municipio"])


class Previsao(unittest.TestCase):
    def test_feriados_nacionais(self):
        datas = feriados(2026)
        for esperado in (date(2026, 1, 1), date(2026, 4, 3), date(2026, 9, 7), date(2026, 12, 25)):
            self.assertIn(esperado, datas)

    def test_nao_usa_informacao_do_futuro(self):
        tabela = grade(historico(), ["CASCAVEL", "TOLEDO"], adiante=7)
        futuro = tabela[tabela.dia > pd.Timestamp("2026-07-19")]
        self.assertEqual(len(futuro), 7 * 24 * 2)
        self.assertFalse(futuro[["media_semana", "semana_anterior", "media_28d"]].isna().any().any())
        self.assertTrue(futuro.total.isna().all())

    def test_preve_os_proximos_sete_dias(self):
        r = prever(historico(), cidades=2, dias_teste=30)
        self.assertEqual([m["nome"] for m in r["modelos"]], ["Média das 8 semanas", "Regressão de Poisson", "Gradient boosting", "Poisson com correção de erros"])
        self.assertIn(r["escolhido"], [m["nome"] for m in r["modelos"]])
        cascavel = r["regioes"]["CASCAVEL"]
        self.assertEqual(len(cascavel), 7)
        self.assertEqual(cascavel[0]["dia"], "2026-07-20")
        self.assertAlmostEqual(cascavel[0]["horas"][18], 4, delta=0.6)
        self.assertAlmostEqual(r["regioes"]["PARANA"][0]["total"], 5, delta=0.8)
        # SHAP por cidade, dia e hora: base + efeitos fecham com a previsão de cada hora.
        h = r["horas"]
        self.assertEqual(h["colunas"][1], "hora")
        for regiao in ("CASCAVEL", "PARANA"):
            dia = r["regioes"][regiao][0]
            e = h["regioes"][regiao][dia["dia"]]
            self.assertEqual(len(e["efeitos"]), 24)
            for hora in (8, 18):
                self.assertAlmostEqual(e["base"][hora] + sum(e["efeitos"][hora]), dia["horas"][hora], delta=0.15)
        # Os dias de teste viram previsões simuladas, para conferir com o que aconteceu.
        self.assertEqual(len(r["simuladas"]), 30)
        self.assertEqual(r["simuladas"][-1][0], "2026-07-19")
        # Cada cidade também é conferida nesses dias: resumo para o painel e previsões simuladas por cidade.
        nomes = {c["nome"] for c in r["cidades"]["resumo"]}
        self.assertEqual(nomes, {"CASCAVEL", "TOLEDO"})
        self.assertEqual(len(r["simuladasCidades"]["CASCAVEL"]), 30)
        cascavel_resumo = next(c for c in r["cidades"]["resumo"] if c["nome"] == "CASCAVEL")
        self.assertAlmostEqual(cascavel_resumo["porDia"], 4, delta=0.01)


class Continuidade(unittest.TestCase):
    def test_treina_so_depois_do_ultimo_buraco(self):
        dias = [date(2026, 1, 1) + timedelta(days=i) for i in range(10)]
        dias.remove(date(2026, 1, 4))  # dia sem coleta: não é "zero ocorrências"
        dados = pd.DataFrame({"dia": dias, "hora": 1, "municipio": "X"})
        recorte = recorte_continuo(dados)
        self.assertEqual(recorte.dia.min(), date(2026, 1, 5))
        self.assertEqual(len(recorte), 6)


class Datas(unittest.TestCase):
    def test_datas_comemorativas(self):
        d = comemorativas(2026)
        for esperado in (date(2026, 5, 10), date(2026, 8, 9), date(2026, 6, 12), date(2026, 11, 27), date(2026, 12, 19), date(2026, 6, 24), date(2026, 10, 31)):
            self.assertIn(esperado, d)  # mães, pais, namorados, Black Friday, emancipação do Paraná, São João, Halloween

    def test_emendas_de_feriado(self):
        # 21/04/2026 (Tiradentes) cai numa terça: a segunda-feira 20/04 vira emenda.
        self.assertIn(date(2026, 4, 20), emendas(2026))
        # 12/10/2026 cai numa segunda: não há emenda.
        self.assertNotIn(date(2026, 10, 9), emendas(2026))
        self.assertNotIn(date(2026, 10, 13), emendas(2026))


class Conferencia(unittest.TestCase):
    def test_acerto_tolera_menos_para_baixo_do_que_para_cima(self):
        # Prever abaixo do real é o erro que custa (falta gente); prever um pouco acima só deixa sobra.
        self.assertTrue(acertou_total(91, 100))     # 9% abaixo
        self.assertFalse(acertou_total(89, 100))    # 11% abaixo
        self.assertTrue(acertou_total(125, 100))    # 25% acima
        self.assertFalse(acertou_total(126, 100))   # 26% acima
        self.assertTrue(acertou_total(100, 100))

    def test_marca_acertos_e_erros_com_margem_de_dez_por_cento(self):
        reais = {"2026-07-01": 100, "2026-07-02": 100}
        r = conferir([("2026-07-01", 109.0)], [("2026-07-02", 130.0), ("2026-07-01", 50.0), ("2026-07-03", 90.0)], reais)
        self.assertEqual([x["dia"] for x in r], ["2026-07-02", "2026-07-01"])  # sem real, o dia 3 fica de fora
        self.assertEqual(r[1], {"dia": "2026-07-01", "previsto": 109.0, "real": 100, "diferenca": 9.0, "acertou": True, "simulada": False})
        self.assertEqual((r[0]["acertou"], r[0]["simulada"]), (False, True))


class Cidades(unittest.TestCase):
    def teste(self):
        """Duas cidades em 4 dias, em duas horas: uma grande (10 por dia) e uma pequena (2 por dia)."""
        dias = pd.date_range("2026-07-01", periods=4)
        linhas = []
        grande = {"previsto": [11, 9, 11, 9], "simples": [14, 14, 14, 14], "real": [10, 10, 10, 10]}
        pequena = {"previsto": [3, 2, 4, 2], "simples": [2, 2, 2, 2], "real": [2, 2, 2, 2]}
        for regiao, d in (("CURITIBA", grande), ("TOLEDO", pequena)):
            for i, dia in enumerate(dias):
                for hora in (8, 18):  # o dia é a soma das horas
                    linhas.append((regiao, dia, hora, d["real"][i] / 2, d["previsto"][i] / 2, d["simples"][i] / 2))
        return pd.DataFrame(linhas, columns=["regiao", "dia", "hora", "total", "previsto", "simples"])

    def test_a_faixa_da_cidade_vem_da_contagem_de_poisson(self):
        self.assertEqual(faixa(17.7), (12, 23))
        self.assertEqual(faixa(3), (1, 5))
        self.assertEqual(faixa(0.4), (0, 1))
        self.assertEqual(faixa(0), (0, 0))
        baixo, alto = faixa(300)  # estado inteiro: não pode estourar o cálculo
        self.assertTrue(270 < baixo < 300 < alto < 330)

    def test_acertar_e_cair_dentro_da_faixa(self):
        self.assertTrue(dentro(17.7, 17))
        self.assertTrue(dentro(17.7, 12))
        self.assertTrue(dentro(17.7, 23))
        self.assertFalse(dentro(17.7, 29))  # o pico de 23/12
        self.assertFalse(dentro(17.7, 10))
        self.assertTrue(dentro(2, 0))       # dia vazio numa cidade pequena é normal

    def test_resume_o_erro_de_cada_cidade_contra_a_conta_simples(self):
        resumo, _ = por_cidade(self.teste())
        curitiba, toledo = resumo  # da que tem mais ocorrências por dia para a que tem menos
        self.assertEqual((curitiba["nome"], toledo["nome"]), ("CURITIBA", "TOLEDO"))
        self.assertEqual((curitiba["porDia"], curitiba["dias"]), (10, 4))
        self.assertEqual((curitiba["erro"], curitiba["vies"]), (1, 0))
        self.assertEqual(curitiba["erroSimples"], 4)
        self.assertEqual(curitiba["ganhoPct"], 75)
        self.assertEqual(curitiba["dentroDaFaixa"], 100)
        # Em Toledo o modelo erra mais que a média simples, e isso precisa aparecer.
        self.assertEqual((toledo["erro"], toledo["erroSimples"]), (0.75, 0))
        self.assertLess(toledo["ganhoPct"], 0)
        self.assertEqual(toledo["dentroDaFaixa"], 100)

    def test_devolve_a_previsao_simulada_de_cada_cidade(self):
        _, simuladas = por_cidade(self.teste())
        self.assertEqual(simuladas["TOLEDO"], [("2026-07-01", 3.0), ("2026-07-02", 2.0), ("2026-07-03", 4.0), ("2026-07-04", 2.0)])

    def test_conferencia_usa_a_previsao_guardada_antes_do_dia_e_conta_dia_sem_nada(self):
        reais = {"TOLEDO": {"2026-07-01": 2, "2026-07-02": 0, "2026-07-03": 5}}
        r = conferir_cidades({"TOLEDO": [("2026-07-01", 3.0)]}, {"TOLEDO": [("2026-07-01", 9.0), ("2026-07-02", 1.0)]}, reais)
        toledo = r["TOLEDO"]
        self.assertEqual([x["dia"] for x in toledo], ["2026-07-02", "2026-07-01"])  # sem previsão, o dia 3 fica de fora
        self.assertEqual(toledo[1], {"dia": "2026-07-01", "previsto": 3.0, "real": 2, "diferenca": 1.0, "acertou": True, "simulada": False, "min": 1, "max": 5})
        self.assertEqual((toledo[0]["real"], toledo[0]["acertou"], toledo[0]["simulada"], toledo[0]["min"], toledo[0]["max"]), (0, True, True, 0, 2))  # dia vazio cabe na faixa

    def test_um_pico_fica_fora_da_faixa_e_diz_para_que_lado(self):
        reais = {"CASCAVEL": {"2026-12-23": 29, "2026-12-24": 5}}
        r = conferir_cidades({}, {"CASCAVEL": [("2026-12-23", 16.6), ("2026-12-24", 17.7)]}, reais)["CASCAVEL"]
        self.assertEqual([(x["dia"], x["acertou"]) for x in r], [("2026-12-24", False), ("2026-12-23", False)])
        self.assertEqual((r[1]["min"], r[1]["max"]), (12, 22))

    def test_conferencia_guarda_so_os_dias_mais_recentes(self):
        simuladas = [(f"2026-07-{d:02d}", 2.0) for d in range(1, 21)]
        reais = {"TOLEDO": {dia: 2 for dia, _ in simuladas}}
        r = conferir_cidades({}, {"TOLEDO": simuladas}, reais, limite=5)
        self.assertEqual([x["dia"] for x in r["TOLEDO"]][0], "2026-07-20")
        self.assertEqual(len(r["TOLEDO"]), 5)


class PorQueDeuAssim(unittest.TestCase):
    """Cenário: Entender por que um dia que já passou deu aquele resultado."""

    def dados(self):
        dias = pd.date_range("2025-01-01", periods=300)
        indice = pd.date_range("2025-01-01", periods=307)
        chuva = pd.Series([30.0 if i % 5 == 0 else 0.0 for i in range(307)], index=indice)
        clima = pd.DataFrame({"chuva": chuva, "temperatura": 25.0, "rajada": 20.0})
        total = pd.Series([150.0 if chuva[d] else 100.0 for d in dias], index=dias)
        return total, clima

    def test_explica_o_dia_passado_e_quanto_o_tempo_pesou(self):
        total, clima = self.dados()
        vespera = clima.copy()
        vespera["chuva"] = 0.0  # a previsão do tempo da véspera não viu a chuva que veio
        r = prever_diario(total, clima, vespera, dias_teste=30, explicar=10)
        passado = r["passado"]
        self.assertEqual(len(passado), 10)
        dia = max(passado)
        self.assertEqual(dia, str(total.index[-1].date()))
        e = passado[dia]
        self.assertEqual(e["previsto"], r["teste"][dia])
        # Dia de chuva (índice múltiplo de 5): com o tempo real o modelo prevê mais, e a diferença é o efeito do tempo.
        chuvoso = next(d for d in sorted(passado) if clima.chuva[d] > 0)
        c = passado[chuvoso]
        self.assertEqual(c["tempo"]["chuva"], {"previsto": 0.0, "real": 30.0})
        self.assertGreater(c["comTempoReal"], c["previsto"] + 5)
        self.assertAlmostEqual(c["efeitoTempo"], c["comTempoReal"] - c["previsto"], delta=0.11)
        self.assertTrue(all(not f["nivel"] for f in c["fatores"]) and len(c["fatores"]) <= 5)

    def test_o_tempo_real_nao_muda_a_previsao_do_dia(self):
        total, clima = self.dados()
        vespera = clima.copy()
        sem = prever_diario(total, clima, vespera, dias_teste=30)["teste"]
        com = prever_diario(total, clima, vespera, dias_teste=30, explicar=30)["teste"]
        self.assertEqual(sem, com)

    def test_aponta_o_que_ficou_acima_e_abaixo_do_normal(self):
        dias = pd.date_range("2026-01-01", periods=70)
        linhas = []
        for d in dias:
            linhas += [(d.date(), "CURITIBA", "APH")] * 10 + [(d.date(), "TOLEDO", "Incêndio")] * 4
        alvo = dias[-1]
        linhas += [(alvo.date(), "CURITIBA", "APH")] * 6   # 6 a mais de atendimento médico em Curitiba
        linhas = [l for l in linhas if not (l[0] == alvo.date() and l[1] == "TOLEDO")]  # e nenhum incêndio em Toledo
        r = o_que_subiu(pd.DataFrame(linhas, columns=["dia", "municipio", "grupo"]), dias=3)
        e = r[str(alvo.date())]
        self.assertEqual(e["grupos"][0], {"nome": "APH", "real": 16, "normal": 10})
        self.assertEqual(e["grupos"][1], {"nome": "Incêndio", "real": 0, "normal": 4})
        self.assertEqual(e["cidades"][0], {"nome": "CURITIBA", "real": 16, "normal": 10})
        self.assertEqual(len(r), 3)
        self.assertNotIn(str(dias[-4].date()), r)
        # Dia igual ao normal não traz nada.
        igual = r[str(dias[-2].date())]
        self.assertEqual((igual["grupos"], igual["cidades"]), ([], []))

    def test_traz_a_tabela_completa_por_tipo(self):
        dias = pd.date_range("2026-01-01", periods=70)
        linhas = []
        for d in dias:
            linhas += [(d.date(), "CURITIBA", "APH")] * 10 + [(d.date(), "TOLEDO", "Incêndio")] * 4 + [(d.date(), "TOLEDO", "Outros")] * 1
        alvo = dias[-1]
        linhas += [(alvo.date(), "CURITIBA", "APH")] * 6
        r = o_que_subiu(pd.DataFrame(linhas, columns=["dia", "municipio", "grupo"]), dias=2)
        tipos = r[str(alvo.date())]["tipos"]
        # todos os tipos, do mais frequente para o menos, mesmo os que ficaram no normal
        self.assertEqual(tipos, [{"nome": "APH", "real": 16, "normal": 10}, {"nome": "Incêndio", "real": 4, "normal": 4}, {"nome": "Outros", "real": 1, "normal": 1}])
        self.assertEqual(sum(t["real"] for t in tipos), 21)


class DiasSecosNoIncendio(unittest.TestCase):
    """Cenário: Incêndio leva em conta os dias seguidos sem chuva."""

    def test_so_o_incendio_recebe_a_variavel_de_seca(self):
        import diario
        from unittest import mock
        dias = pd.date_range("2025-01-01", periods=60)
        dados = pd.DataFrame({"dia": [d.date() for d in dias for _ in range(2)], "grupo": ["Incêndio", "APH"] * 60})
        chamadas = {}

        def falso(total, clima, vespera, **kwargs):
            chamadas[len(chamadas)] = kwargs.get("extras", "ausente")
            return {"futuro": [], "erro": 0}
        with mock.patch.object(diario, "prever_diario", falso):
            diario.prever_grupos(dados, None, None, minimo=1)
        self.assertEqual(sorted(map(str, chamadas.values())), ["('seco',)", "None"])

    def test_a_variavel_seco_so_entra_quando_pedida(self):
        import diario
        indice = pd.date_range("2025-01-01", periods=120)
        clima = pd.DataFrame({"chuva": 0.0, "temperatura": 25.0, "temperatura_min": 15.0, "rajada": 20.0}, index=indice)
        total = pd.Series(10.0, index=indice)
        self.assertNotIn("seco", diario._variaveis(total, clima, 1).columns)
        self.assertIn("seco", diario._variaveis(total, clima, 1, extras=("seco",)).columns)


class Saude(unittest.TestCase):
    def linhas(self, erros, simulada=False):
        return [{"dia": f"2026-03-{20 - i:02d}", "previsto": 300 + e, "real": 300, "diferenca": e, "acertou": abs(e) <= 30, "simulada": simulada}
                for i, e in enumerate(erros)]

    def test_modelo_dentro_do_esperado(self):
        r = saude(self.linhas([10, -12, 8, 15, -9, 11, 7] * 2), erro_teste=11)
        self.assertEqual(r["nivel"], "ok")

    def test_erro_recente_bem_maior_que_o_do_teste_vira_alerta(self):
        r = saude(self.linhas([40, -45, 38, 50, -42, 47, 41] * 2), erro_teste=11)
        self.assertEqual(r["nivel"], "alerta")
        self.assertGreater(r["erroRecente"], 30)

    def test_aumento_moderado_vira_atencao(self):
        r = saude(self.linhas([15, -16, 14, 17, -15, 16, 14] * 2), erro_teste=11)
        self.assertEqual(r["nivel"], "atencao")

    def test_poucos_dias_nao_acusam_nada(self):
        self.assertEqual(saude(self.linhas([90, 80]), erro_teste=11)["nivel"], "ok")

    def test_prefere_as_previsoes_registradas_antes_do_dia(self):
        mistas = self.linhas([5, -5, 4, -6, 5, -4, 6]) + self.linhas([90] * 20, simulada=True)
        r = saude(mistas, erro_teste=11)
        self.assertEqual(r["base"], "registradas")
        self.assertEqual(r["nivel"], "ok")


class Cobertura(unittest.TestCase):
    LOCAIS = {"A": (-25.0, -53.0), "B": (-25.1, -53.0), "C": (-23.0, -51.0), "D": (-26.0, -49.0)}

    def test_distancia(self):
        self.assertAlmostEqual(distancia_km((-25.0, -53.0), (-26.0, -53.0)), 111, delta=1)

    def test_usa_a_distancia_por_estrada_e_compara_com_as_bases_atuais(self):
        demanda = {"A": 10, "B": 10, "C": 15, "D": 1}
        # Em linha reta A e B estão a 11 km; pela estrada, a 90 km.
        nomes = ["A", "B", "C", "D"]
        km = [[0, 90, 300, 300], [90, 0, 300, 300], [300, 300, 0, 300], [300, 300, 300, 0]]
        r = cenarios(demanda, self.LOCAIS, raios=[30], maximo=2, estradas={"nomes": nomes, "km": km}, atuais=["D"])
        self.assertTrue(r["estradas"])
        self.assertEqual(r["cenarios"]["30"]["1"]["bases"], ["C"])
        self.assertEqual(r["atual"]["pct"], {"30": 2.8})
        self.assertEqual(r["atual"]["otimo"], {"30": 41.7})
        # Quem fica fora do alcance das bases de hoje, da maior demanda para a menor, com a distância até a base mais perto.
        self.assertEqual(r["atual"]["descobertas"]["30"], [
            {"nome": "C", "atendimentos": 15, "km": 300}, {"nome": "A", "atendimentos": 10, "km": 300}, {"nome": "B", "atendimentos": 10, "km": 300}])

    def test_sem_nada_descoberto_a_lista_vem_vazia_e_so_traz_as_maiores(self):
        locais = {f"M{i}": (-25.0 + i * 0.005, -53.0) for i in range(30)}
        demanda = {nome: 1 + i for i, nome in enumerate(locais)}
        r = cenarios(demanda, locais, raios=[30], maximo=1, atuais=["M0"])
        self.assertEqual(r["atual"]["descobertas"]["30"], [])  # tudo a menos de 30 km em linha reta
        longe = dict(locais, LONGE=(-22.0, -50.0))
        r = cenarios(dict(demanda, LONGE=500), longe, raios=[30], maximo=1, atuais=["M0"])
        self.assertEqual(r["atual"]["descobertas"]["30"][0]["nome"], "LONGE")
        self.assertLessEqual(len(r["atual"]["descobertas"]["30"]), 10)

    def test_bases_do_passado_contra_o_periodo_mais_recente(self):
        # No passado A/B pesava mais; no período recente a demanda foi para C.
        passado = {"A": 20, "B": 20, "C": 5, "D": 1}
        recente = {"A": 2, "B": 2, "C": 30, "D": 1}
        r = validar(passado, recente, self.LOCAIS, raios=[30], bases=1)
        v = r["30"]
        self.assertIn(v["bases"][0], ["A", "B"])  # as duas cobrem as duas cidades
        self.assertEqual(v["passado"], 87.0)   # 40 de 46: A e B
        self.assertEqual(v["recente"], 11.4)   # 4 de 35: A e B pouco chamaram
        self.assertEqual(v["otimoRecente"], 85.7)  # 30 de 35: só C
        self.assertEqual(v["perda"], 74.3)

    def test_otimo_do_periodo_recente_nunca_fica_abaixo_das_bases_do_passado(self):
        # O solver tem limite de tempo e pode devolver uma solução pior; a perda não pode ser negativa.
        demanda = {"A": 10, "B": 10, "C": 15, "D": 1}
        r = validar(demanda, demanda, self.LOCAIS, raios=[30], bases=2)["30"]
        self.assertGreaterEqual(r["perda"], 0)
        self.assertGreaterEqual(r["otimoRecente"], r["recente"])

    def test_escolhe_as_bases_que_cobrem_mais(self):
        demanda = {"A": 10, "B": 10, "C": 15, "D": 1}
        uma = cobrir(demanda, self.LOCAIS, raio_km=30, bases=1)
        self.assertEqual(uma["coberto"], 20)  # A e B juntas valem mais que C
        duas = cobrir(demanda, self.LOCAIS, raio_km=30, bases=2)
        self.assertEqual(duas["coberto"], 35)
        self.assertIn("C", duas["bases"])


class Diario(unittest.TestCase):
    def test_usa_a_chuva_para_prever_o_total_do_dia(self):
        dias = pd.date_range("2025-01-01", periods=300)
        chuva = pd.Series([30.0 if i % 5 == 0 else 0.0 for i in range(307)], index=pd.date_range("2025-01-01", periods=307))
        clima = pd.DataFrame({"chuva": chuva, "temperatura": 25.0, "rajada": 20.0})
        total = pd.Series([150.0 if chuva[d] else 100.0 for d in dias], index=dias)
        r = prever_diario(total, clima, clima, dias_teste=30)
        self.assertEqual(len(r["futuro"]), 7)
        self.assertEqual(len(r["teste"]), 30)
        self.assertLess(r["erro"], 5)

    def test_preve_cada_tipo_de_ocorrencia_separado(self):
        dias = pd.date_range("2025-01-01", periods=300)
        clima = pd.DataFrame({"chuva": 0.0, "temperatura": 25.0, "rajada": 20.0}, index=pd.date_range("2025-01-01", periods=307))
        linhas = []
        for i, d in enumerate(dias):
            linhas += [{"dia": d.date(), "grupo": "APH"}] * (60 + i % 5)
            linhas += [{"dia": d.date(), "grupo": "Incêndio"}] * (10 + i % 3)
        linhas += [{"dia": dias[0].date(), "grupo": "Raro"}] * 2   # tipo com quase nada fica de fora
        r = prever_grupos(pd.DataFrame(linhas), clima, clima, minimo=500)
        self.assertEqual(sorted(r), ["APH", "Incêndio"])
        self.assertEqual(len(r["APH"]["futuro"]), 7)
        primeiro = list(r["APH"]["futuro"])[0]
        self.assertAlmostEqual(r["APH"]["futuro"][primeiro], 62, delta=6)
        self.assertAlmostEqual(r["Incêndio"]["futuro"][primeiro], 11, delta=3)
        self.assertIn("erro", r["APH"])

    def test_intervalo_cobre_a_previsao_e_abre_com_os_dias(self):
        dias = pd.date_range("2025-01-01", periods=300)
        clima = pd.DataFrame({"chuva": 0.0, "temperatura": 25.0, "rajada": 20.0}, index=pd.date_range("2025-01-01", periods=307))
        ruido = [(-1) ** i * (5 + i % 7) for i in range(300)]
        total = pd.Series([100.0 + r for r in ruido], index=dias)
        r = prever_diario(total, clima, clima, dias_teste=60)
        dias_f = list(r["futuro"])
        for dia in dias_f:
            baixo, alto = r["intervalos"][dia]
            self.assertLess(baixo, r["futuro"][dia])
            self.assertGreater(alto, r["futuro"][dia])
        largura = [r["intervalos"][d][1] - r["intervalos"][d][0] for d in dias_f]
        self.assertGreater(largura[-1], largura[0])

    def test_explica_cada_dia_pelos_fatores(self):
        dias = pd.date_range("2025-01-01", periods=300)
        chuva = pd.Series([30.0 if i % 5 == 0 else 0.0 for i in range(307)], index=pd.date_range("2025-01-01", periods=307))
        clima = pd.DataFrame({"chuva": chuva, "temperatura": 25.0, "rajada": 20.0})
        total = pd.Series([150.0 if chuva[d] else 100.0 for d in dias], index=dias)
        r = prever_diario(total, clima, clima, dias_teste=30)
        # 2025-10-28 é o primeiro dia futuro e o índice 300 é múltiplo de 5: chove.
        dia = list(r["futuro"])[0]
        e = r["explicacao"][dia]
        efeitos = {f["nome"]: f["efeito"] for f in e["fatores"]}
        self.assertGreater(efeitos["Chuva prevista"], 5)
        # Cada fator traz o valor que o explica, e o nível recente fica à parte dos motivos.
        chuva = next(f for f in e["fatores"] if f["nome"] == "Chuva prevista")
        self.assertEqual(chuva["detalhe"], "30,0 mm")
        self.assertFalse(chuva["nivel"])
        self.assertTrue(all(f["detalhe"] for f in e["fatores"]))
        # A média com o modelo de árvores aparece à parte, como nível e não como motivo do dia.
        arvores = next((f for f in e["fatores"] if f["nome"] == "Segundo modelo (árvores)"), None)
        self.assertTrue(arvores is None or arvores["nivel"])
        # A base mais os efeitos fecham com a previsão.
        self.assertAlmostEqual(e["base"] + sum(efeitos.values()), r["futuro"][dia], delta=0.5)

    def test_avisa_dias_fora_do_normal(self):
        explicacao = {
            "2026-03-02": {"base": 300.0, "total": 310.0, "tipico": 305.0, "fatores": [{"nome": "Chuva", "efeito": 5.0}]},
            "2026-03-03": {"base": 300.0, "total": 360.0, "tipico": 300.0, "fatores": [{"nome": "Feriado e emendas", "efeito": 40.0}, {"nome": "Chuva", "efeito": 20.0}]},
        }
        avisos = alertas(explicacao)
        self.assertEqual([a["dia"] for a in avisos], ["2026-03-03"])
        self.assertEqual(avisos[0]["pct"], 20)
        self.assertEqual(avisos[0]["nivel"], "alto")
        self.assertEqual(avisos[0]["fatores"][0]["nome"], "Feriado e emendas")
        self.assertEqual(len(avisos[0]["fatores"]), 2)

    def test_classifica_o_peso_do_alerta(self):
        def nivel(pct):
            total = 300 * (1 + pct / 100)
            e = {"d": {"base": 300.0, "total": total, "tipico": 300.0, "fatores": []}}
            return alertas(e)[0]["nivel"] if alertas(e) else None
        self.assertIsNone(nivel(9))
        self.assertEqual([nivel(10), nivel(14), nivel(15), nivel(24), nivel(25), nivel(-30)], ["atencao", "atencao", "alto", "alto", "critico", "critico"])

    def test_mede_o_quanto_errou_dando_mais_peso_aos_dias_recentes(self):
        previsto = pd.Series([100.0] * 60)
        self.assertAlmostEqual(vies_recente(pd.Series([130.0] * 60), previsto), 30.0)
        # Uma alta que acaba de começar pesa mais que numa média simples de 28 dias.
        alta = pd.Series([100.0] * 53 + [140.0] * 7)
        self.assertGreater(vies_recente(alta, previsto), float((alta - previsto).iloc[-28:].mean()))
        # E um erro antigo vai sumindo.
        antigo = pd.Series([140.0] * 7 + [100.0] * 53)
        self.assertLess(vies_recente(antigo, previsto), 8)

    def test_divide_o_total_do_dia_pelas_regioes(self):
        dia = lambda total: {"dia": "2026-03-02", "total": total, "horas": [total / 2, total / 2]}
        previsao = {"regioes": {"PARANA": [dia(100.0)], "CASCAVEL": [dia(10.0)]}}
        ajustar(previsao, {"2026-03-02": 120.0})
        self.assertEqual(previsao["regioes"]["PARANA"][0]["total"], 120.0)
        self.assertEqual(previsao["regioes"]["CASCAVEL"][0], {"dia": "2026-03-02", "total": 12.0, "horas": [6.0, 6.0]})


class Avaliacao(unittest.TestCase):
    def serie(self, valores, inicio="2026-01-01"):
        return pd.Series(valores, index=pd.date_range(inicio, periods=len(valores)), dtype=float)

    def test_mede_erro_vies_e_acertos(self):
        real = self.serie([100, 100, 100, 100])
        previsto = self.serie([100, 105, 80, 121])
        m = metricas(real, previsto)
        self.assertEqual(m["erro"], 11.5)
        self.assertEqual(m["vies"], 1.5)
        self.assertEqual(m["acertos"], 75)  # 121 é 21% acima: ainda acerta; 80 é 20% abaixo: erra
        self.assertEqual(m["dias"], 4)

    def test_referencias_so_usam_o_que_se_sabia_na_vespera(self):
        total = self.serie([100 + 10 * (i % 7) for i in range(60)])
        dias = total.index[-14:]
        r = referencias(total, dias)
        self.assertEqual(set(r), {"Igual à semana passada", "Média dos últimos 7 dias", "Mesmo dia da semana (8 semanas)"})
        # Com a semana se repetindo, a semana passada e a média do mesmo dia acertam em cheio.
        self.assertTrue((r["Igual à semana passada"] == total[dias]).all())
        self.assertTrue(((r["Mesmo dia da semana (8 semanas)"] - total[dias]).abs() < 1e-9).all())
        # A média de 7 dias do dia D termina dois dias antes: mudar o dia D-1 não pode alterá-la.
        outro = total.copy()
        outro[dias[3] - pd.Timedelta(days=1)] += 500
        self.assertEqual(referencias(outro, dias)["Média dos últimos 7 dias"][dias[3]], r["Média dos últimos 7 dias"][dias[3]])

    def test_a_faixa_e_conferida_so_com_erros_anteriores(self):
        dias = pd.date_range("2026-01-01", periods=200)
        previsto = pd.Series(100.0, index=dias)
        real = pd.Series([100.0 + (i % 10 - 5) * 2 for i in range(200)], index=dias)  # erro de -10% a +8%, previsível
        c = calibracao(real, previsto, nivel=0.8, janela=60, minimo=30)
        self.assertEqual(c["nominal"], 80)
        self.assertEqual(c["dias"], 170)
        self.assertGreaterEqual(c["observado"], 70)
        self.assertLessEqual(c["observado"], 100)
        self.assertEqual(round(c["observado"] + c["abaixo"] + c["acima"]), 100)

    def test_a_faixa_e_montada_com_3_pontos_a_mais_para_cobrir_80_de_verdade(self):
        self.assertAlmostEqual(nivel_de_construcao(0.8), 0.83)
        gerador = np.random.default_rng(0)
        dias = pd.date_range("2026-01-01", periods=60)
        real = pd.Series(100 * (1 + gerador.normal(0, 0.1, 60)), index=dias)
        previsto = pd.Series(100.0, index=dias)
        baixo, alto = faixa_relativa(previsto, real)
        razao = (real / previsto - 1)
        self.assertAlmostEqual(baixo, float(np.quantile(razao, 0.085)))
        self.assertAlmostEqual(alto, float(np.quantile(razao, 0.915)))
        # E a faixa do dia, a que o painel mostra: mais larga que a de 80% pura.
        teste = {d.strftime("%Y-%m-%d"): 100.0 for d in dias}
        total = pd.Series({d: float(v) for d, v in real.items()})
        adiante = {pd.Timestamp("2026-03-02"): 100.0}
        faixa = intervalos(total, teste, adiante)["2026-03-02"]
        puro = np.quantile(razao, [0.1, 0.9])
        self.assertLess(faixa[0], 100 * (1 + puro[0]))
        self.assertGreater(faixa[1], 100 * (1 + puro[1]))

    def test_faixa_otimista_demais_aparece_como_cobertura_baixa(self):
        dias = pd.date_range("2026-01-01", periods=200)
        previsto = pd.Series(100.0, index=dias)
        # O erro cresce todo dia: a faixa aprendida no passado fica sempre estreita demais.
        real = pd.Series([100.0 + (1 + 0.3 * i) * (-1) ** i for i in range(200)], index=dias)
        c = calibracao(real, previsto, nivel=0.8, janela=60, minimo=30)
        self.assertLess(c["observado"], 60)

    def test_erro_por_segmento(self):
        dias = pd.date_range("2026-03-02", periods=28)  # começa numa segunda
        real = pd.Series(100.0, index=dias)
        previsto = real.copy()
        previsto[dias.dayofweek == 6] -= 20  # domingos subestimados
        segmentos = por_segmento(real, previsto)
        semana = {s["nome"]: s for s in segmentos if s["grupo"] == "Dia da semana"}
        self.assertEqual(semana["domingo"]["vies"], -20.0)
        self.assertEqual(semana["domingo"]["dias"], 4)
        self.assertEqual(semana["segunda-feira"]["erro"], 0.0)
        self.assertEqual({s["grupo"] for s in segmentos}, {"Dia da semana", "Tipo de dia", "Movimento do dia"})

    def test_separa_feriado_e_vespera(self):
        dias = pd.date_range("2026-04-01", periods=10)  # 3 de abril de 2026 é Sexta-feira Santa
        real = pd.Series(100.0, index=dias)
        previsto = pd.Series(100.0, index=dias)
        tipos = {s["nome"]: s["dias"] for s in por_segmento(real, previsto) if s["grupo"] == "Tipo de dia"}
        self.assertEqual(tipos["Feriado"], 1)
        self.assertEqual(tipos["Véspera de feriado"], 1)
        self.assertEqual(tipos["Dia seguinte a feriado"], 1)
        self.assertEqual(tipos["Dia comum"], 7)

    def test_resumo_da_avaliacao_compara_com_a_melhor_referencia(self):
        dias = pd.date_range("2025-01-01", periods=300)
        total = pd.Series([100.0 + 20 * (d.dayofweek >= 5) + (i % 3) for i, d in enumerate(dias)], index=dias)
        teste = total.iloc[-120:] + pd.Series([(-1) ** i * 2 for i in range(120)], index=total.index[-120:])  # erra por 2
        r = avaliar(total, teste)
        self.assertEqual(r["modelo"]["erro"], 2.0)
        self.assertEqual(len(r["referencias"]), 3)
        melhor = min(r["referencias"], key=lambda x: x["erro"])
        self.assertEqual(r["melhorReferencia"], melhor["nome"])
        self.assertEqual(r["ganhoPct"], round(100 * (1 - 2.0 / melhor["erro"])))
        self.assertEqual(r["periodo"], [str(teste.index[0].date()), str(teste.index[-1].date())])
        self.assertIn("observado", r["calibracao"])
        self.assertTrue(r["segmentos"])

    def test_aceita_a_previsao_como_dicionario_de_datas_em_texto(self):
        dias = pd.date_range("2025-01-01", periods=300)
        total = pd.Series([100.0 + (i % 7) for i in range(300)], index=dias)
        teste = {d.strftime("%Y-%m-%d"): float(total[d]) + 3 for d in dias[-120:]}
        r = avaliar(total, teste)
        self.assertEqual(r["modelo"]["erro"], 3.0)
        self.assertEqual(r["modelo"]["dias"], 120)

    def test_referencia_perfeita_nao_quebra_o_ganho(self):
        dias = pd.date_range("2025-01-01", periods=300)
        total = pd.Series([100.0 + (i % 7) for i in range(300)], index=dias)  # a semana se repete: a conta simples acerta tudo
        self.assertEqual(avaliar(total, total.iloc[-120:] + 1)["ganhoPct"], 0)

    def test_o_modelo_da_mais_peso_ao_passado_recente(self):
        w = pesos_recentes(1000)
        self.assertEqual(w[-1], 1.0)
        self.assertAlmostEqual(w[-1 - 365], 0.5, places=6)
        self.assertTrue((np.diff(w) > 0).all())

    def test_temperatura_minima_e_calendario_entram_no_modelo(self):
        dias = pd.date_range("2025-01-01", periods=300)
        indice = pd.date_range("2025-01-01", periods=307)
        frio = pd.Series([8.0 if i % 4 == 0 else 18.0 for i in range(307)], index=indice)
        clima = pd.DataFrame({"chuva": 0.0, "temperatura": 28.0, "temperatura_min": frio, "rajada": 20.0})
        total = pd.Series([140.0 if frio[d] < 10 else 100.0 for d in dias], index=dias) + np.where(dias.month == 12, 20.0, 0.0)
        r = prever_diario(total, clima, clima, dias_teste=30)
        nomes = {f["nome"] for e in r["explicacao"].values() for f in e["fatores"]}
        self.assertTrue({"Temperatura mínima", "Amplitude térmica"} <= nomes)
        from diario import _variaveis
        x = _variaveis(total.reindex(pd.date_range("2025-01-01", periods=307)), clima, 2)
        self.assertTrue({"dia_mes", "mes", "semana_ano", "dias_natal", "fim_de_ano", "amplitude"} <= set(x.columns))
        self.assertEqual(x.loc["2025-12-24", "dias_natal"] if "2025-12-24" in x.index else 1.0, 1.0)
        self.assertEqual(x.loc["2025-01-01", "fim_de_ano"], 1.0)

    def test_a_versao_do_modelo_e_um_texto_fixo(self):
        self.assertRegex(VERSAO_MODELO, r"^diario-[a-z-]+-v\d+$")


if __name__ == "__main__":
    unittest.main()


class Gravidade(unittest.TestCase):
    """Cenário: Estimar graves e óbitos esperados no estado."""

    def diario(self, dias=500):
        gerador = np.random.default_rng(7)
        indice = pd.date_range("2025-01-01", periods=dias)
        total = pd.Series(100.0, index=indice)
        # Sábado e domingo têm o dobro de graves; óbitos são raros e parelhos.
        graves = pd.Series(gerador.poisson(np.where(indice.dayofweek >= 5, 4.0, 2.0)), index=indice)
        obitos = pd.Series(gerador.poisson(0.8, size=dias), index=indice)
        return pd.DataFrame({"total": total, "graves": graves, "obitos": obitos})

    def test_faixa_de_poisson_cobre_cerca_de_80(self):
        baixo, alto = faixa_poisson(2.0)
        self.assertEqual((baixo, alto), (0, 4))
        self.assertEqual(faixa_poisson(0), (0, 0))
        baixo, alto = faixa_poisson(30)
        self.assertTrue(22 <= baixo <= 25 and 35 <= alto <= 38)

    def test_proporcao_acompanha_o_dia_da_semana(self):
        d = self.diario()
        taxa = proporcoes(d, "graves", d.index.max() + pd.Timedelta(days=1))
        self.assertGreater(taxa[5], 1.6 * taxa[1])  # sábado x terça
        self.assertAlmostEqual(taxa[1], 0.02, delta=0.007)

    def test_previsao_usa_o_total_previsto_e_a_chance_de_obito(self):
        d = self.diario()
        primeiro = d.index.max() + pd.Timedelta(days=1)  # um sábado ou outro dia; o total muda o esperado
        dias = [str((primeiro + pd.Timedelta(days=i)).date()) for i in range(3)]
        r = prever_gravidade(d, {dia: 100.0 for dia in dias})
        dobro = prever_gravidade(d, {dia: 200.0 for dia in dias})
        self.assertEqual(len(r["graves"]), 3)
        self.assertAlmostEqual(dobro["graves"][0]["esperado"], 2 * r["graves"][0]["esperado"], delta=0.02)
        self.assertTrue(all(0 < o["chance"] < 1 for o in r["obitos"]))
        self.assertLessEqual(r["graves"][0]["min"], r["graves"][0]["esperado"])
        self.assertGreaterEqual(r["graves"][0]["max"], r["graves"][0]["esperado"])

    def test_avaliacao_compara_com_a_media_recente_e_confere_a_faixa(self):
        d = self.diario()
        a = prever_gravidade(d, {str((d.index.max() + pd.Timedelta(days=1)).date()): 100.0})["avaliacao"]["graves"]
        self.assertEqual(a["dias"], 166)  # com 500 dias de histórico, um terço é conferido
        self.assertLess(a["erroModelo"], a["erroSimples"])  # o dia da semana pesa nos graves
        self.assertTrue(70 <= a["dentroDaFaixa"] <= 98)

    def test_a_conferencia_usa_o_total_previsto_e_nao_o_real(self):
        d = self.diario()
        previstos = {str(dia.date()): 100.0 for dia in d.index[-120:]}
        # Com o total previsto dando o dobro do real, o erro tem de piorar: a conferência não olha o real.
        certo = prever_gravidade(d, {"2026-06-01": 100.0}, previstos)["avaliacao"]["graves"]["erroModelo"]
        errado = prever_gravidade(d, {"2026-06-01": 100.0}, {k: 200.0 for k in previstos})["avaliacao"]["graves"]["erroModelo"]
        self.assertGreater(errado, certo + 1)

    def test_sem_dados_nao_quebra(self):
        d = self.diario(40)
        d[["graves", "obitos"]] = 0
        r = prever_gravidade(d, {"2025-03-01": 100.0})
        self.assertEqual(r["graves"][0]["esperado"], 0)
        self.assertEqual((r["graves"][0]["min"], r["graves"][0]["max"]), (0, 0))


class SemVazamento(unittest.TestCase):
    """Cenário: Nenhuma previsão pode depender do que ainda não tinha acontecido.

    O teste mais direto contra vazamento: muda o que "aconteceu" depois de um dia de corte e confere que as previsões
    feitas até ali não se mexem. Se mexerem, o modelo viu o futuro."""

    def dados(self):
        gerador = np.random.default_rng(3)
        n = 330
        dias = pd.date_range("2025-01-01", periods=n)
        indice = pd.date_range("2025-01-01", periods=n + 7)
        clima = pd.DataFrame({"chuva": gerador.gamma(1, 4, n + 7), "temperatura": 20 + 8 * gerador.random(n + 7),
                              "temperatura_min": 10 + 6 * gerador.random(n + 7), "rajada": 20 + 20 * gerador.random(n + 7)}, index=indice)
        total = pd.Series(100 + 3 * clima.chuva[:n].to_numpy() + gerador.normal(0, 5, n), index=dias)
        return total, clima

    def previsoes_de(self, total, clima, vespera):
        return prever_diario(total, clima, vespera, dias_teste=28)["teste"]

    def test_mudar_o_total_depois_do_corte_nao_muda_as_previsoes_ate_o_corte(self):
        total, clima = self.dados()
        base = self.previsoes_de(total, clima, clima)
        corte = total.index[-14]  # no meio do período testado
        alterado = total.copy()
        alterado[alterado.index >= corte] *= 10  # outro "futuro", absurdo
        novo = self.previsoes_de(alterado, clima, clima)
        # Uma previsão feita com 2 dias de antecedência só enxerga dias até (dia − 2).
        limite = corte + pd.Timedelta(days=ANTECEDENCIA_TESTE - 1)
        checados = [d for d in base if pd.Timestamp(d) <= limite]
        self.assertGreater(len(checados), 5)
        for d in checados:
            self.assertAlmostEqual(base[d], novo[d], places=6, msg=f"a previsão de {d} mudou com dados de depois dela")
        # E a prova de que o teste é capaz de enxergar: depois do corte a previsão muda, sim.
        depois = [d for d in base if pd.Timestamp(d) > limite]
        self.assertTrue(any(abs(base[d] - novo[d]) > 1 for d in depois))

    def test_mudar_o_clima_observado_depois_do_corte_nao_muda_as_previsoes_ate_o_corte(self):
        total, clima = self.dados()
        vespera = clima.copy()  # o clima que se previa na véspera é o que vale para os dias testados
        base = self.previsoes_de(total, clima, vespera)
        corte = total.index[-14]
        outro = clima.copy()
        outro.loc[outro.index >= corte] *= 5
        novo = self.previsoes_de(total, outro, vespera)
        limite = corte + pd.Timedelta(days=ANTECEDENCIA_TESTE - 1)
        for d in [d for d in base if pd.Timestamp(d) <= limite]:
            self.assertAlmostEqual(base[d], novo[d], places=6, msg=f"a previsão de {d} usou o clima observado em vez do previsto")

    def test_as_variaveis_em_teste_tambem_nao_enxergam_o_futuro(self):
        """Os botões de experimento (diario.EXTRAS) ficam desligados, mas quem ligar uma variável não pode vazar."""
        from unittest import mock
        import diario
        todas = ("ultimos3", "ultimos14", "desvio28", "tendencia", "ano_passado", "seco", "chuva3", "chuva7", "chuva14", "chuva30", "tmax7", "dtemp", "luz")
        gerador = np.random.default_rng(3)
        n = 560  # "ano_passado" precisa de mais de um ano de histórico
        indice = pd.date_range("2024-06-01", periods=n + 7)
        clima = pd.DataFrame({"chuva": gerador.gamma(1, 4, n + 7), "temperatura": 20 + 8 * gerador.random(n + 7),
                              "temperatura_min": 10 + 6 * gerador.random(n + 7), "rajada": 20 + 20 * gerador.random(n + 7)}, index=indice)
        total = pd.Series(100 + 3 * clima.chuva[:n].to_numpy() + gerador.normal(0, 5, n), index=indice[:n])
        with mock.patch.object(diario, "EXTRAS", todas):
            base = self.previsoes_de(total, clima, clima)
            corte = total.index[-14]
            alterado = total.copy()
            alterado[alterado.index >= corte] *= 10
            novo = self.previsoes_de(alterado, clima, clima)
        limite = corte + pd.Timedelta(days=ANTECEDENCIA_TESTE - 1)
        checados = [d for d in base if pd.Timestamp(d) <= limite]
        self.assertGreater(len(checados), 5)
        for d in checados:
            self.assertAlmostEqual(base[d], novo[d], places=6, msg=f"a previsão de {d} mudou com dados de depois dela")

    def test_graves_e_obitos_so_usam_dias_anteriores_ao_previsto(self):
        gerador = np.random.default_rng(5)
        indice = pd.date_range("2025-01-01", periods=400)
        d = pd.DataFrame({"total": 100.0, "graves": gerador.poisson(3, 400).astype(float), "obitos": gerador.poisson(2, 400).astype(float)}, index=indice)
        alvo = indice[-30]
        previstos = {str(alvo.date()): 100.0}
        base = esperado(previstos, d, "graves")
        mexido = d.copy()
        mexido.loc[mexido.index >= alvo, ["graves", "obitos", "total"]] *= 20  # o dia previsto e tudo depois
        novo = esperado(previstos, mexido, "graves")
        self.assertEqual(base, novo)


class CalendarioPorHora(unittest.TestCase):
    """Cenário: O modelo por hora conhece as emendas, as datas comemorativas e a distância até o feriado."""

    def grade(self, dias=360):
        return grade(historico(dias), ["CASCAVEL", "TOLEDO"], adiante=0)

    def linha(self, t, dia):
        return t[(t.dia == pd.Timestamp(dia)) & (t.regiao == "CASCAVEL") & (t.hora == 8)].iloc[0]

    def test_segunda_antes_de_feriado_de_terca_e_emenda(self):
        t = self.grade()
        self.assertEqual(self.linha(t, "2026-04-20").emenda, 1)   # Tiradentes é terça, 21/04
        self.assertEqual(self.linha(t, "2026-04-14").emenda, 0)

    def test_dia_das_maes_e_data_comemorativa(self):
        t = self.grade()
        self.assertEqual(self.linha(t, "2026-05-10").comemorativa, 1)
        self.assertEqual(self.linha(t, "2026-05-11").comemorativa, 0)

    def test_distancia_ate_o_proximo_feriado_e_desde_o_ultimo(self):
        t = self.grade()
        natal = self.linha(t, "2026-12-25")
        self.assertEqual((natal.dias_ate_feriado, natal.dias_desde_feriado), (0, 0))
        self.assertEqual(self.linha(t, "2026-12-24").dias_ate_feriado, 1)
        self.assertEqual(self.linha(t, "2026-12-26").dias_desde_feriado, 1)

    def test_a_distancia_para_em_sete_dias(self):
        t = self.grade()
        self.assertEqual(self.linha(t, "2026-08-10").dias_ate_feriado, 7)  # o próximo feriado (7/9) está a quase um mês
        self.assertEqual(self.linha(t, "2026-08-10").dias_desde_feriado, 7)

    def test_as_variaveis_dependem_so_da_data_e_nao_do_que_aconteceu(self):
        a = self.grade()
        dados = historico(360)
        dados = pd.concat([dados, dados[dados.dia >= date(2026, 9, 1)]])  # dobra as ocorrências depois de 1/9
        b = grade(dados, ["CASCAVEL", "TOLEDO"], adiante=0)
        for coluna in ("emenda", "comemorativa", "dias_ate_feriado", "dias_desde_feriado"):
            self.assertTrue((a[coluna].to_numpy() == b[coluna].to_numpy()).all(), coluna)


class ColetaIncompleta(unittest.TestCase):
    """Cenário: Um dia com a coleta parada não conta como erro do modelo.

    Se o monitor ficou parado, o dia chega com ocorrências faltando e o modelo parece errar à toa."""

    def dia(self, dia, horas_vazias=()):
        return [(date.fromisoformat(dia), h, "CURITIBA") for h in range(24) if h not in horas_vazias for _ in range(3)]

    def dados(self, vazias):
        linhas = self.dia("2026-12-22") + self.dia("2026-12-23", vazias) + self.dia("2026-12-24")
        return pd.DataFrame(linhas, columns=["dia", "hora", "municipio"])

    def test_cinco_horas_seguidas_sem_registro_marcam_o_dia_como_incompleto(self):
        achados = dias_incompletos(self.dados(range(14, 24)))
        self.assertEqual(achados, {"2026-12-23": 10})

    def test_uma_noite_calma_com_menos_de_cinco_horas_vazias_continua_valendo(self):
        self.assertEqual(dias_incompletos(self.dados([1, 2, 3, 4])), {})

    def test_horas_vazias_separadas_nao_formam_uma_lacuna(self):
        self.assertEqual(dias_incompletos(self.dados([1, 3, 5, 7, 9, 11])), {})

    def test_dia_incompleto_nao_e_acerto_nem_erro(self):
        linhas = conferir([("2026-12-24", 380.0)], [], {"2026-12-24": 192}, incompletos={"2026-12-24": 10})
        self.assertIsNone(linhas[0]["acertou"])
        self.assertEqual(linhas[0]["incompleto"], 10)
        self.assertEqual(linhas[0]["real"], 192)

    def test_a_saude_ignora_o_dia_incompleto(self):
        ruins = conferir([(f"2026-12-{d:02d}", 380.0) for d in range(10, 25)], [], {f"2026-12-{d:02d}": 192 for d in range(10, 25)},
                         incompletos={f"2026-12-{d:02d}": 10 for d in range(10, 25)})
        self.assertEqual(saude(ruins, 30)["nivel"], "ok")

    def test_a_conferencia_da_cidade_tambem_marca_o_dia_incompleto(self):
        saida = conferir_cidades({"CASCAVEL": [("2026-12-24", 17.7)]}, {"CASCAVEL": []}, {"CASCAVEL": {"2026-12-24": 8}},
                                 incompletos={"2026-12-24": 10})
        self.assertIsNone(saida["CASCAVEL"][0]["acertou"])
        self.assertEqual(saida["CASCAVEL"][0]["incompleto"], 10)


class QualidadeNaoPiora(unittest.TestCase):
    """Cenário: Uma mudança no modelo não pode piorar a previsão sem ninguém perceber.

    Série fictícia e sempre a mesma (semente fixa), com padrão semanal e efeito da chuva. Os tetos têm folga para as
    diferenças pequenas entre versões de biblioteca; uma piora de verdade passa deles. Se o modelo melhorar de vez,
    abaixe os tetos junto com a mudança (e diga isso no PR)."""

    TETO_ERRO_MEDIO = 7.2          # hoje: 6,4 (semente 11)
    TETO_FRACAO_DA_REFERENCIA = 0.55  # hoje: 0,43 do erro da média do mesmo dia da semana
    TETO_VIES = 8.0                # hoje: -4,2

    def serie(self):
        g = np.random.default_rng(11)
        n = 420
        dias = pd.date_range("2025-01-01", periods=n)
        indice = pd.date_range("2025-01-01", periods=n + 7)
        clima = pd.DataFrame({"chuva": g.gamma(1, 4, n + 7), "temperatura": 20 + 8 * g.random(n + 7),
                              "temperatura_min": 10 + 6 * g.random(n + 7), "rajada": 20 + 20 * g.random(n + 7)}, index=indice)
        semana = np.array([0.85, 1.0, 1.0, 1.02, 1.08, 1.15, 0.9])
        base = 120 * semana[dias.dayofweek] * (1 + 0.0004 * np.arange(n))
        return pd.Series(base + 6 * clima.chuva[:n].to_numpy() + g.normal(0, 4, n), index=dias), clima

    def medidas(self, previsoes, total):
        previsto = pd.Series(previsoes)
        previsto.index = pd.to_datetime(previsto.index)
        real = total.loc[previsto.index]
        referencia = pd.Series([total[(total.index < d - pd.Timedelta(days=ANTECEDENCIA_TESTE)) & (total.index.dayofweek == d.dayofweek)].tail(8).mean()
                                for d in previsto.index], index=previsto.index)
        erro = (previsto - real).abs().mean()
        return erro, erro / (referencia - real).abs().mean(), (previsto - real).mean()

    def reprovados(self, erro, fracao, vies):
        return [nome for nome, falhou in (("erro médio", erro > self.TETO_ERRO_MEDIO),
                                          ("ganho sobre a referência", fracao > self.TETO_FRACAO_DA_REFERENCIA),
                                          ("viés", abs(vies) > self.TETO_VIES)) if falhou]

    def test_o_modelo_continua_dentro_dos_tetos_de_erro(self):
        total, clima = self.serie()
        erro, fracao, vies = self.medidas(prever_diario(total, clima, clima, dias_teste=56)["teste"], total)
        self.assertEqual(self.reprovados(erro, fracao, vies), [], f"erro {erro:.2f}, fração da referência {fracao:.2f}, viés {vies:.2f}")

    def test_a_checagem_reprova_um_modelo_que_preve_sempre_a_media_geral(self):
        total, clima = self.serie()
        ruim = {str(d.date()): float(total.mean()) for d in total.index[-56:]}
        erro, fracao, vies = self.medidas(ruim, total)
        self.assertIn("erro médio", self.reprovados(erro, fracao, vies))
        self.assertIn("ganho sobre a referência", self.reprovados(erro, fracao, vies))


class Experimentos(unittest.TestCase):
    """Cenário: Os experimentos não deixam o modelo enganar quem o ajusta."""

    def test_a_diferenca_vem_com_erro_padrao_e_o_ruido_e_chamado_de_ruido(self):
        gerador = np.random.default_rng(1)
        base = pd.Series(gerador.normal(0, 25, 300))
        igual = base + gerador.normal(0, 0.5, 300)       # praticamente o mesmo modelo
        melhor = base * 0.8                              # erros 20% menores
        dif, ep = estatistica(igual, base)
        self.assertEqual(veredito(dif, ep), "ruído (menos de 2 erros-padrão)")
        dif, ep = estatistica(melhor, base)
        self.assertLess(dif, 0)
        self.assertEqual(veredito(dif, ep), "melhora real")

    def test_o_registro_conta_as_tentativas_e_o_congelado_abre_uma_vez_por_versao(self):
        import tempfile
        with tempfile.TemporaryDirectory() as pasta:
            arquivo = os.path.join(pasta, "r.csv")
            self.assertEqual(tentativas(arquivo), 0)
            registrar({"versao": "v1", "variante": "a"}, arquivo)
            registrar({"versao": "v1", "variante": "b", "congelado_aberto": "sim"}, arquivo)
            self.assertEqual(tentativas(arquivo), 2)
            self.assertTrue(final_ja_aberto("v1", arquivo))
            self.assertFalse(final_ja_aberto("v2", arquivo))

    def test_le_os_ajustes_de_texto(self):
        self.assertEqual(ler_ajustes("ALFA_VIES=0.1,MEIA_VIDA_DIAS=730"), {"ALFA_VIES": 0.1, "MEIA_VIDA_DIAS": 730})
        self.assertEqual(ler_ajustes(""), {})


class Horizontes(unittest.TestCase):
    """Cenário: Ver quanto confiar em cada dia à frente, de 1 a 7 dias."""

    def dados(self):
        gerador = np.random.default_rng(11)
        n = 320
        dias = pd.date_range("2025-01-01", periods=n)
        indice = pd.date_range("2025-01-01", periods=n + 7)
        clima = pd.DataFrame({"chuva": gerador.gamma(1, 4, n + 7), "temperatura": 20 + 8 * gerador.random(n + 7),
                              "temperatura_min": 10 + 6 * gerador.random(n + 7), "rajada": 20 + 20 * gerador.random(n + 7)}, index=indice)
        total = pd.Series(100 + 3 * clima.chuva[:n].to_numpy() + gerador.normal(0, 5, n), index=dias)
        # O tempo previsto a h dias é o observado com um erro que cresce com a distância.
        por_h = {h: clima + gerador.normal(0, 1 + h, clima.shape) * clima.std().to_numpy() * 0.2 for h in range(1, 8)}
        return total, clima, por_h

    def test_a_faixa_de_cada_distancia_cobre_cerca_de_80_e_nunca_tem_largura_zero(self):
        gerador = np.random.default_rng(2)
        previsto = pd.Series(100.0, index=range(400))
        real = previsto * (1 + gerador.normal(0, 0.1, 400))
        baixo, alto = faixa_relativa(previsto, real)
        dentro = ((real >= previsto * (1 + baixo)) & (real <= previsto * (1 + alto))).mean()
        self.assertTrue(0.77 <= dentro <= 0.83)
        baixo, alto = faixa_relativa(previsto, previsto)  # sem erro nenhum
        self.assertTrue(baixo < 0 < alto)

    def test_cada_distancia_traz_erro_comparacao_e_faixa_e_so_as_longas_sao_corrigidas(self):
        total, clima, por_h = self.dados()
        e = por_horizonte(total, clima, por_h, dias_teste=28)
        self.assertEqual(sorted(e), [1, 2, 3, 4, 5, 6, 7])
        for h, x in e.items():
            self.assertLess(x["baixo"], 0)
            self.assertGreater(x["alto"], 0)
            self.assertIn("ganhoPct", x)
            self.assertEqual(x["correcao"] == 0.0, h < 6)
        self.assertEqual(len(para_o_painel(e)), 7)

    def test_a_previsao_de_cada_distancia_nao_ve_o_que_aconteceu_depois_da_origem(self):
        total, clima, por_h = self.dados()
        h = 4
        base, _, _ = _erros_da_distancia(total, clima, por_h[h], h, 28)
        corte = total.index[-14]
        mexido = total.copy()
        mexido[mexido.index >= corte] *= 10
        novo, _, _ = _erros_da_distancia(mexido, clima, por_h[h], h, 28)
        # O dia d é previsto com o que se sabia até d − h: mudar tudo a partir do corte só pode afetar d >= corte + h.
        antes = [d for d in base.index if d < corte + pd.Timedelta(days=h)]
        self.assertGreater(len(antes), 5)
        for d in antes:
            self.assertAlmostEqual(base[d], novo[d], places=6, msg=f"{d.date()} usou dados de depois da origem")

    def test_refinar_troca_a_faixa_e_a_explicacao_continua_fechando(self):
        dias = [f"2026-03-0{i}" for i in range(1, 8)]
        resultado = {"futuro": {d: 300.0 for d in dias}, "intervalos": {d: [200.0, 400.0] for d in dias},
                     "explicacao": {d: {"base": 290.0, "total": 300.0, "tipico": 295.0, "fatores": [{"nome": "Chuva", "efeito": 10.0}]} for d in dias}}
        estat = {h: {"baixo": -0.1, "alto": 0.12, "correcao": 12.0 if h >= 6 else 0.0} for h in range(1, 8)}
        futuro, intervalos, explicacao = refinar(resultado, estat)
        self.assertEqual(futuro[dias[0]], 300.0)
        self.assertEqual(futuro[dias[6]], 312.0)
        self.assertEqual(intervalos[dias[0]], [270.0, 336.0])
        e = explicacao[dias[6]]
        self.assertAlmostEqual(e["base"] + sum(f["efeito"] for f in e["fatores"]), e["total"], places=1)
        self.assertTrue(any(f["nome"] == "Correção da distância" and f["nivel"] for f in e["fatores"]))
        self.assertEqual(len(explicacao[dias[0]]["fatores"]), 1)
