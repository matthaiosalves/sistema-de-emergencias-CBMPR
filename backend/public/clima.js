"use strict";
// Card "Tempo agora" da Visão geral: o estado (principais cidades) ou o município escolhido.
// Vem do Open-Meteo pelo servidor local, que só envia as coordenadas.
const Clima = (() => {
  const el = (id) => document.getElementById(id);
  const numero = (n) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  let pedido = 0;
  let ultimo = null;
  let mapa = null;
  let camada = null;

  function criar(tag, texto, classe) {
    const e = document.createElement(tag);
    if (texto !== undefined) e.textContent = texto;
    if (classe) e.className = classe;
    return e;
  }

  const temp = (n) => (n === null || n === undefined ? "–" : `${n} °C`);

  function chip(partes, classe = "", dica = "", aoClicar = null) {
    const c = criar("span", undefined, `tempo-chip ${classe}`.trim());
    if (dica) c.title = dica;
    for (const [tag, texto] of partes) c.append(criar(tag, texto));
    if (aoClicar) {
      // Clicar abre a previsão do tempo; o teclado também alcança.
      c.classList.add("clicavel");
      c.tabIndex = 0;
      c.setAttribute("role", "button");
      c.onclick = aoClicar;
      c.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); aoClicar(); } };
    }
    return c;
  }

  // Quem tem chuva ou rajadas fortes previstas hoje, num aviso só.
  function avisoDoEstado(lista) {
    const com = (inicio) => lista.filter((c) => c.aviso?.startsWith(inicio)).map((c) => c.municipio);
    const partes = [["Chuva forte", com("Chuva")], ["Rajadas fortes", com("Rajadas")]].filter(([, nomes]) => nomes.length);
    return partes.length ? chip([["b", "⚠"], ["span", ` ${partes.map(([nome, nomes]) => `${nome} hoje em ${nomes.join(", ")}`).join(" · ")}`]], "tempo-aviso", "Abrir a previsão do tempo do estado", () => abrirEstado(lista)) : null;
  }

  function cidade(c) {
    const abrir = () => abrirCidade(c, [c]);
    const fatos = [
      chip([["strong", `${c.icone} ${temp(c.temperatura)}`], ["span", ` ${c.descricao} · sensação ${temp(c.sensacao)}`]], "tempo-principal", "Abrir a previsão do tempo", abrir),
      chip([["span", `mín ${temp(c.min)} · máx ${temp(c.max)}`]], "", "Mínima e máxima de hoje"),
      chip([["span", `chuva hoje ${numero(c.chuvaDia ?? 0)} mm${c.probChuva === null ? "" : ` (${c.probChuva}%)`}`]], "", "Chuva prevista para hoje e a chance de chover"),
      chip([["span", `vento ${c.vento} km/h · rajadas ${c.rajada} km/h`]], "", "Agora"),
      chip([["span", `umidade ${c.umidade}%`]], "", `Chuva na última hora: ${numero(c.chuva ?? 0)} mm`),
    ];
    return c.aviso ? [chip([["b", "⚠"], ["span", ` ${c.aviso}`]], "tempo-aviso"), ...fatos] : fatos;
  }

  function estado(lista) {
    const aviso = avisoDoEstado(lista);
    const cidades = lista.map((c) => chip(
      [["b", c.municipio], ["span", ` ${c.icone} ${temp(c.temperatura)}`], ...((c.chuvaDia ?? 0) >= 1 ? [["small", ` ${numero(c.chuvaDia)} mm`]] : [])],
      c.aviso ? "tempo-forte" : "", `${c.descricao}. Chuva hoje ${numero(c.chuvaDia ?? 0)} mm, vento ${c.vento} km/h. Clique para ver os próximos dias e o mapa.`,
      () => abrirCidade(c, lista),
    ));
    return aviso ? [aviso, ...cidades] : cidades;
  }


  // ---------- janela com a previsão do tempo ----------
  const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
  const diaCurto = (iso) => {
    const [a, m, d] = iso.split("-").map(Number);
    return `${SEMANA[new Date(a, m - 1, d).getDay()]} ${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
  };

  // Cor da bolinha pela chuva de hoje: quanto mais escura, mais chuva.
  function corDaChuva(mm) {
    if (mm >= 30) return "#7a1fa2";
    if (mm >= 15) return "#1b4fb3";
    if (mm >= 5) return "#2a78d6";
    if (mm >= 1) return "#5aa9e6";
    return "#9aa7b8";
  }

  function cartaoDoDia(d) {
    const forte = (d.chuva ?? 0) >= 30;
    const c = criar("div", undefined, `t-dia${forte ? " forte" : ""}`);
    c.append(
      criar("strong", diaCurto(d.dia)),
      criar("span", d.icone, "t-icone"),
      criar("span", `${d.max ?? "–"}° / ${d.min ?? "–"}°`, "t-temps"),
      criar("span", `${numero(d.chuva ?? 0)} mm${d.prob === null || d.prob === undefined ? "" : ` · ${d.prob}%`}`, "t-chuva"),
      criar("small", `rajadas ${d.rajada ?? "–"} km/h`),
    );
    c.title = `${d.descricao}. Chuva prevista ${numero(d.chuva ?? 0)} mm${forte ? " (forte: o modelo de previsão usa a chuva como fator)" : ""}.`;
    return c;
  }

  function desenharMapa(pontos, destaque) {
    const caixa = el("t-mapa");
    if (!mapa) {
      mapa = L.map(caixa, { scrollWheelZoom: false });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 12, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(mapa);
      camada = L.layerGroup().addTo(mapa);
    }
    mapa.invalidateSize();
    camada.clearLayers();
    for (const p of pontos) {
      const mm = p.chuvaDia ?? 0;
      const ponto = L.circleMarker([p.lat, p.lon], {
        radius: 9 + Math.min(14, mm / 2), color: p.municipio === destaque ? "#f2b705" : "#fff", weight: p.municipio === destaque ? 4 : 2,
        fillColor: corDaChuva(mm), fillOpacity: 0.8,
      });
      // Com várias cidades, o rótulo fixo é curto (para não se sobrepor); o nome completo aparece ao passar o mouse.
      const curto = pontos.length > 1 && p.municipio !== destaque;
      const rotulo = criar("span", curto ? `${p.icone} ${p.temperatura ?? "–"}°` : `${p.municipio} ${p.icone} ${temp(p.temperatura)}`);
      ponto.bindTooltip(rotulo, { permanent: true, direction: "top", offset: [0, -8] }).addTo(camada);
      ponto.bindPopup(criar("span", `${p.municipio}: ${p.descricao}, ${temp(p.temperatura)}, chuva hoje ${numero(p.chuvaDia ?? 0)} mm`));
    }
    const limites = L.latLngBounds(pontos.map((p) => [p.lat, p.lon]));
    if (pontos.length > 1) mapa.fitBounds(limites, { padding: [40, 40], maxZoom: 8 });
    else mapa.setView(limites.getCenter(), 9);
  }

  function abrirJanela({ titulo, sub, icone, agora, dias, pontos, destaque, centro }) {
    el("t-titulo").textContent = titulo;
    el("t-sub").textContent = sub;
    el("t-icone").textContent = icone;
    el("t-agora").replaceChildren(...agora);
    el("t-dias").replaceChildren(...dias.map(cartaoDoDia));
    const fortes = dias.filter((d) => (d.chuva ?? 0) >= 30).length;
    el("t-legenda").textContent = `Cor da bolinha: chuva de hoje (cinza: nada; azul claro: até 5 mm; azul: até 15 mm; azul escuro: até 30 mm; roxo: 30 mm ou mais).${fortes ? ` ${fortes} dia${fortes > 1 ? "s" : ""} com chuva forte nos próximos 7.` : ""}`;
    // O radar é um link para fora: só sai a coordenada, e só se a pessoa clicar.
    el("t-windy").href = `https://www.windy.com/${centro.lat.toFixed(2)}/${centro.lon.toFixed(2)}?${centro.lat.toFixed(2)},${centro.lon.toFixed(2)},8`;
    const janela = el("tempo-detalhes");
    if (!janela.open) janela.showModal();
    desenharMapa(pontos, destaque);
  }

  function abrirCidade(c, lista) {
    abrirJanela({
      titulo: `Tempo em ${c.municipio}`, sub: `Agora, às ${c.hora}`, icone: c.icone,
      agora: cidade(c).filter((x) => !x.classList.contains("tempo-aviso")).map((x) => { x.onclick = null; x.classList.remove("clicavel"); x.removeAttribute("role"); x.removeAttribute("tabindex"); return x; }),
      dias: c.dias, pontos: lista.filter((p) => p.lat !== undefined), destaque: c.municipio, centro: { lat: c.lat, lon: c.lon },
    });
  }

  function abrirEstado(lista) {
    const base = ultimo?.estado === lista ? ultimo.dias : lista[0].dias;
    const media = lista.reduce((s, c) => s + (c.temperatura ?? 0), 0) / lista.length;
    abrirJanela({
      titulo: "Tempo no Paraná", sub: `Principais cidades (${lista.length})`, icone: "🌎",
      agora: [chip([["strong", `🌡️ ${numero(media)} °C`], ["span", " média das principais cidades"]], "tempo-principal"),
        ...lista.map((c) => chip([["b", c.municipio], ["span", ` ${c.icone} ${temp(c.temperatura)} · chuva hoje ${numero(c.chuvaDia ?? 0)} mm`]]))],
      dias: base, pontos: lista, destaque: null, centro: { lat: -24.9, lon: -51.9 },
    });
  }

  function ligarJanela() {
    const janela = el("tempo-detalhes");
    el("t-fechar").onclick = () => janela.close();
    // Clicar fora (no fundo escurecido) também fecha.
    janela.addEventListener("click", (e) => { if (e.target === janela) janela.close(); });
    const titulo = el("tempo-titulo");
    titulo.classList.add("clicavel");
    titulo.tabIndex = 0;
    titulo.setAttribute("role", "button");
    const abrir = () => { if (ultimo) (ultimo.estado ? abrirEstado(ultimo.estado) : abrirCidade(ultimo, [ultimo])); };
    titulo.onclick = abrir;
    titulo.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); abrir(); } };
  }
  ligarJanela();

  async function carregar(municipio = "") {
    const este = ++pedido;
    const resposta = await fetch(`/api/clima?municipio=${encodeURIComponent(municipio)}`, { headers: { "x-painel": "1" } }).catch(() => null);
    if (este !== pedido) return; // outra escolha chegou antes
    // Sem internet ou com CLIMA=0, o card simplesmente não aparece.
    if (!resposta?.ok) { el("tempo").hidden = true; return; }
    const dados = await resposta.json();
    el("tempo-titulo").textContent = municipio ? `Tempo agora · ${dados.municipio}` : "Tempo agora";
    ultimo = dados;
    if (dados.estado) {
      // Esteira: a lista aparece duas vezes (a cópia só enfeita) para a faixa voltar ao começo sem salto.
      const copia = estado(dados.estado);
      for (const c of copia) { c.dataset.copia = "1"; c.tabIndex = -1; c.setAttribute("aria-hidden", "true"); }
      el("tempo-conteudo").replaceChildren(...estado(dados.estado), ...copia);
    } else {
      el("tempo-conteudo").replaceChildren(...cidade(dados));
    }
    el("tempo-titulo").title = "Dados do Open-Meteo, atualizados a cada 10 minutos. Só as coordenadas das cidades são enviadas ao serviço.";
    el("tempo").hidden = false;
  }

  return { carregar };
})();
