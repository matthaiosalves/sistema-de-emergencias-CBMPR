"use strict";
// Todo texto vindo do site entra na página por textContent, nunca como HTML.
const $ = (id) => document.getElementById(id);
const TITULO = document.title;
const TIPOS = [
  ["Incêndio", "🔥", /^inc[êe]ndio/i],
  ["Acidente de trânsito", "🚗", /^acidente/i],
  ["Atendimento médico", "🚑", /^aph/i],
  ["Busca e salvamento", "🛟", /busca|salvamento/i],
  ["Outros", "🚨", /./],
];
const tipoDe = (o) => TIPOS.find(([, , padrao]) => padrao.test(o.natureza)) || TIPOS[TIPOS.length - 1];

let ocorrencias = [];
let conhecidas = null; // registros já vistos por esta aba
const destacadas = new Set();
let estado = null;
let naoVistas = 0;
let audio = null;
let alertasAtivos = localStorage.getItem("alertas") === "true";

function criar(tag, texto, classe) {
  const elemento = document.createElement(tag);
  if (texto !== undefined) elemento.textContent = texto;
  if (classe) elemento.className = classe;
  return elemento;
}

// ---------- filtros ----------
function passa(o) {
  const busca = $("busca").value.trim().toLowerCase();
  return (!$("municipio").value || o.municipio === $("municipio").value)
    && (!$("tipo").value || tipoDe(o)[0] === $("tipo").value)
    && (!busca || `${o.endereco} ${o.natureza} ${o.registro}`.toLowerCase().includes(busca));
}

