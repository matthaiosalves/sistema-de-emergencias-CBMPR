"use strict";
// Visão "Batalhões": contatos copiados das páginas oficiais (batalhoes.json).
const Batalhoes = (() => {
  const el = (id) => document.getElementById(id);
  const chave = (texto) => texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toUpperCase().trim();
  let dados = null;
  let ocorrencias = [];
  let busca = "";

  function criar(tag, texto, classe) {
    const elemento = document.createElement(tag);
    if (texto !== undefined) elemento.textContent = texto;
    if (classe) elemento.className = classe;
    return elemento;
  }

  function link(texto, endereco) {
    const a = criar("a", texto);
    a.href = endereco;
    if (!endereco.startsWith("tel:")) {
      a.target = "_blank";
      a.rel = "noreferrer";
    }
    return a;
  }

  function cartao(u) {
    const item = criar("article", undefined, "unidade cartao");
    item.dataset.busca = chave(`${u.nome} ${u.cidade} ${u.endereco}`);
    item.append(criar("h3", `${u.nome} · ${u.cidade}`));
    if (u.endereco) item.append(criar("p", `📍 ${u.endereco}`));
    else item.append(criar("p", "A página oficial não informa endereço nem telefone."));

    const contatos = criar("p", undefined, "contatos");
    for (const numero of u.telefones) contatos.append(link(numero, `tel:${numero.replace(/\D/g, "")}`));
    if (u.whatsapp) contatos.append(link(`WhatsApp ${u.whatsapp}`, `https://wa.me/55${u.whatsapp.replace(/\D/g, "")}`));
    item.append(contatos);
    if (u.obs) item.append(criar("p", `⚠️ ${u.obs}`, "a-nota"));

    // Liga com o painel: quantas ocorrências a unidade atendeu (o site chama cada uma de OBM).
    const total = ocorrencias.filter((o) => chave(o.obm || "") === chave(u.nome)).length;
    if (total) item.append(criar("p", `🚨 ${total} ocorrência${total > 1 ? "s" : ""} nas últimas 24h`, "atendidas"));

    const rodape = criar("p", undefined, "contatos");
    if (u.endereco) rodape.append(link("Ver no mapa", `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${u.endereco}, ${u.cidade}, PR`)}`));
    rodape.append(link("Página oficial", u.fonte));
    item.append(rodape);
    return item;
  }

  function filtrar() {
    for (const item of el("b-lista").children) item.hidden = !item.dataset.busca.includes(chave(busca));
  }

  async function desenhar(lista, texto) {
    ocorrencias = lista;
    busca = texto;
    if (!dados) {
      const resposta = await fetch("/batalhoes.json").catch(() => null);
      if (!resposta?.ok) return;
      dados = await resposta.json();
      el("b-nota").textContent = `Copiado das páginas oficiais em ${dados.conferidoEm}. Os contatos podem mudar: confira na página da unidade.`;
    }
    el("b-lista").replaceChildren(...dados.unidades.map(cartao));
    filtrar();
  }

  return { desenhar };
})();
