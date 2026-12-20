"use strict";
// Mapas com Leaflet e OpenStreetMap. Textos vindos do site entram só por textContent.
const Mapa = (() => {
  const PARANA = [[-26.75, -54.65], [-22.5, -48.0]];
  let cidades = {};
  let clique = () => {};
  let geral = null;
  let camada = null;
  let mini = null;
  let marcador = null;
  let ultimaLista = [];
  let enquadrado = false;

  const chave = (nome) => nome.normalize("NFD").replace(/\p{Diacritic}/gu, "").toUpperCase().trim();
  const cor = () => getComputedStyle(document.documentElement).getPropertyValue("--serie").trim();

  function criarMapa(elemento, opcoes) {
    const mapa = L.map(elemento, opcoes);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(mapa);
    return mapa;
  }

  function desenhar(lista) {
    ultimaLista = lista;
    const elemento = document.getElementById("mapa");
    if (!elemento.offsetWidth) return; // visão escondida
    if (!geral) {
      geral = criarMapa(elemento);
      camada = L.layerGroup().addTo(geral);
    }
    geral.invalidateSize();
    if (!enquadrado) {
      geral.fitBounds(PARANA);
      enquadrado = true;
    }
    const totais = new Map();
    for (const o of lista) totais.set(o.municipio, (totais.get(o.municipio) || 0) + 1);
    camada.clearLayers();
    // Os maiores primeiro, para os pequenos ficarem por cima e clicáveis.
    for (const [nome, total] of [...totais].sort((a, b) => b[1] - a[1])) {
      const centro = cidades[chave(nome)];
      if (!centro) continue;
      const rotulo = document.createElement("span");
      rotulo.textContent = `${nome}: ${total}`;
      L.circleMarker(centro, { radius: Math.min(30, 5 + Math.sqrt(total) * 2), color: cor(), weight: 1.5, fillOpacity: 0.5 })
        .bindTooltip(rotulo)
        .on("click", () => clique(nome))
        .addTo(camada);
    }
  }

  function marcar(local) {
    marcador?.remove();
    marcador = L.circleMarker([local.lat, local.lon], { radius: local.preciso ? 9 : 16, color: cor(), weight: 3, fillOpacity: local.preciso ? 0.8 : 0.2 }).addTo(mini);
    mini.setView([local.lat, local.lon], local.preciso ? 16 : 12);
  }

  let atual = null;
  async function mostrarLocal(o) {
    atual = o.registro;
    const aviso = document.getElementById("d-precisao");
    const elemento = document.getElementById("d-mapa-area");
    if (!mini) {
      mini = criarMapa(elemento, { scrollWheelZoom: false });
      new ResizeObserver(() => mini.invalidateSize()).observe(elemento);
    }
    const centro = cidades[chave(o.municipio)];
    if (centro) marcar({ lat: centro[0], lon: centro[1], preciso: false });
    aviso.textContent = "Procurando o endereço…";
    const resposta = await fetch(`/api/local?registro=${encodeURIComponent(o.registro)}`, { headers: { "x-painel": "1" } }).catch(() => null);
    const local = resposta?.ok ? await resposta.json() : null;
    if (atual !== o.registro) return; // a pessoa já passou para outra
    if (local) marcar(local);
    aviso.textContent = local?.preciso ? "📍 Endereço localizado (confira antes de se deslocar)." : "⚠️ Local aproximado: centro da cidade.";
  }

  fetch("/api/municipios").then((r) => r.json()).then((dados) => {
    cidades = dados;
    desenhar(ultimaLista);
  });
  new ResizeObserver(() => desenhar(ultimaLista)).observe(document.getElementById("mapa"));

  return { desenhar, mostrarLocal, aoClicar: (funcao) => (clique = funcao) };
})();