function preencherOpcoes(select, valores) {
  const atual = select.value;
  const todos = [...new Set([...valores, atual].filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  select.replaceChildren(new Option("Todos", ""), ...todos.map((v) => new Option(v, v)));
  select.value = atual;
}

// ---------- desenho ----------
function instante(o) {
  const partes = /(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})/.exec(o.dataHora);
  if (!partes) return 0;
  const [, dia, mes, ano, hora, minuto] = partes;
  return Date.parse(`${ano}-${mes}-${dia}T${hora}:${minuto}:00-03:00`);
}

function contar(lista, chave) {
  const total = new Map();
  for (const item of lista) total.set(chave(item), (total.get(chave(item)) || 0) + 1);
  return [...total].sort((a, b) => b[1] - a[1]);
}

function barras(alvo, dados) {
  const maior = Math.max(1, ...dados.map(([, n]) => n));
  alvo.replaceChildren(...dados.map(([nome, n]) => {
    const linha = criar("div");
    linha.title = `${nome}: ${n}`;
    const trilho = criar("span");
    const barra = criar("i");
    barra.style.width = `${(n / maior) * 100}%`;
    trilho.append(barra);
    linha.append(criar("span", nome), trilho, criar("b", n));
    return linha;
  }));
  if (!dados.length) alvo.textContent = "Sem dados.";
}

function colunas(alvo, lista) {
  const ultimoDia = lista.length ? lista[0].dataHora.slice(0, 10) : "";
  const horas = Array(24).fill(0);
  for (const o of lista) if (o.dataHora.startsWith(ultimoDia)) horas[Number(o.dataHora.slice(11, 13))]++;
  const maior = Math.max(1, ...horas);
  alvo.replaceChildren(...horas.map((n, hora) => {
    const coluna = criar("div");
    coluna.title = `${hora}h: ${n} ocorrência(s)`;
    const barra = criar("i");
    barra.style.height = `${(n / maior) * 85}%`;
    coluna.append(barra, criar("span", hora % 6 === 0 ? `${hora}h` : ""));
    return coluna;
  }));
}

function celula(texto, rotulo) {
  const td = criar("td", texto);
  if (rotulo && texto) td.dataset.rotulo = rotulo;
  return td;
}

function desenhar() {
  const lista = ocorrencias.filter(passa);
  $("kpi-total").textContent = lista.length;
  $("kpi-hora").textContent = lista.filter((o) => Date.now() - instante(o) <= 3600000).length;
  $("kpi-vitimas").textContent = lista.filter((o) => o.vitimas.total > 0).length;
  colunas($("g-hora"), lista);
  barras($("g-tipo"), contar(lista, (o) => tipoDe(o)[0]));
  barras($("g-municipio"), contar(lista, (o) => o.municipio).slice(0, 8));

  const visiveis = lista.slice(0, 300);
  $("contagem").textContent = lista.length > visiveis.length ? `(300 mais recentes de ${lista.length})` : `(${lista.length})`;
  $("linhas").replaceChildren(...visiveis.map((o) => {
    const linha = criar("tr", undefined, destacadas.has(o.registro) ? "nova" : "");
    const natureza = celula(`${tipoDe(o)[1]} ${o.natureza}`);
    if (o.veiculos) natureza.title = o.veiculos;
    const { total, gravidade } = o.vitimas;
    const vitimas = total ? `${total}${gravidade ? ` (${gravidade})` : ""}` : "";
    linha.append(celula(o.dataHora), natureza, celula(o.municipio), celula(o.endereco), celula(vitimas, "Vítimas"), celula(o.registro, "Registro"));
    return linha;
  }));
}

const ROTULOS = { aguardando: "⏸ Aguardando", rodando: "⏳ Executando", ok: "✅ Concluído", erro: "❌ Falhou" };
const UNIDADE = { extrair: "extraídas", transformar: "novas", carregar: "enviadas" };

function desenharEstado() {
  for (const [nome, etapa] of Object.entries(estado.etapas)) {
    const cartao = $(`etapa-${nome}`);
    cartao.className = `etapa ${etapa.status}`;
    cartao.querySelector("strong").textContent = ROTULOS[etapa.status];
    cartao.querySelector("span").textContent = etapa.status === "ok" ? `${etapa.total} ${UNIDADE[nome]} · ${etapa.ms} ms` : "";
  }
  $("destino").textContent = estado.simulacao ? "Simulação (sem webhook)" : "Discord";
  $("kpi-enviadas").textContent = estado.simulacao ? "–" : estado.enviadas;

  const ultima = estado.execucoes[0];
  $("aviso").hidden = !ultima?.erro;
  $("aviso").textContent = ultima?.erro ? `⚠️ A última consulta falhou: ${ultima.erro}` : "";

  $("execucoes").replaceChildren(...estado.execucoes.map((e) => {
    const linha = criar("tr");
    const resultado = celula(e.erro ? `❌ ${e.erro}` : "✅ OK");
    if (e.erro) resultado.className = "falhou";
    linha.append(
      celula(new Date(e.inicio).toLocaleTimeString("pt-BR")),
      celula(`${(e.ms / 1000).toFixed(1)} s`, "Duração"),
      celula(String(e.extraidas), "Extraídas"), celula(String(e.novas), "Novas"), celula(String(e.enviadas), "Enviadas"),
      resultado,
    );
    return linha;
  }));
}

function relogio() {
  if (!estado) return;
  const falta = estado.proximaEm && Math.max(0, Math.round((estado.proximaEm - Date.now()) / 1000));
  $("proxima").textContent = estado.proximaEm ? `· próxima consulta em ${falta}s` : "· consultando…";
}

// ---------- alertas ----------
function tocar() {
  audio ??= new AudioContext();
  audio.resume();
  [880, 660, 880].forEach((frequencia, i) => {
    const oscilador = audio.createOscillator();
    const volume = audio.createGain();
    const inicio = audio.currentTime + i * 0.22;
    oscilador.frequency.value = frequencia;
    volume.gain.setValueAtTime(0.25, inicio);
    volume.gain.exponentialRampToValueAtTime(0.001, inicio + 0.2);
    oscilador.connect(volume).connect(audio.destination);
    oscilador.start(inicio);
    oscilador.stop(inicio + 0.2);
  });
}

function toast(titulo, texto) {
  const caixa = criar("div", undefined, "toast");
  caixa.append(criar("strong", titulo), criar("span", texto));
  caixa.onclick = () => caixa.remove();
  $("toasts").append(caixa);
  while ($("toasts").children.length > 4) $("toasts").firstChild.remove();
  setTimeout(() => caixa.remove(), 12000);
}

function notificar(titulo, texto, id) {
  toast(titulo, texto);
  if (alertasAtivos && window.Notification?.permission === "granted") {
    const aviso = new Notification(titulo, { body: texto, tag: id });
    aviso.onclick = () => { window.focus(); aviso.close(); };
  }
}

function marcarAba() {
  document.title = naoVistas ? `(${naoVistas}) ${TITULO}` : TITULO;
  const cor = naoVistas ? "%23d03b3b" : "%232a78d6";
  $("favicon").href = `data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'><circle cx='8' cy='8' r='7' fill='${cor}'/></svg>`;
}

function alertar(novas) {
  if (!novas.length) return;
  for (const o of novas) destacadas.add(o.registro);
  if (document.hidden) naoVistas += novas.length;
  marcarAba();
  if (alertasAtivos) tocar();
  if (novas.length > 3) {
    notificar(`🚨 ${novas.length} novas ocorrências`, [...new Set(novas.map((o) => o.municipio))].slice(0, 6).join(", "), "lote");
  } else {
    for (const o of novas) notificar(`${tipoDe(o)[1]} ${o.natureza}`, `${o.municipio} · ${o.endereco}`, o.registro);
  }
}

function botaoAlertas() {
  $("alertas").setAttribute("aria-pressed", String(alertasAtivos));
  $("alertas").textContent = alertasAtivos ? "🔔 Alertas ativos" : "🔕 Ativar alertas";
}

// ---------- ligações ----------
$("alertas").onclick = async () => {
  alertasAtivos = !alertasAtivos;
  localStorage.setItem("alertas", String(alertasAtivos));
  botaoAlertas();
  if (!alertasAtivos) return;
  tocar();
  const permissao = window.Notification ? await Notification.requestPermission() : "indisponível";
  if (permissao !== "granted") toast("Notificação do sistema bloqueada", "O som e os avisos na página continuam funcionando.");
};
$("testar").onclick = () => {
  tocar();
  notificar("🔥 Teste de alerta", "É assim que uma nova ocorrência vai aparecer.", "teste");
};
$("atualizar").onclick = async () => {
  const resposta = await fetch("/api/atualizar", { method: "POST", headers: { "x-painel": "1" } }).catch(() => null);
  if (!resposta?.ok) toast("Não foi possível atualizar", resposta?.status === 429 ? "Aguarde alguns segundos." : "O monitor não respondeu.");
};
for (const id of ["municipio", "tipo", "busca"]) $(id).addEventListener("input", desenhar);
preencherOpcoes($("tipo"), TIPOS.map(([nome]) => nome));
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) { naoVistas = 0; marcarAba(); }
});
// O navegador só libera o som depois de um clique na página.
document.addEventListener("click", () => {
  if (!alertasAtivos) return;
  audio ??= new AudioContext();
  audio.resume();
}, { once: true });

const fonte = new EventSource("/eventos");
fonte.onopen = () => { $("conexao").textContent = "Ao vivo"; $("conexao").className = "selo on"; };
fonte.onerror = () => { $("conexao").textContent = "Sem conexão com o monitor"; $("conexao").className = "selo off"; };
fonte.addEventListener("estado", (e) => { estado = JSON.parse(e.data); desenharEstado(); relogio(); });
fonte.addEventListener("ocorrencias", (e) => {
  ocorrencias = JSON.parse(e.data).sort((a, b) => instante(b) - instante(a));
  // A primeira carga não gera alerta; depois, só o que esta aba ainda não tinha visto.
  const novas = conhecidas ? ocorrencias.filter((o) => !conhecidas.has(o.registro)) : [];
  conhecidas ??= new Set();
  for (const o of ocorrencias) conhecidas.add(o.registro);
  preencherOpcoes($("municipio"), ocorrencias.map((o) => o.municipio));
  alertar($("so-filtrado").checked ? novas.filter(passa) : novas);
  desenhar();
});
setInterval(relogio, 1000);
botaoAlertas();
marcarAba();
