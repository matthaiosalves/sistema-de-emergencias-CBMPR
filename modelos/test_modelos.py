"""Cenários de backend/features/modelos.feature (parte em Python)."""
import unittest
from datetime import date, timedelta

import pandas as pd

from cobertura import cenarios, cobrir, distancia_km
from conferencia import conferir
from diario import ajustar, prever_diario, vies_recente
from previsao import feriados, grade, prever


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
        # Os dias de teste viram previsões simuladas, para conferir com o que aconteceu.
        self.assertEqual(len(r["simuladas"]), 30)
        self.assertEqual(r["simuladas"][-1][0], "2026-07-19")


class Conferencia(unittest.TestCase):
    def test_marca_acertos_e_erros_com_margem_de_dez_por_cento(self):
        reais = {"2026-07-01": 100, "2026-07-02": 100}
        r = conferir([("2026-07-01", 109.0)], [("2026-07-02", 130.0), ("2026-07-01", 50.0), ("2026-07-03", 90.0)], reais)
        self.assertEqual([x["dia"] for x in r], ["2026-07-02", "2026-07-01"])  # sem real, o dia 3 fica de fora
        self.assertEqual(r[1], {"dia": "2026-07-01", "previsto": 109.0, "real": 100, "diferenca": 9.0, "acertou": True, "simulada": False})
        self.assertEqual((r[0]["acertou"], r[0]["simulada"]), (False, True))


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
        self.assertEqual(r["atual"], {"bases": ["D"], "pct": {"30": 2.8}, "otimo": {"30": 41.7}})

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

    def test_mede_o_quanto_errou_nas_ultimas_quatro_semanas(self):
        real = pd.Series([100.0] * 10 + [130.0] * 28)
        previsto = pd.Series([100.0] * 38)
        self.assertEqual(vies_recente(real, previsto), 30.0)

    def test_divide_o_total_do_dia_pelas_regioes(self):
        dia = lambda total: {"dia": "2026-03-02", "total": total, "horas": [total / 2, total / 2]}
        previsao = {"regioes": {"PARANA": [dia(100.0)], "CASCAVEL": [dia(10.0)]}}
        ajustar(previsao, {"2026-03-02": 120.0})
        self.assertEqual(previsao["regioes"]["PARANA"][0]["total"], 120.0)
        self.assertEqual(previsao["regioes"]["CASCAVEL"][0], {"dia": "2026-03-02", "total": 12.0, "horas": [6.0, 6.0]})


if __name__ == "__main__":
    unittest.main()
