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

  const temp = (n) => (n === null ? "–" : `${n} °C`);

  function cidade(c) {
    const linhas = [
      [`${c.icone} ${temp(c.temperatura)}`, `${c.descricao}. Sensação de ${temp(c.sensacao)}.`],
      ["Hoje", `mínima ${temp(c.min)}, máxima ${temp(c.max)}; chuva de ${numero(c.chuvaDia ?? 0)} mm${c.probChuva === null ? "" : ` (${c.probChuva}% de chance)`}.`],
      ["Agora", `umidade ${c.umidade}%, vento de ${c.vento} km/h com rajadas de ${c.rajada} km/h, chuva de ${numero(c.chuva ?? 0)} mm na última hora.`],
    ];
    const lista = criar("ul", undefined, "tempo-lista");
    lista.append(...linhas.map(([nome, texto], i) => {
      const li = criar("li");
      li.append(criar(i === 0 ? "strong" : "b", nome), criar("span", ` ${texto}`));
      return li;
    }));
    return lista;
  }

  function estado(lista) {
    const tabela = criar("table", undefined, "tempo-tabela");
    const cab = criar("tr");
    cab.append(...["Cidade", "Agora", "Chuva hoje", "Vento"].map((t) => criar("th", t)));
    tabela.append(cab);
    for (const c of lista) {
      const linha = criar("tr");
      linha.append(
        criar("td", c.municipio), criar("td", `${c.icone} ${temp(c.temperatura)} · ${c.descricao}`),
        criar("td", `${numero(c.chuvaDia ?? 0)} mm`), criar("td", `${c.vento} km/h`),
      );
      tabela.append(linha);
    }
    return tabela;
  }

  async function carregar(municipio = "") {
    const este = ++pedido;
    const resposta = await fetch(`/api/clima?municipio=${encodeURIComponent(municipio)}`, { headers: { "x-painel": "1" } }).catch(() => null);
    if (este !== pedido) return; // outra escolha chegou antes
    // Sem internet ou com CLIMA=0, o card simplesmente não aparece.
    if (!resposta?.ok) { el("tempo").hidden = true; return; }
    const dados = await resposta.json();
    el("tempo").querySelector("h2").textContent = municipio ? `Tempo agora em ${dados.municipio}` : "Tempo agora nas principais cidades";
    el("tempo-conteudo").replaceChildren(dados.estado ? estado(dados.estado) : cidade(dados));
    el("tempo-nota").textContent = "Dados do Open-Meteo, atualizados a cada 10 minutos. Só as coordenadas das cidades são enviadas ao serviço.";
    el("tempo").hidden = false;
  }

  return { carregar };
})();
