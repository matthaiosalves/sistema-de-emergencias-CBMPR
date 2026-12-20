"""Cenários de backend/features/modelos.feature (parte em Python)."""
import unittest
from datetime import date, timedelta

import pandas as pd

from cobertura import cobrir, distancia_km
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
        self.assertEqual([m["nome"] for m in r["modelos"]], ["Média das 8 semanas", "Regressão de Poisson", "Gradient boosting"])
        self.assertIn(r["escolhido"], [m["nome"] for m in r["modelos"]])
        cascavel = r["regioes"]["CASCAVEL"]
        self.assertEqual(len(cascavel), 7)
        self.assertEqual(cascavel[0]["dia"], "2026-07-20")
        self.assertAlmostEqual(cascavel[0]["horas"][18], 4, delta=0.6)
        self.assertAlmostEqual(r["regioes"]["PARANA"][0]["total"], 5, delta=0.8)


class Cobertura(unittest.TestCase):
    LOCAIS = {"A": (-25.0, -53.0), "B": (-25.1, -53.0), "C": (-23.0, -51.0), "D": (-26.0, -49.0)}

    def test_distancia(self):
        self.assertAlmostEqual(distancia_km((-25.0, -53.0), (-26.0, -53.0)), 111, delta=1)

    def test_escolhe_as_bases_que_cobrem_mais(self):
        demanda = {"A": 10, "B": 10, "C": 15, "D": 1}
        uma = cobrir(demanda, self.LOCAIS, raio_km=30, bases=1)
        self.assertEqual(uma["coberto"], 20)  # A e B juntas valem mais que C
        duas = cobrir(demanda, self.LOCAIS, raio_km=30, bases=2)
        self.assertEqual(duas["coberto"], 35)
        self.assertIn("C", duas["bases"])


if __name__ == "__main__":
    unittest.main()
