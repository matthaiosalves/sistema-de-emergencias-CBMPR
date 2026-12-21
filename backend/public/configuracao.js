"use strict";
// Aba "Configurações": liga e desliga o Discord, troca o webhook e muda o intervalo, sem reiniciar o monitor.
// A URL do webhook é segredo: o navegador só recebe os últimos caracteres dela.
const Configuracao = (() => {
  const el = (id) => document.getElementById(id);
  let dados = null;

  const aviso = (texto, erro = false) => {
    el("cfg-aviso").textContent = texto;
    el("cfg-aviso").dataset.erro = String(erro);
  };

  async function chamar(metodo, caminho, corpo) {
    const cabecalhos = { "x-painel": "1", ...(corpo && { "content-type": "application/json" }) };
    const resposta = await fetch(caminho, { method: metodo, headers: cabecalhos, body: corpo && JSON.stringify(corpo) }).catch(() => null);
    if (!resposta) throw new Error("O monitor não respondeu.");
    const json = await resposta.json().catch(() => ({}));
    if (!resposta.ok) throw new Error(json.erro || `Erro ${resposta.status}.`);
    return json;
  }

  function desenhar() {
    const d = dados.discord;
    el("cfg-discord").checked = d.ativo;
    el("cfg-discord").disabled = !d.configurado;
    el("cfg-estado").textContent = d.ativo ? `Ligado. O webhook termina em …${d.final}.`
      : d.configurado ? `Desligado. Há um webhook guardado, que termina em …${d.final}.`
        : "Sem webhook: cole a URL abaixo para poder ligar.";
    el("cfg-estado").dataset.ativo = String(d.ativo);
    el("cfg-testar").disabled = !d.configurado;
    el("cfg-remover").hidden = !d.configurado;
    el("cfg-intervalo").min = dados.minimoS;
    el("cfg-intervalo").max = dados.maximoS;
    el("cfg-intervalo").value = dados.intervaloS;
  }

  async function salvar(pedido, sucesso) {
    try {
      dados = await chamar("PUT", "/api/configuracao", pedido);
      aviso(sucesso);
    } catch (erro) {
      aviso(erro.message, true);
    }
    desenhar();
  }

  async function carregar() {
    try {
      dados = await chamar("GET", "/api/configuracao");
      desenhar();
    } catch (erro) {
      aviso(erro.message, true);
    }
  }

  el("cfg-discord").onchange = (e) => salvar({ discordAtivo: e.target.checked },
    e.target.checked ? "Discord ligado. Só as ocorrências mais recentes vão ao canal de uma vez." : "Discord desligado. As mensagens aparecem só no log do monitor.");
  el("cfg-form-webhook").onsubmit = async (e) => {
    e.preventDefault();
    const url = el("cfg-webhook").value.trim();
    if (!url) return aviso("Cole a URL do webhook.", true);
    await salvar({ webhook: url }, "Webhook salvo.");
    if (el("cfg-aviso").dataset.erro === "false") el("cfg-webhook").value = "";
  };
  el("cfg-remover").onclick = () => salvar({ webhook: "" }, "Webhook removido. O envio ao Discord foi desligado.");
  el("cfg-testar").onclick = async () => {
    aviso("Enviando a mensagem de teste…");
    try {
      await chamar("POST", "/api/configuracao/testar");
      aviso("Mensagem de teste enviada. Confira o canal do Discord.");
    } catch (erro) {
      aviso(`Não foi possível enviar: ${erro.message}`, true);
    }
  };
  el("cfg-form-intervalo").onsubmit = (e) => {
    e.preventDefault();
    const valor = Number(el("cfg-intervalo").value);
    if (!Number.isInteger(valor) || valor < Number(el("cfg-intervalo").min)) {
      return aviso(`O intervalo precisa ser entre ${el("cfg-intervalo").min} e ${el("cfg-intervalo").max} segundos.`, true);
    }
    return salvar({ intervaloS: valor }, `Intervalo de ${valor} s salvo. A próxima consulta já usa o novo valor.`);
  };

  return { carregar };
})();
