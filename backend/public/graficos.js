"use strict";
// Gráficos com Apache ECharts. O tooltip usa richText: desenhado no canvas, sem HTML.
const Graficos = (() => {
  const CORES = {
    claro: { "t-incendio": "#d7261e", "t-acidente": "#e08a00", "t-medico": "#2a78d6", "t-busca": "#0e8f83", "t-outros": "#8a7f7c" },
    escuro: { "t-incendio": "#e5484d", "t-acidente": "#c98500", "t-medico": "#3987e5", "t-busca": "#199e70", "t-outros": "#8a7f7c" },
  };
  const instancias = new Map();
  let clique = () => {};

  const variavel = (nome) => getComputedStyle(document.documentElement).getPropertyValue(nome).trim();

  function instancia(id) {
    if (!instancias.has(id)) {
      const elemento = document.getElementById(id);
      const grafico = echarts.init(elemento);
      // Também redimensiona quando a aba dos gráficos passa a ser exibida.
      new ResizeObserver(() => grafico.resize()).observe(elemento);
      grafico.on("click", (p) => {
        if (id === "g-municipio") clique("municipio", p.name);
        else clique("tipo", id === "g-tipo" ? p.name : p.seriesName);
      });
      instancias.set(id, grafico);
    }
    return instancias.get(id);
  }

  function desenhar(lista, { tipos, tipoDe, porTipo, municipios }) {
    const cores = CORES[document.documentElement.dataset.tema === "escuro" ? "escuro" : "claro"];
    const texto = variavel("--texto");
    const fraco = variavel("--fraco");
    const linha = variavel("--linha");
    const cartao = variavel("--cartao");
    const base = {
      animationDuration: 400,
      textStyle: { fontFamily: 'system-ui, "Segoe UI", sans-serif' },
      tooltip: { renderMode: "richText", backgroundColor: cartao, borderColor: linha, textStyle: { color: texto } },
    };
    const eixo = { axisLine: { lineStyle: { color: linha } }, axisTick: { show: false }, axisLabel: { color: fraco, fontSize: 11 } };

    // Últimas 24 horas, empilhado por tipo: o eixo termina na hora da ocorrência mais recente.
    const horaDe = (o) => Number(o.dataHora.slice(11, 13));
    const ultima = lista.length ? horaDe(lista[0]) : 23;
    const eixoHoras = Array.from({ length: 24 }, (_, i) => (ultima + 1 + i) % 24);
    const series = tipos.filter(({ nome }) => lista.some((o) => tipoDe(o) === nome)).map(({ nome, classe }) => {
      const horas = Array(24).fill(0);
      for (const o of lista) if (tipoDe(o) === nome) horas[eixoHoras.indexOf(horaDe(o))]++;
      return { name: nome, type: "bar", stack: "total", data: horas, itemStyle: { color: cores[classe], borderColor: cartao, borderWidth: 0.5 } };
    });
    instancia("g-hora").setOption({
      ...base,
      tooltip: { ...base.tooltip, trigger: "axis", axisPointer: { type: "shadow" } },
      grid: { left: 4, right: 4, top: 10, bottom: 2, containLabel: true },
      xAxis: { ...eixo, type: "category", data: eixoHoras.map((h) => `${h}h`) },
      yAxis: { ...eixo, type: "value", minInterval: 1, axisLine: { show: false }, splitLine: { lineStyle: { color: linha } } },
      series,
    }, true);

    // Divisão por tipo: a legenda mostra o valor, para não depender só da cor.
    const total = lista.length;
    const fatias = porTipo.map(([nome, value]) => ({ name: nome, value, itemStyle: { color: cores[tipos.find((t) => t.nome === nome).classe] } }));
    instancia("g-tipo").setOption({
      ...base,
      tooltip: { ...base.tooltip, formatter: (p) => `${p.name}\n${p.value} (${p.percent}%)` },
      legend: {
        orient: "vertical", right: 0, top: "middle", itemWidth: 10, itemHeight: 10, itemGap: 6, textStyle: { color: texto, fontSize: 12 },
        formatter: (nome) => `${nome}  ${fatias.find((f) => f.name === nome)?.value ?? ""}`,
      },
      title: { text: String(total), subtext: "total", left: "21.5%", top: "34%", textAlign: "center", itemGap: 0, textStyle: { color: texto, fontSize: 18 }, subtextStyle: { color: fraco, fontSize: 11 } },
      series: [{ type: "pie", radius: ["52%", "78%"], center: ["22%", "50%"], label: { show: false }, itemStyle: { borderColor: cartao, borderWidth: 2 }, data: fatias }],
    }, true);

    instancia("g-municipio").setOption({
      ...base,
      grid: { left: 4, right: 34, top: 0, bottom: 0, containLabel: true },
      xAxis: { type: "value", show: false },
      yAxis: { ...eixo, type: "category", inverse: true, data: municipios.map(([nome]) => nome), axisLine: { show: false }, axisLabel: { color: texto, fontSize: 11, width: 130, overflow: "truncate" } },
      series: [{
        type: "bar", barMaxWidth: 14, data: municipios.map(([, n]) => n), cursor: "pointer",
        itemStyle: { color: variavel("--serie"), borderRadius: [0, 4, 4, 0] },
        label: { show: true, position: "right", color: texto, fontSize: 11 },
      }],
    }, true);
  }

  return { desenhar, aoClicar: (funcao) => (clique = funcao) };
})();
