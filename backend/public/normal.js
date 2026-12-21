"use strict";
// "O que é normal agora": compara o movimento com a média histórica por dia da semana e hora (a matriz `calor` da análise).
const Normal = (() => {
  // Paraná: UTC-3 o ano todo (sem horário de verão desde 2019).
  const local = (ms) => new Date(ms - 3 * 3600000);
  const porMinuto = (calor, ms) => {
    const d = local(ms);
    return calor[(d.getUTCDay() + 6) % 7][d.getUTCHours()] / 60; // 0 = segunda
  };
  const arredonda = (n) => Math.round(n * 100) / 100;

  // Quanto se espera nos últimos `minutos` minutos.
  function esperadoJanela(calor, agora, minutos) {
    let soma = 0;
    for (let m = 0; m < minutos; m++) soma += porMinuto(calor, agora - (m + 0.5) * 60000);
    return arredonda(soma);
  }

  // Quanto se espera desde a meia-noite (horário do Paraná) até agora.
  function esperadoHoje(calor, agora) {
    const d = local(agora);
    return esperadoJanela(calor, agora, d.getUTCHours() * 60 + d.getUTCMinutes());
  }

  // O acaso de uma contagem varia com a raiz do esperado; num dia entra ainda a variação de um dia para outro (~8%).
  // nivel: 0 dentro do normal (até 1,5 desvio), 1 um pouco fora (até 2,5), 2 bem fora.
  function classificar(real, esperado) {
    if (!(esperado > 0)) return null;
    const desvio = (real - esperado) / Math.sqrt(esperado * 1.3 + (0.08 * esperado) ** 2);
    const nivel = Math.abs(desvio) <= 1.5 ? 0 : Math.abs(desvio) <= 2.5 ? 1 : 2;
    return { nivel, sentido: real >= esperado ? "acima" : "abaixo", desvio, pct: Math.round(Math.abs(real / esperado - 1) * 100) };
  }

  // A média de todos os anos fica abaixo do nível de hoje (o volume cresce e varia com a estação): a matriz do
  // histórico dá a forma da semana, e o nível vem da média diária das últimas 4 semanas, como no modelo de previsão.
  function escalar(calor, porDia, mediaDia, janela = 28) {
    if (!(mediaDia > 0) || porDia.length < janela) return calor;
    const recente = porDia.slice(-janela).reduce((soma, [, n]) => soma + n, 0) / janela;
    const fator = recente / mediaDia;
    return calor.map((horas) => horas.map((v) => v * fator));
  }

  const frase = (c, real, esperado) => (c.nivel === 0 ? "dentro do normal" : `${c.sentido === "acima" ? "▲" : "▼"} ${c.pct}% ${c.sentido} do normal`);

  // Parte do navegador: baixa a matriz do estado todo e avisa a tela quando chegar.
  let calor = null;
  async function carregar(aoAtualizar) {
    const resposta = await fetch("/api/analise?municipio=", { headers: { "x-painel": "1" } }).catch(() => null);
    if (!resposta?.ok) return;
    const dados = await resposta.json().catch(() => null);
    if (dados?.calor) {
      calor = escalar(dados.calor, dados.porDia || [], dados.mediaDia);
      aoAtualizar?.();
    }
  }

  return { esperadoJanela, esperadoHoje, classificar, escalar, frase, carregar, calor: () => calor };
})();

if (typeof module !== "undefined") module.exports = Normal;
