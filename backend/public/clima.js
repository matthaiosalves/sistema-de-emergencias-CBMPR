"use strict";
// Card "Tempo agora" da Visão geral: o estado (principais cidades) ou o município escolhido.
// Vem do Open-Meteo pelo servidor local, que só envia as coordenadas.
const Clima = (() => {
  const el = (id) => document.getElementById(id);
  const numero = (n) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  let pedido = 0;

  function criar(tag, texto, classe) {
    const e = document.createElement(tag);
    if (texto !== undefined) e.textContent = texto;
    if (classe) e.className = classe;
    return e;
  }

  const temp = (n) => (n === null || n === undefined ? "–" : `${n} °C`);

  function chip(partes, classe = "", dica = "") {
    const c = criar("span", undefined, `tempo-chip ${classe}`.trim());
    if (dica) c.title = dica;
    for (const [tag, texto] of partes) c.append(criar(tag, texto));
    return c;
  }

  // Quem tem chuva ou rajadas fortes previstas hoje, num aviso só.
  function avisoDoEstado(lista) {
    const com = (inicio) => lista.filter((c) => c.aviso?.startsWith(inicio)).map((c) => c.municipio);
    const partes = [["Chuva forte", com("Chuva")], ["Rajadas fortes", com("Rajadas")]].filter(([, nomes]) => nomes.length);
    return partes.length ? chip([["b", "⚠"], ["span", ` ${partes.map(([nome, nomes]) => `${nome} hoje em ${nomes.join(", ")}`).join(" · ")}`]], "tempo-aviso") : null;
  }

  function cidade(c) {
    const fatos = [
      chip([["strong", `${c.icone} ${temp(c.temperatura)}`], ["span", ` ${c.descricao} · sensação ${temp(c.sensacao)}`]], "tempo-principal"),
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
      c.aviso ? "tempo-forte" : "", `${c.descricao}. Chuva hoje ${numero(c.chuvaDia ?? 0)} mm, vento ${c.vento} km/h.`,
    ));
    return aviso ? [aviso, ...cidades] : cidades;
  }

  async function carregar(municipio = "") {
    const este = ++pedido;
    const resposta = await fetch(`/api/clima?municipio=${encodeURIComponent(municipio)}`, { headers: { "x-painel": "1" } }).catch(() => null);
    if (este !== pedido) return; // outra escolha chegou antes
    // Sem internet ou com CLIMA=0, o card simplesmente não aparece.
    if (!resposta?.ok) { el("tempo").hidden = true; return; }
    const dados = await resposta.json();
    el("tempo-titulo").textContent = municipio ? `Tempo agora · ${dados.municipio}` : "Tempo agora";
    el("tempo-conteudo").replaceChildren(...(dados.estado ? estado(dados.estado) : cidade(dados)));
    el("tempo-titulo").title = "Dados do Open-Meteo, atualizados a cada 10 minutos. Só as coordenadas das cidades são enviadas ao serviço.";
    el("tempo").hidden = false;
  }

  return { carregar };
})();
