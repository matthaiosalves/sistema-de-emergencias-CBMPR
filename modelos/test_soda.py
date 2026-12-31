"""Cenário: Rodar as checagens com o banco do projeto / Cobrir o que o dbt cobre e o que só a Soda faz."""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "soda"))
from rodar import ambiente_do_banco  # noqa: E402

PASTA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "soda")


class Soda(unittest.TestCase):
    def test_converte_o_endereco_do_banco_em_variaveis(self):
        e = ambiente_do_banco("postgres://chamados:s%40nha@localhost:5433/chamados")
        self.assertEqual(e["SODA_HOST"], "localhost")
        self.assertEqual(e["SODA_PORT"], "5433")
        self.assertEqual(e["SODA_USER"], "chamados")
        self.assertEqual(e["SODA_PASSWORD"], "s@nha")  # a senha é decodificada
        self.assertEqual(e["SODA_DATABASE"], "chamados")

    def test_porta_padrao_do_postgres(self):
        self.assertEqual(ambiente_do_banco("postgres://u:p@banco/chamados")["SODA_PORT"], "5432")

    def test_sem_endereco_do_banco_explica_o_que_falta(self):
        with self.assertRaises(SystemExit) as erro:
            ambiente_do_banco("")
        self.assertIn("DATABASE_URL", str(erro.exception))

    def test_a_configuracao_nao_traz_senha_escrita(self):
        with open(os.path.join(PASTA, "configuration.yml"), encoding="utf-8") as arquivo:
            texto = arquivo.read()
        self.assertIn("${SODA_PASSWORD}", texto)
        self.assertNotIn("chamados:chamados", texto)

    def test_as_checagens_cobrem_o_essencial(self):
        with open(os.path.join(PASTA, "checks.yml"), encoding="utf-8") as arquivo:
            texto = arquivo.read()
        for trecho in ["duplicate_count(registro) = 0", "missing_count(registro) = 0", "invalid_count(hora) = 0", "invalid_count(dia_semana) = 0",
                       "invalid_count(gravidade) = 0", "invalid_count(grupo)", "min(vitimas_total) >= 0", "schema:", "Hora no futuro", "Volume diário", "Frescor"]:
            self.assertIn(trecho, texto)

    def test_as_checagens_so_leem(self):
        with open(os.path.join(PASTA, "checks.yml"), encoding="utf-8") as arquivo:
            texto = arquivo.read().lower()
        for proibido in ["insert ", "update ", "delete ", "drop ", "truncate ", "alter "]:
            self.assertNotIn(proibido, texto)


if __name__ == "__main__":
    unittest.main()
