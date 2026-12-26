"use strict";
// Visão "Análise": o histórico do banco em achados, gráficos e previsão.
const Analise = (() => {
  const el = (id) => document.getElementById(id);
  const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  const SEMANA = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];
  const GRUPOS = [["Acidente de Transito", "Acidentes de trânsito", "#e08a00"], ["APH", "Atendimento médico", "#2a78d6"],
    ["Busca e Salvamento", "Busca e salvamento", "#0e8f83"], ["Incêndio", "Incêndios", "#d7261e"]];
  const instancias = new Map();
  let dados = null;
  let municipio = "";
  let pedido = 0;

  const variavel = (nome) => getComputedStyle(document.documentElement).getPropertyValue(nome).trim();
  const numero = (n) => n.toLocaleString("pt-BR");
  const data = (iso) => iso.split("-").reverse().join("/");
  const diaCurto = (iso) => `${SEMANA[(new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7]} ${data(iso).slice(0, 5)}`;

  function criar(tag, texto, classe) {
    const elemento = document.createElement(tag);
    if (texto !== undefined) elemento.textContent = texto;
    if (classe) elemento.className = classe;
    return elemento;
  }

  function grafico(id, opcoes) {
    if (!instancias.has(id)) {
      const instancia = echarts.init(el(id));
      new ResizeObserver(() => instancia.resize()).observe(el(id));
      instancias.set(id, instancia);
    }
    instancias.get(id).setOption(opcoes, true);
  }

  function base() {
    return {
      animationDuration: 300,
      textStyle: { fontFamily: 'system-ui, "Segoe UI", sans-serif' },
      tooltip: { renderMode: "richText", trigger: "axis", backgroundColor: variavel("--cartao"), borderColor: variavel("--linha"), textStyle: { color: variavel("--texto") } },
      grid: { left: 4, right: 8, top: 24, bottom: 2, containLabel: true },
    };
  }
  const eixo = () => ({ axisLine: { lineStyle: { color: variavel("--linha") } }, axisTick: { show: false }, axisLabel: { color: variavel("--fraco"), fontSize: 11 } });
  const valores = () => ({ ...eixo(), type: "value", axisLine: { show: false }, splitLine: { lineStyle: { color: variavel("--linha") } } });
  const barras = (categorias, serie, cor) => ({
    ...base(),
    xAxis: { ...eixo(), type: "category", data: categorias },
    yAxis: valores(),
    series: [{ type: "bar", name: "média por dia", data: serie, barMaxWidth: 28, itemStyle: { color: cor, borderRadius: [4, 4, 0, 0] } }],
  });

  const duas = (n) => n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
  // Graves e óbitos lado a lado: eventos raros, por isso a média por dia leva duas casas.
  const duplas = (categorias, graves, obitos) => ({
    ...base(),
    legend: { top: 0, textStyle: { color: variavel("--fraco") } },
    xAxis: { ...eixo(), type: "category", data: categorias },
    yAxis: valores(),
    series: [
      { type: "bar", name: "graves", data: graves, barMaxWidth: 20, itemStyle: { color: "#d7261e", borderRadius: [4, 4, 0, 0] } },
      { type: "bar", name: "óbitos", data: obitos, barMaxWidth: 20, itemStyle: { color: "#6b6470", borderRadius: [4, 4, 0, 0] } },
    ],
  });

  function achados(a) {
    const hora = (h) => (h === null ? "–" : `${h}h`);
    const pct = (p) => (p === null ? "–" : `${numero(p)}%`);
    const nomes = a.achados.nomesForaDaLista;
    return [
      ["Média por dia", numero(a.mediaDia)],
      ["Pico geral", hora(a.achados.picoGeral)],
      ["Pico dos acidentes de trânsito", hora(a.achados.picoTransito)],
      ["Graves no fim de semana", `${pct(a.achados.graveFimDeSemana)} (dia útil: ${pct(a.achados.graveDiaUtil)})`],
      ["Mês com mais fogo em vegetação", a.achados.mesPicoVegetacao ? MESES[a.achados.mesPicoVegetacao - 1] : "–"],
      ["Vítimas sem gravidade informada", numero(a.achados.semGravidade)],
      ["Nomes de cidade fora da lista oficial", numero(nomes.length), nomes.join(", ")],
    ];
  }

  const DIAS = ["segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado", "domingo"];

  // O histórico em frases, para não precisar interpretar os gráficos.
  function explicar(a, lugar) {
    if (!a.total) return ["Não há ocorrências no período para resumir."];
    const soma = (lista) => lista.reduce((s, n) => s + (n ?? 0), 0);
    const inteiro = (n) => numero(Math.round(n));
    const pico = a.achados.picoGeral;
    const frases = [`Em um dia comum há cerca de ${a.mediaDia < 10 ? numero(a.mediaDia) : inteiro(a.mediaDia)} ocorrências ${lugar}${pico === null ? "" : `, e a hora mais movimentada é a das ${pico}h`}.`];

    const [maisComum] = GRUPOS.map(([id, nome]) => [nome, soma(a.meses.grupos[id])]).sort((x, y) => y[1] - x[1]);
    if (maisComum[1] > 0) frases.push(`Entre os principais tipos, o mais frequente é: ${maisComum[0].toLowerCase()}.`);

    const porDia = a.calor.map(soma);
    const cheio = porDia.indexOf(Math.max(...porDia));
    const vazio = porDia.indexOf(Math.min(...porDia));
    if (porDia[cheio] > porDia[vazio]) frases.push(`O dia da semana com mais movimento é ${DIAS[cheio]}; o mais tranquilo, ${DIAS[vazio]}.`);

    const [extremo] = a.extremos;
    if (extremo) frases.push(`O dia mais cheio do período foi ${data(extremo.data)}, com ${numero(extremo.total)} ocorrências.`);

    const { mediaDia: media, semana } = a.gravidade;
    if (media.graves > 0 || media.obitos > 0) {
      const topo = semana.graves.indexOf(Math.max(...semana.graves));
      frases.push(`Em média há ${duas(media.graves)} ocorrências com vítima grave e ${duas(media.obitos)} com óbito por dia ${lugar}${Math.max(...semana.graves) > 0 ? `; os graves se concentram em ${DIAS[topo]}` : ""}.`);
    }

    const { graveFimDeSemana: fim, graveDiaUtil: util } = a.achados;
    if (fim !== null && util !== null) {
      const comparacao = Math.abs(fim - util) < 0.5 ? "quase o mesmo que" : fim > util ? "mais que" : "menos que";
      frases.push(`No fim de semana, ${numero(fim)}% dos casos com vítima são graves ou com óbito, ${comparacao} nos dias úteis (${numero(util)}%).`);
    }

    if (!municipio && a.taxas.length) frases.push(`Em proporção à população, quem mais registra é ${a.taxas[0].municipio}: ${numero(a.taxas[0].por100mil)} por 100 mil habitantes ao ano.`);
    const faltam = a.periodo.faltando.length;
    if (faltam) frases.push(`Atenção: ${faltam} dia(s) do período estão sem coleta e serão buscados de novo quando o monitor reiniciar.`);

    return frases;
  }

  function desenhar() {
    const a = dados;
    if (!a || !el("painel-analise").offsetWidth) return;
    el("a-conteudo").hidden = false;
    el("a-resumo").textContent = a.periodo.de
      ? `${municipio || "Paraná"}: ${numero(a.total)} ocorrências de ${data(a.periodo.de)} a ${data(a.periodo.ate)} (${a.periodo.dias} dias completos).`
      : "O banco ainda não tem dias completos.";

    el("a-explica").replaceChildren(...explicar(a, municipio ? `em ${municipio}` : "no Paraná").map((frase) => criar("li", frase)));

    el("a-achados").replaceChildren(...achados(a).map(([rotulo, valor, detalhe]) => {
      const item = criar("li");
      // Os nomes aparecem ao passar o mouse.
      if (detalhe) item.title = detalhe;
      item.append(criar("span", rotulo), criar("b", valor));
      return item;
    }));

    el("a-ir-previsao").onclick = () => document.querySelector('[data-aba="previsao"]').click();

    const sete = a.porDia.map((_, i) => {
      const janela = a.porDia.slice(Math.max(0, i - 6), i + 1);
      return Math.round((janela.reduce((s, [, n]) => s + n, 0) / janela.length) * 10) / 10;
    });
    grafico("a-dia", {
      ...base(),
      legend: { top: 0, right: 0, textStyle: { color: variavel("--texto") } },
      xAxis: { ...eixo(), type: "category", data: a.porDia.map(([d]) => data(d)) },
      yAxis: valores(),
      series: [
        { type: "line", name: "por dia", data: a.porDia.map(([, n]) => n), showSymbol: false, lineStyle: { width: 1 }, itemStyle: { color: "#9aa3b5" } },
        { type: "line", name: "média de 7 dias", data: sete, showSymbol: false, lineStyle: { width: 2 }, itemStyle: { color: variavel("--serie") } },
      ],
    });

    const escuro = document.documentElement.dataset.tema === "escuro";
    grafico("a-calor", {
      ...base(),
      tooltip: { ...base().tooltip, trigger: "item", formatter: (c) => `${SEMANA[c.value[1]]}, ${c.value[0]}h: ${numero(c.value[2])} por dia` },
      grid: { left: 4, right: 8, top: 4, bottom: 34, containLabel: true },
      xAxis: { ...eixo(), type: "category", data: Array.from({ length: 24 }, (_, h) => `${h}h`) },
      yAxis: { ...eixo(), type: "category", data: SEMANA, inverse: true },
      visualMap: {
        min: 0, max: Math.max(1, ...a.calor.flat()), orient: "horizontal", left: "center", bottom: 0, itemHeight: 90, itemWidth: 10,
        textStyle: { color: variavel("--fraco") }, inRange: { color: escuro ? ["#111a2e", "#3987e5", "#cfe2ff"] : ["#eef4fd", "#2a78d6", "#0b2f5e"] },
      },
      series: [{ type: "heatmap", data: a.calor.flatMap((horas, d) => horas.map((n, h) => [h, d, n])) }],
    });

    const ch = a.cidadeHora;
    document.getElementById("a-cartao-cidade-hora").hidden = !ch.cidades.length;
    if (ch.cidades.length) {
      const maximo = Math.max(1, ...ch.matriz.flat());
      grafico("a-cidade-hora", {
        ...base(),
        tooltip: { ...base().tooltip, trigger: "item", formatter: (c) => `${ch.cidades[c.value[1]]}, ${c.value[0]}h: ${numero(c.value[2])}% das ocorrências` },
        grid: { left: 4, right: 8, top: 4, bottom: 34, containLabel: true },
        xAxis: { ...eixo(), type: "category", data: Array.from({ length: 24 }, (_, h) => `${h}h`) },
        yAxis: { ...eixo(), type: "category", data: ch.cidades, inverse: true },
        visualMap: {
          min: 0, max: maximo, orient: "horizontal", left: "center", bottom: 0, itemHeight: 90, itemWidth: 10,
          textStyle: { color: variavel("--fraco") }, inRange: { color: escuro ? ["#111a2e", "#3987e5", "#cfe2ff"] : ["#eef4fd", "#2a78d6", "#0b2f5e"] },
        },
        series: [{ type: "heatmap", data: ch.matriz.flatMap((horas, c) => horas.map((n, h) => [h, c, n])) }],
      });
    }

    GRUPOS.forEach(([grupo, , cor], i) => grafico(`a-grupo-${i}`, barras(MESES, a.meses.grupos[grupo], cor)));
    grafico("a-gravidade-mes", duplas(MESES, a.gravidade.meses.graves, a.gravidade.meses.obitos));
    grafico("a-gravidade-semana", duplas(SEMANA, a.gravidade.semana.graves, a.gravidade.semana.obitos));
    grafico("a-vegetacao", barras(MESES, a.meses.vegetacao, "#d7261e"));

    const { tipos, informados, comMoto } = a.veiculos;
    grafico("a-veiculos", {
      ...base(),
      grid: { left: 4, right: 48, top: 4, bottom: 2, containLabel: true },
      xAxis: { type: "value", show: false },
      yAxis: { ...eixo(), type: "category", inverse: true, data: tipos.map(([nome]) => nome), axisLabel: { color: variavel("--texto"), fontSize: 11 } },
      series: [{ type: "bar", name: "veículos", data: tipos.map(([, n]) => n), barMaxWidth: 16, itemStyle: { color: "#e08a00", borderRadius: [0, 4, 4, 0] }, label: { show: true, position: "right", color: variavel("--texto"), fontSize: 11 } }],
    });
    el("a-veiculos-nota").textContent = `O site informa o veículo em ${numero(informados)}% dos acidentes. Entre esses, ${numero(comMoto)}% envolvem moto.`;

    const linha = (...textos) => {
      const tr = criar("tr");
      tr.append(...textos.map((t) => criar("td", t)));
      return tr;
    };
    el("a-cidades").replaceChildren(...(a.cidadesGraves.length
      ? a.cidadesGraves.map((c) => linha(c.municipio, numero(c.ocorrencias), `${numero(c.pct)}%`))
      : [linha("Poucos casos para calcular um percentual confiável.", "", "")]));
    el("a-taxas").replaceChildren(...a.taxas.map((c) => linha(c.municipio, numero(c.populacao), numero(c.ocorrencias), numero(c.por100mil))));
    el("a-vias").replaceChildren(...a.vias.map((v) => linha(v.via, v.municipio, numero(v.total))));
    const nomeGrupo = (g) => GRUPOS.find(([id]) => id === g)?.[1] || g;
    el("a-extremos").replaceChildren(...a.extremos.map((e) =>
      linha(`${data(e.data)} (${diaCurto(e.data).slice(0, 3)})`, numero(e.total), e.tipos.map(([g, n]) => `${nomeGrupo(g)} ${n}`).join(" · "))));
  }

  function semDados(mensagem) {
    dados = null;
    el("a-conteudo").hidden = true;
    esperando(false);
    el("a-resumo").textContent = mensagem;
  }

  // Aviso de carregando: anel girando na cor principal e linhas de espera, enquanto o banco calcula.
  function esperando(sim) {
    const aviso = el("a-resumo");
    if (sim) { aviso.dataset.carregando = "true"; aviso.setAttribute("role", "status"); }
    else { delete aviso.dataset.carregando; aviso.removeAttribute("role"); }
    el("a-esqueleto").hidden = !sim;
  }

  // Busca de novo ao abrir a visão ou trocar de município.
  async function carregar(cidade) {
    municipio = cidade;
    const meu = ++pedido;
    if (!dados) { el("a-resumo").textContent = "Calculando a análise…"; esperando(true); }
    const resposta = await fetch(`/api/analise?municipio=${encodeURIComponent(cidade)}`, { headers: { "x-painel": "1" } }).catch(() => null);
    const corpo = resposta?.ok ? await resposta.json() : null;
    if (meu !== pedido) return; // já há um pedido mais novo
    if (!corpo) {
      return semDados(resposta?.status === 404
        ? "Sem banco de dados. Suba com docker compose up -d para ver a análise."
        : "Não foi possível ler o banco. Confira se ele está no ar e abra a visão de novo.");
    }
    dados = corpo;
    esperando(false);
    desenhar();
  }

  // Linhas da planilha: o total de cada dia e os dias previstos.
  function tabela() {
    if (!dados) return null;
    return [["Dia", "Ocorrências", "Tipo"], ...dados.porDia.map(([d, n]) => [data(d), n, "registrado"])];
  }

  return { carregar, desenhar, tabela, dados: () => dados };
})();
