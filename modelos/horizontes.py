"""Quanto confiar em cada dia à frente (1 a 7 dias).

O teste do modelo olha só 2 dias de antecedência, mas o painel mostra 7. Aqui o modelo é refeito, para cada distância h,
como seria na vida real: só com o total até h dias antes e com a previsão do tempo que existia h dias antes do dia
(`previous_dayN` do Open-Meteo), nunca o tempo que de fato fez. Daí saem o erro de cada distância, a comparação com a
conta simples (mesmo dia da semana nas últimas semanas) e a faixa de 80% de cada distância, em vez de abrir a faixa
de 2 dias pela raiz da distância (que dava faixa larga demais: 93% a 99% de acerto onde o alvo era 80%).
"""
import numpy as np
import pandas as pd

from conferencia import nivel_de_construcao
from diario import _prever, _variaveis

HORIZONTES = range(1, 8)
DIAS_TESTE = 180        # dias conferidos por distância (meio ano: dá uns 180 erros por distância para os quantis)
CORRECAO_DESDE = 6      # nas distâncias de 6 e 7 dias o clima previsto erra muito e o modelo subestima: corrige-se pelo erro recente
ALFA_CORRECAO = 0.02


def _erros_da_distancia(total, observado, clima_previsto, h, dias_teste):
    serie = total.reindex(total.index.append(pd.date_range(total.index[-1] + pd.Timedelta(days=1), periods=7)))
    base = _variaveis(serie, observado, h)
    no_tempo_previsto = observado.copy()
    no_tempo_previsto.update(clima_previsto)
    previsto_x = _variaveis(serie, no_tempo_previsto, h)
    x = base.loc[total.index].dropna()
    previsto_x = previsto_x.loc[x.index]
    dias = x.index[-dias_teste:]
    modelo, simples = {}, {}
    for i in range(0, len(dias), 7):
        bloco = dias[i:i + 7]
        treino = x.index[x.index <= bloco[0] - pd.Timedelta(days=h)]
        junto = pd.concat([x.loc[treino], previsto_x.loc[bloco]])
        modelo.update(zip(bloco, _prever(junto, total, treino, bloco)[0]))
        simples.update(zip(bloco, previsto_x.loc[bloco, "media_semanas"]))
    previsto = pd.Series(modelo)
    return previsto, pd.Series(simples), total.reindex(previsto.index)


def faixa_relativa(previsto, real, nivel=0.8):
    """Quantis do erro relativo (real / previsto − 1): é o que dá a faixa de cada distância."""
    razao = (real / previsto - 1).dropna()
    cauda = (1 - nivel_de_construcao(nivel)) / 2
    baixo, alto = np.quantile(razao, [cauda, 1 - cauda])
    return float(min(baixo, -0.01)), float(max(alto, 0.01))  # nunca uma faixa de largura zero


def correcao_recente(previsto, real, h, alfa=ALFA_CORRECAO):
    """Erro médio recente (média exponencial) só com dias que já eram conhecidos h dias antes: não olha o futuro."""
    erro = real - previsto
    return float(erro.ewm(alpha=alfa).mean().iloc[-1]) if len(erro) else 0.0


def por_horizonte(total, observado, clima_por_h, dias_teste=DIAS_TESTE, horizontes=HORIZONTES):
    """`clima_por_h`: {h: clima que se previa h dias antes}. Devolve {h: estatísticas}."""
    saida = {}
    for h in horizontes:
        if h not in clima_por_h:
            continue
        previsto, simples, real = _erros_da_distancia(total, observado, clima_por_h[h], h, dias_teste)
        corrigir = h >= CORRECAO_DESDE
        # A correção de cada dia usa só erros de dias já conhecidos h dias antes (shift(h)): a conferência não olha o futuro.
        ajuste = (real - previsto).ewm(alpha=ALFA_CORRECAO).mean().shift(h).fillna(0) if corrigir else 0.0
        final = previsto + ajuste
        erro = real - final
        baixo, alto = faixa_relativa(final, real)
        saida[h] = {
            "h": h, "dias": int(len(erro)),
            "erro": round(float(erro.abs().mean()), 1), "vies": round(float(erro.mean()), 1),
            "erroSimples": round(float((real - simples).abs().mean()), 1),
            "baixo": baixo, "alto": alto,
            # Para os dias futuros, todos os erros até ontem já são conhecidos: vale a média exponencial inteira.
            "correcao": round(correcao_recente(previsto, real, h), 1) if corrigir else 0.0,
            "erroSemCorrecao": round(float((real - previsto).abs().mean()), 1) if corrigir else None,
        }
        saida[h]["ganhoPct"] = round(100 * (1 - saida[h]["erro"] / saida[h]["erroSimples"]))
        saida[h]["largura"] = round(float(((alto - baixo) * final).mean()))
    return saida


def refinar(resultado, estatisticas, antes_do_primeiro_dia=None):
    """Troca a faixa de raiz-do-horizonte pela faixa de cada distância e corrige as distâncias longas.

    `resultado` é o que `prever_diario` devolve (futuro, intervalos). Os dias futuros são a distância 1, 2, ..., 7."""
    futuro, intervalos, explicacao = dict(resultado["futuro"]), {}, {d: dict(e) for d, e in resultado["explicacao"].items()}
    for h, dia in enumerate(futuro, start=1):
        e = estatisticas.get(h)
        if e:
            futuro[dia] = round(futuro[dia] + e["correcao"], 1)
            valor = futuro[dia]
            intervalos[dia] = [round(max(0.0, valor * (1 + e["baixo"])), 1), round(valor * (1 + e["alto"]), 1)]
            if e["correcao"] and dia in explicacao:
                # A explicação do dia continua fechando: base + fatores = total.
                explicacao[dia]["total"] = round(explicacao[dia]["total"] + e["correcao"], 1)
                explicacao[dia]["fatores"] = sorted(explicacao[dia]["fatores"] + [
                    {"nome": "Correção da distância", "efeito": e["correcao"], "nivel": True,
                     "detalhe": f"o tempo previsto a {h} dias erra muito; o modelo costuma ficar {abs(e['correcao']):.0f} abaixo".replace(
                         "abaixo", "abaixo" if e["correcao"] > 0 else "acima")}], key=lambda f: -abs(f["efeito"]))
        else:
            intervalos[dia] = resultado["intervalos"][dia]
    return futuro, intervalos, explicacao


def para_o_painel(estatisticas):
    return [{k: (round(v, 3) if isinstance(v, float) and k in ("baixo", "alto") else v) for k, v in estatisticas[h].items()}
            for h in sorted(estatisticas)]
