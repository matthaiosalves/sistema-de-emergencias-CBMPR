"""Cenários de backend/features/modelos.feature (parte em Python)."""
import unittest
from datetime import date, timedelta

import pandas as pd

from cobertura import cenarios, cobrir, distancia_km
from conferencia import conferir, saude
from datas import comemorativas, emendas
from diario import ajustar, alertas, prever_diario, vies_recente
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
    def test_marca_acertos_e_erros_com_margem_de_dez_por_cento(self):
        reais = {"2026-07-01": 100, "2026-07-02": 100}
        r = conferir([("2026-07-01", 109.0)], [("2026-07-02", 130.0), ("2026-07-01", 50.0), ("2026-07-03", 90.0)], reais)
        self.assertEqual([x["dia"] for x in r], ["2026-07-02", "2026-07-01"])  # sem real, o dia 3 fica de fora
        self.assertEqual(r[1], {"dia": "2026-07-01", "previsto": 109.0, "real": 100, "diferenca": 9.0, "acertou": True, "simulada": False})
        self.assertEqual((r[0]["acertou"], r[0]["simulada"]), (False, True))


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
