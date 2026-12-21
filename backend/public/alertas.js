"use strict";
// Vários alertas da previsão apontando para o mesmo lado são um padrão (uma semana de calor, por exemplo):
// o resumo conta isso numa frase só, na frente dos alertas de cada dia.
const Alertas = (() => {
  const PESO = { atencao: 1, alto: 2, critico: 3 };
  const MINIMO = 3; // menos que isso não é padrão
  const MAIORIA = 0.6; // um motivo só vale se aparece em pelo menos 60% dos dias

  function resumir(alertas) {
    const acima = alertas.filter((a) => a.pct > 0);
    const abaixo = alertas.filter((a) => a.pct < 0);
    const [sentido, grupo] = acima.length >= abaixo.length ? ["acima", acima] : ["abaixo", abaixo];
    if (grupo.length < MINIMO) return null;

    const porDia = [...grupo].sort((a, b) => a.dia.localeCompare(b.dia));
    const tamanho = (a) => Math.abs(a.pct);
    const pico = porDia.reduce((melhor, a) => (tamanho(a) > tamanho(melhor) ? a : melhor));
    const nivel = grupo.reduce((melhor, a) => ((PESO[a.nivel] || 0) > (PESO[melhor] || 0) ? a.nivel : melhor), "atencao");

    const contagem = new Map();
    for (const a of grupo) {
      const motivo = a.fatores?.[0]?.nome;
      if (motivo) contagem.set(motivo, (contagem.get(motivo) || 0) + 1);
    }
    const [motivo, vezes] = [...contagem].sort((a, b) => b[1] - a[1])[0] || [null, 0];

    return {
      sentido, nivel, total: grupo.length,
      de: porDia[0].dia, ate: porDia[porDia.length - 1].dia,
      min: Math.min(...grupo.map(tamanho)), max: Math.max(...grupo.map(tamanho)),
      pico: pico.dia,
      fator: vezes / grupo.length >= MAIORIA ? motivo : null,
    };
  }

  return { resumir };
})();

if (typeof module !== "undefined") module.exports = Alertas;
