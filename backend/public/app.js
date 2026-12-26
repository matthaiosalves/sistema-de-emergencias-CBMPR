"use strict";
// Todo texto vindo do site entra na página por textContent, nunca como HTML.
const $ = (id) => document.getElementById(id);
const TITULO = document.title;
const TIPOS = [
  ["Incêndio", "🔥", /^inc[êe]ndio/i, "t-incendio"],
  ["Acidente de trânsito", "🚗", /^acidente/i, "t-acidente"],
  ["Atendimento médico", "🚑", /^aph/i, "t-medico"],
  ["Busca e salvamento", "🛟", /busca|salvamento/i, "t-busca"],
  ["Outros", "🚨", /./, "t-outros"],
];
const tipoDe = (o) => TIPOS.find(([, , padrao]) => padrao.test(o.natureza)) || TIPOS[TIPOS.length - 1];

// Nomes comparados sem acento, porque o site e a lista oficial escrevem de formas diferentes.
const chave = (nome) => nome.normalize("NFD").replace(/\p{Diacritic}/gu, "").toUpperCase().trim();
let municipios = [];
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
// A busca olha cidade, endereço, natureza, tipo, unidade, veículos, registro e horário. Todas as palavras
// digitadas precisam aparecer, em qualquer ordem, sem acento nem maiúsculas. Dados das vítimas ficam de fora.
function textoBuscavel(o) {
  return chave([o.municipio, o.endereco, o.natureza, tipoDe(o)[0], o.obm, o.veiculos, o.registro, o.dataHora, o.bairro].filter(Boolean).join(" "));
}

// Clicar num indicador mostra só aquelas ocorrências (lista, mapa e gráficos); clicar de novo, ou no total, volta a todas.
// Os próprios indicadores seguem contando o conjunto sem esse recorte, para dar para comparar e trocar de um para outro.
let recorte = "";
const RECORTES = {
  hora: (o) => Date.now() - instante(o) <= 3600000,
  hoje: (o) => o.dataHora.startsWith(hojeNoParana()),
  vitimas: (o) => o.vitimas.total > 0,
  graves: (o) => /Grave/.test(o.vitimas.gravidade),
  obitos: (o) => o.vitimas.gravidade === "Óbito",
};
const passaTudo = (o) => passa(o) && (!recorte || RECORTES[recorte](o));

function passa(o) {
  const palavras = chave($("busca").value).split(/\s+/).filter(Boolean);
  return (!cidadeAtual() || chave(o.municipio) === chave(cidadeAtual()))
    && (!bairroAtual() || chave(o.bairro || "") === chave(bairroAtual()))
    && (!$("tipo").value || tipoDe(o)[0] === $("tipo").value)
    && (!palavras.length || palavras.every((p) => textoBuscavel(o).includes(p)));
}

function preencherOpcoes(select, valores) {
  const atual = select.value;
  const todos = [...new Set([...valores, atual].filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  select.replaceChildren(new Option(select.options[0].text, ""), ...todos.map((v) => new Option(v, v)));
  select.value = atual;
}

// Todos os municípios do estado, com a quantidade de ocorrências de cada um. Quem tem ocorrência vem primeiro.
let grafias = new Map();
function preencherMunicipios() {
  const campo = $("municipio");
  const totais = new Map();
  grafias = new Map(municipios.map((nome) => [chave(nome), nome]));
  for (const o of ocorrencias) {
    totais.set(chave(o.municipio), (totais.get(chave(o.municipio)) || 0) + 1);
    grafias.set(chave(o.municipio), o.municipio);
  }
  const total = (nome) => totais.get(chave(nome)) || 0;
  const nomes = [...grafias.values()].sort((a, b) => total(b) - total(a) || a.localeCompare(b, "pt-BR"));
  $("lista-municipios").replaceChildren(...nomes.map((nome) => {
    const opcao = new Option(nome, nome);
    opcao.label = `${nome} (${total(nome)})`;
    return opcao;
  }));
  if (cidadeAtual()) campo.value = cidadeAtual();
}

// O município escolhido, ou "" enquanto o texto digitado ainda não é o nome de uma cidade (digitar não filtra pela metade).
function cidadeAtual() {
  return grafias.get(chave($("municipio").value)) || "";
}

// Bairros das ocorrências que estão na lista (do município escolhido, se houver), com a contagem; o mapa é quem informa o bairro.
let grafiasBairro = new Map();
let assinaturaBairros = "";
function preencherBairros() {
  const campo = $("bairro");
  const contagem = new Map();
  grafiasBairro = new Map();
  for (const o of ocorrencias) {
    if (!o.bairro || (cidadeAtual() && chave(o.municipio) !== chave(cidadeAtual()))) continue;
    contagem.set(chave(o.bairro), (contagem.get(chave(o.bairro)) || 0) + 1);
    grafiasBairro.set(chave(o.bairro), o.bairro);
  }
  const nomes = [...grafiasBairro.values()].sort((a, b) => contagem.get(chave(b)) - contagem.get(chave(a)) || a.localeCompare(b, "pt-BR"));
  const assinatura = nomes.map((n) => `${n}:${contagem.get(chave(n))}`).join("|");
  if (assinatura === assinaturaBairros) return;
  assinaturaBairros = assinatura;
  $("lista-bairros").replaceChildren(...nomes.map((nome) => {
    const opcao = new Option(nome, nome);
    opcao.label = `${nome} (${contagem.get(chave(nome))})`;
    return opcao;
  }));
}

// O bairro escolhido, ou "" enquanto o texto digitado ainda não é um bairro da lista.
function bairroAtual() {
  return grafiasBairro.get(chave($("bairro").value)) || "";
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

function celula(...filhos) {
  const td = criar("td");
  td.append(...filhos);
  return td;
}

const textoVitimas = ({ total, gravidade }) => (total ? `${total}${gravidade ? ` (${gravidade})` : ""}` : "");

function linhaOcorrencia(o) {
  const [, icone, , classe] = tipoDe(o);
  const linha = criar("tr", undefined, destacadas.has(o.registro) ? `${classe} nova` : classe);
  linha.tabIndex = 0;
  linha.dataset.registro = o.registro;
  const [data, hora] = o.dataHora.split(" ");
  const vitimas = textoVitimas(o.vitimas);
  linha.append(
    celula(criar("div", undefined, "hora-linha"), criar("small", data.slice(0, 5))),
    celula(criar("b", `${icone} ${o.natureza}`), criar("small", o.registro)),
    celula(criar("b", o.municipio), criar("small", o.bairro ? `${o.endereco} · ${o.bairro}` : o.endereco)),
    vitimas ? celula(criar("span", vitimas, "etiqueta")) : celula(),
  );
  // Quem preenche aos poucos são os bombeiros: ✔ já foi atualizada, ○ continua como foi registrada.
  const topo = linha.querySelector(".hora-linha");
  topo.append(criar("b", hora));
  const marca = marcaDeAtualizacao(o);
  if (marca) topo.append(marca);
  return linha;
}

const horaLocal = (iso) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

function marcaDeAtualizacao(o) {
  if (o.atualizadaEm === undefined) return null; // sem banco não há como saber
  const atualizada = Boolean(o.atualizadaEm);
  const marca = criar("i", atualizada ? "✔" : "○", `marca ${atualizada ? "ok" : "espera"}`);
  marca.title = atualizada
    ? `Atualizada pelos bombeiros às ${horaLocal(o.atualizadaEm)}: vítimas, veículos e unidade já estão como informados.`
    : "Ainda como foi registrada: vítimas e veículos podem não estar preenchidos.";
  return marca;
}

function anel(id, parte, total) {
  const porcento = total ? Math.round((parte / total) * 100) : 0;
  $(id).style.setProperty("--p", porcento);
  if (id === "anel-vitimas" || id === "anel-graves" || id === "anel-obitos") $(id).textContent = `${porcento}%`;
}

// Resumo em frases curtas: onde, quando e o que mais acontece.
function destacar(lista) {
  // Graves e óbitos em mostradores separados: um óbito não entra na conta dos graves.
  const graves = lista.filter((o) => /Grave/.test(o.vitimas.gravidade)).length;
  const obitos = lista.filter((o) => o.vitimas.gravidade === "Óbito").length;
  $("kpi-graves").textContent = graves;
  $("kpi-obitos").textContent = obitos;
  anel("anel-obitos", obitos, lista.length);
  anel("anel-hora", lista.filter((o) => Date.now() - instante(o) <= 3600000).length, lista.length);
  anel("anel-vitimas", lista.filter((o) => o.vitimas.total > 0).length, lista.length);
  anel("anel-graves", graves, lista.length);

  // Cidade, hora de pico e tipo mais comum já estão nos gráficos: aqui ficam as graves mais recentes e a última ocorrência.
  const linha = (icone, rotulo, valor, classe, registro) => {
    const item = criar("li", undefined, classe);
    const texto = criar("div");
    texto.append(criar("span", rotulo), criar("b", valor));
    item.append(criar("i", icone), texto);
    if (registro) {
      item.tabIndex = 0;
      item.setAttribute("role", "button");
      item.dataset.registro = registro;
    }
    return item;
  };
  const gravesRecentes = lista.filter((o) => /Grave|Óbito/.test(o.vitimas.gravidade)).slice(0, 4);
  const itens = gravesRecentes.length
    ? gravesRecentes.map((o) => linha(o.vitimas.gravidade === "Óbito" ? "⚫" : "🔴", `${o.dataHora.slice(11)} · ${o.municipio} · ${o.vitimas.gravidade}`, o.natureza, "grave", o.registro))
    : [linha("✅", "Nas últimas 24h", "Nenhuma ocorrência grave", "vazio")];
  itens.push(linha("🕐", "Última ocorrência", lista[0] ? `${lista[0].dataHora.slice(11)} · ${lista[0].municipio}` : "–"));
  $("destaques").replaceChildren(...itens);
}

function abrirDoDestaque(evento) {
  const item = evento.target.closest("li.grave");
  const o = item && ocorrencias.find((x) => x.registro === item.dataset.registro);
  if (o) abrirDetalhes([o]);
}
$("destaques").addEventListener("click", abrirDoDestaque);
$("destaques").addEventListener("keydown", (e) => { if (e.key === "Enter") abrirDoDestaque(e); });

// Só o estado todo tem "normal": com filtro a comparação some em vez de enganar.
const hojeNoParana = () => {
  const [a, m, d] = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
};

function contexto(id, real, esperado, filtrado) {
  const el = $(id);
  // Sem nenhuma ocorrência carregada (monitor acabou de ligar ou a coleta parou), comparar enganaria: "100% abaixo do normal".
  const c = Normal.calor() && !filtrado && ocorrencias.length ? Normal.classificar(real, esperado) : null;
  el.hidden = !c;
  if (!c) return;
  el.textContent = Normal.frase(c, real, esperado);
  el.className = `ctx ${c.nivel === 0 ? "normal" : c.sentido === "acima" ? `acima n${c.nivel}` : "abaixo"}`;
  const n = esperado >= 10 ? Math.round(esperado) : Math.round(esperado * 10) / 10;
  el.title = `Esperado: ≈ ${n.toLocaleString("pt-BR")} (o usual para este dia da semana e horário, no nível das últimas 4 semanas)`;
}

function indicadores(lista) {
  const filtrado = Boolean($("busca").value.trim() || cidadeAtual() || bairroAtual() || $("tipo").value);
  const agora = Date.now();
  const total = lista.length;
  const naHora = lista.filter((o) => agora - instante(o) <= 3600000).length;
  const hoje = lista.filter((o) => o.dataHora.startsWith(hojeNoParana())).length;
  $("kpi-total").textContent = total;
  $("kpi-hora").textContent = naHora;
  $("kpi-hoje").textContent = hoje;
  const calor = Normal.calor();
  contexto("ctx-total", total, calor && Normal.esperadoJanela(calor, agora, 24 * 60), filtrado);
  contexto("ctx-hora", naHora, calor && Normal.esperadoJanela(calor, agora, 60), filtrado);
  contexto("ctx-hoje", hoje, calor && Normal.esperadoHoje(calor, agora), filtrado);
}

function desenhar() {
  preencherBairros();
  const base = ocorrencias.filter(passa);
  indicadores(base);
  $("kpi-vitimas").textContent = base.filter((o) => o.vitimas.total > 0).length;
  destacar(base);
  for (const bloco of document.querySelectorAll(".indicadores [data-recorte]")) {
    const ativo = (bloco.dataset.recorte || "") === recorte && recorte !== "";
    bloco.classList.toggle("ativo", ativo);
    bloco.setAttribute("aria-pressed", String(ativo));
  }
  const lista = recorte ? base.filter(RECORTES[recorte]) : base;
  Mapa.desenhar(lista);
  Graficos.desenhar(lista, {
    tipos: TIPOS.map(([nome, , , classe]) => ({ nome, classe })),
    tipoDe: (o) => tipoDe(o)[0],
    porTipo: contar(lista, (o) => tipoDe(o)[0]),
    municipios: contar(lista, (o) => o.municipio).slice(0, 6),
  });

  const visiveis = lista.slice(0, 300);
  $("contagem").textContent = lista.length > visiveis.length ? `(300 mais recentes de ${lista.length})` : `(${lista.length})`;
  $("linhas").replaceChildren(...visiveis.map(linhaOcorrencia));
}

const ROTULOS = { aguardando: "⏸ Aguardando", rodando: "⏳ Executando", ok: "✅ Concluído", erro: "❌ Falhou" };
const UNIDADE = { extrair: "extraídas", transformar: "novas", carregar: "enviadas" };

function desenharEstado() {
  for (const [nome, etapa] of Object.entries(estado.etapas)) {
    const cartao = $(`etapa-${nome}`);
    cartao.className = `etapa ${etapa.status}`;
    cartao.title = `${cartao.querySelector("h3").textContent}: ${ROTULOS[etapa.status].slice(2)}`;
    cartao.querySelector("strong").textContent = ROTULOS[etapa.status];
    cartao.querySelector("span").textContent = etapa.status === "ok" ? `${etapa.total} ${UNIDADE[nome]} · ${(etapa.ms / 1000).toFixed(1)} s` : "";
  }
  $("destino").textContent = estado.simulacao ? "Simulação (sem webhook)" : "Discord";

  const ultima = estado.execucoes[0];
  const p = estado.parada;
  const quando = (t) => new Date(t).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  $("aviso").hidden = !ultima?.erro && !p;
  $("aviso").textContent = ultima?.erro ? `⚠️ A última consulta falhou: ${ultima.erro}`
    : p ? `⚠️ O monitor ficou parado por ${p.horas} horas (de ${quando(p.de)} a ${quando(p.ate)}). O site só entrega as últimas 24 horas, então o que passou disso pode não ter sido recuperado; o dia aparece como dados incompletos na previsão.` : "";

  $("execucoes").replaceChildren(...estado.execucoes.map((e) => {
    const linha = criar("tr");
    const resultado = celula(e.erro ? `❌ ${e.erro}` : "✅ OK");
    if (e.erro) resultado.className = "falhou";
    linha.append(
      celula(new Date(e.inicio).toLocaleTimeString("pt-BR")),
      celula(`${(e.ms / 1000).toFixed(1)} s`),
      celula(String(e.extraidas)), celula(String(e.novas)), celula(String(e.enviadas)),
      resultado,
    );
    return linha;
  }));
}

function relogio() {
  if (!estado) return;
  const falta = estado.proximaEm && Math.max(0, Math.round((estado.proximaEm - Date.now()) / 1000));
  $("proxima").textContent = estado.proximaEm ? `· próxima consulta em ${falta}s` : "· consultando…";
  // Enquanto consulta o site, a viatura anda e um indicador gira.
  document.querySelector("header").classList.toggle("consultando", !estado.proximaEm);
}

// ---------- alertas ----------
// Sirene de bombeiro, mas leve: uma onda suave que sobe e desce duas vezes (nada de bipe agudo), com volume baixo,
// começo e fim em rampa e um filtro que tira o brilho. Dura menos de 2 segundos.
const SIRENE = { grave: 620, agudo: 880, ciclos: 2, porCiclo: 0.85, volume: 0.07 };
function tocar() {
  audio ??= new AudioContext();
  audio.resume();
  const inicio = audio.currentTime + 0.02;
  const fim = inicio + SIRENE.ciclos * SIRENE.porCiclo;
  const oscilador = audio.createOscillator();
  const filtro = audio.createBiquadFilter();
  const volume = audio.createGain();
  oscilador.type = "sine";
  filtro.type = "lowpass";
  filtro.frequency.value = 1400;
  oscilador.frequency.setValueAtTime(SIRENE.grave, inicio);
  for (let c = 0; c < SIRENE.ciclos; c++) {
    const base = inicio + c * SIRENE.porCiclo;
    oscilador.frequency.linearRampToValueAtTime(SIRENE.agudo, base + SIRENE.porCiclo / 2);
    oscilador.frequency.linearRampToValueAtTime(SIRENE.grave, base + SIRENE.porCiclo);
  }
  volume.gain.setValueAtTime(0.0001, inicio);
  volume.gain.linearRampToValueAtTime(SIRENE.volume, inicio + 0.15);
  volume.gain.setValueAtTime(SIRENE.volume, fim - 0.25);
  volume.gain.linearRampToValueAtTime(0.0001, fim);
  oscilador.connect(filtro).connect(volume).connect(audio.destination);
  oscilador.start(inicio);
  oscilador.stop(fim + 0.05);
}

// ---------- detalhes ----------
let fila = [];
let posicao = 0;

function mostrarDetalhes() {
  const o = fila[posicao];
  const [tipo, icone, , classe] = tipoDe(o);
  $("detalhes").className = classe;
  $("d-icone").textContent = icone;
  $("d-tipo").textContent = tipo;
  $("d-natureza").textContent = o.natureza;
  const campos = [
    ["Quando", o.dataHora],
    ["Município", o.municipio],
    ["Endereço", o.endereco],
    ...(o.bairro ? [["Bairro", `${o.bairro} (segundo o mapa, pode ser aproximado)`]] : []),
    ["Vítimas", textoVitimas(o.vitimas) || "Nenhuma informada"],
    ["Veículos", o.veiculos || "Nenhum informado"],
    ["Unidade", o.obm || "Não informada"],
    ["Registro", o.registro],
    ...(o.atualizadaEm === undefined ? [] : [["Situação", o.atualizadaEm
      ? `Atualizada pelos bombeiros às ${horaLocal(o.atualizadaEm)}`
      : "Ainda como foi registrada (podem faltar vítimas e veículos)"]]),
  ];
  $("d-campos").replaceChildren(...campos.flatMap(([nome, valor]) => [criar("dt", nome), criar("dd", valor)]));
  // O endereço só vai para o Google ou o Waze se a pessoa clicar no botão.
  const destino = encodeURIComponent(`${o.endereco}, ${o.municipio}, PR`);
  $("d-mapa").href = `https://www.google.com/maps/search/?api=1&query=${destino}`;
  $("d-waze").href = `https://waze.com/ul?q=${destino}&navigate=yes`;
  // Para o WhatsApp vão só natureza, local, horário e o link do mapa; nada das vítimas.
  const mensagem = `🚨 ${o.natureza}\n📍 ${o.endereco}, ${o.municipio} - PR\n🕒 ${o.dataHora}\n🗺️ ${$("d-mapa").href}`;
  $("d-zap").href = `https://wa.me/?text=${encodeURIComponent(mensagem)}`;
  Mapa.mostrarLocal(o);
  $("d-navegacao").hidden = fila.length < 2;
  $("d-posicao").textContent = `${posicao + 1} de ${fila.length}`;
  $("d-anterior").disabled = posicao === 0;
  $("d-proxima").disabled = posicao === fila.length - 1;
}

// Com o modal já aberto, as novas entram na fila sem tirar o que está sendo lido.
// Aberto por um alerta, o modal se fecha sozinho depois de alguns segundos para não acumular;
// mexer nele (mouse, toque ou teclado) cancela o fechamento, e abrir por clique nunca fecha sozinho.
let SEGUNDOS_MODAL_AUTOMATICO = 15;
let fechamentoAutomatico = null;

function cancelarFechamentoAutomatico() {
  clearTimeout(fechamentoAutomatico);
  fechamentoAutomatico = null;
}

function agendarFechamentoAutomatico() {
  cancelarFechamentoAutomatico();
  fechamentoAutomatico = setTimeout(() => $("detalhes").close(), SEGUNDOS_MODAL_AUTOMATICO * 1000);
}

function abrirDetalhes(lista, automatico = false) {
  if (Carregando.oculto()) return; // com o tapume ligado, nenhuma janela abre por cima
  const janela = $("detalhes");
  if (janela.open) {
    fila.push(...lista.filter((o) => !fila.some((f) => f.registro === o.registro)));
    mostrarDetalhes();
    if (automatico && fechamentoAutomatico) agendarFechamentoAutomatico();
    return;
  }
  fila = [...lista];
  posicao = 0;
  mostrarDetalhes();
  janela.showModal();
  if (automatico) agendarFechamentoAutomatico();
}

function toast(titulo, texto, aoClicar, nivel, fixo = false) {
  const caixa = criar("div", undefined, "toast");
  if (nivel) caixa.dataset.nivel = nivel;
  caixa.append(criar("strong", titulo), criar("span", texto));
  caixa.onclick = () => {
    if (!fixo) caixa.remove();
    aoClicar?.();
  };
  // O × só fecha o aviso; clicar no resto dele leva até o assunto.
  const fechar = criar("button", "×", "toast-fechar");
  fechar.title = "Fechar este aviso";
  fechar.setAttribute("aria-label", "Fechar este aviso");
  fechar.onclick = (e) => {
    e.stopPropagation();
    caixa.remove();
  };
  caixa.append(fechar);
  $("toasts").append(caixa);
  while ($("toasts").children.length > 4) $("toasts").firstChild.remove();
  if (!fixo) setTimeout(() => caixa.remove(), 12000);
}

function notificar(titulo, texto, id, lista) {
  if (alertasAtivos && window.Notification?.permission === "granted") {
    const aviso = new Notification(titulo, { body: texto, tag: id });
    aviso.onclick = () => { window.focus(); aviso.close(); abrirDetalhes(lista); };
  }
}

// Na página: abre o modal ou, se a pessoa desligou, mostra um aviso clicável.
function avisar(titulo, texto, lista) {
  if ($("abrir-modal").checked) abrirDetalhes(lista, true);
  else toast(titulo, texto, () => abrirDetalhes(lista));
}

function marcarAba() {
  document.title = naoVistas ? `(${naoVistas}) ${TITULO}` : TITULO;
  $("favicon").href = naoVistas
    ? "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'><circle cx='8' cy='8' r='7' fill='%23e5141f'/></svg>"
    : "/emblema.svg";
}

function alertar(novas) {
  if (!novas.length) return;
  for (const o of novas) destacadas.add(o.registro);
  if (document.hidden) naoVistas += novas.length;
  marcarAba();
  if (alertasAtivos) tocar();
  if (novas.length > 3) {
    const titulo = `🚨 ${novas.length} novas ocorrências`;
    const texto = [...new Set(novas.map((o) => o.municipio))].slice(0, 6).join(", ");
    avisar(titulo, texto, novas);
    notificar(titulo, texto, "lote", novas);
    return;
  }
  if ($("abrir-modal").checked) abrirDetalhes(novas, true);
  for (const o of novas) {
    const titulo = `${tipoDe(o)[1]} ${o.natureza}`;
    const texto = `${o.municipio} · ${o.endereco}`;
    if (!$("abrir-modal").checked) toast(titulo, texto, () => abrirDetalhes([o]));
    notificar(titulo, texto, o.registro, [o]);
  }
}

function botaoAlertas() {
  $("alertas").setAttribute("aria-pressed", String(alertasAtivos));
  const nome = alertasAtivos ? "Alertas ativos" : "Ativar alertas";
  $("alertas").textContent = alertasAtivos ? "🔔" : "🔕";
  $("alertas").title = nome;
  $("alertas").setAttribute("aria-label", nome);
}

// ---------- tema ----------
// Sem escolha salva, acompanha o tema do computador.
const temaDoSistema = matchMedia("(prefers-color-scheme: dark)");
function aplicarTema() {
  const tema = localStorage.getItem("tema") || (temaDoSistema.matches ? "escuro" : "claro");
  document.documentElement.dataset.tema = tema;
  const outro = tema === "escuro" ? "claro" : "escuro";
  $("tema").textContent = outro === "claro" ? "☀️" : "🌙";
  $("tema").title = `Usar tema ${outro}`;
  $("tema").setAttribute("aria-label", `Usar tema ${outro}`);
  if (ocorrencias.length) desenhar();
  Analise.desenhar();
  Modelos.redesenhar();
}
$("tema").onclick = () => {
  localStorage.setItem("tema", document.documentElement.dataset.tema === "escuro" ? "claro" : "escuro");
  aplicarTema();
};
temaDoSistema.addEventListener("change", aplicarTema);
aplicarTema();

// ---------- menu lateral ----------
function aplicarMenu() {
  const recolhido = localStorage.getItem("menu") === "recolhido";
  const nome = recolhido ? "Expandir menu" : "Recolher menu";
  document.querySelector(".casca").classList.toggle("recolhida", recolhido);
  $("recolher").querySelector("i").textContent = recolhido ? "»" : "«";
  $("recolher").querySelector("span").textContent = nome;
  $("recolher").title = nome;
  $("recolher").setAttribute("aria-label", nome);
  $("recolher").setAttribute("aria-expanded", String(!recolhido));
  // Recolhido, o nome de cada visão e etapa aparece ao passar o mouse.
  for (const botao of document.querySelectorAll(".abas button")) botao.title = botao.textContent.trim().slice(2);
}
$("recolher").onclick = () => {
  localStorage.setItem("menu", localStorage.getItem("menu") === "recolhido" ? "aberto" : "recolhido");
  aplicarMenu();
};
aplicarMenu();

// ---------- relatórios ----------
const naAnalise = () => document.querySelector(".area").dataset.aba === "analise";

// Planilha em CSV com ";" e BOM, que o Excel em português abre direto.
function baixarCsv(nome, linhas) {
  // Um valor começado por = + - @ seria lido como fórmula.
  const campo = (v) => `"${String(v).replace(/^[=+\-@\t\r]/, "'$&").replaceAll('"', '""')}"`;
  const texto = "\ufeff" + linhas.map((linha) => linha.map(campo).join(";")).join("\r\n");
  const link = criar("a");
  link.href = URL.createObjectURL(new Blob([texto], { type: "text/csv;charset=utf-8" }));
  link.download = `${nome}-${new Date().toLocaleDateString("en-CA")}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

$("csv").onclick = () => {
  if (naAnalise()) {
    const linhas = Analise.tabela();
    return linhas ? baixarCsv("analise", linhas) : toast("Nada para exportar", "A análise ainda não carregou.");
  }
  baixarCsv("ocorrencias", [
    ["Data e hora", "Município", "Bairro", "Endereço", "Natureza", "Vítimas", "Gravidade", "Veículos", "Unidade", "Registro"],
    ...ocorrencias.filter(passaTudo).map((o) => [o.dataHora, o.municipio, o.bairro || "", o.endereco, o.natureza, o.vitimas.total, o.vitimas.gravidade, o.veiculos, o.obm, o.registro]),
  ]);
};

function tituloDoRelatorio() {
  const partes = [naAnalise() ? "Relatório de análise do histórico" : "Relatório de ocorrências das últimas 24h",
    cidadeAtual() || "Paraná", !naAnalise() && $("tipo").value, `gerado em ${new Date().toLocaleString("pt-BR")}`];
  $("relatorio-titulo").textContent = partes.filter(Boolean).join(" · ");
}
// Os gráficos são desenhados na largura da tela; no papel entra uma imagem que se ajusta à folha.
function fotografarGraficos() {
  document.querySelectorAll("img.impresso").forEach((imagem) => imagem.remove());
  const imagens = [];
  for (const area of document.querySelectorAll(".grafico, .a-grafico")) {
    const grafico = area.offsetWidth && echarts.getInstanceByDom(area);
    if (!grafico) continue;
    const imagem = criar("img", undefined, "impresso");
    imagem.alt = area.closest(".cartao")?.querySelector("h2")?.textContent || "Gráfico";
    imagem.src = grafico.getDataURL({ pixelRatio: 2, backgroundColor: "#fff" });
    area.after(imagem);
    imagens.push(imagem);
  }
  return Promise.all(imagens.map((imagem) => imagem.decode().catch(() => {})));
}

// Vale também para quem imprime pelo atalho do navegador.
window.addEventListener("beforeprint", () => {
  tituloDoRelatorio();
  if (!document.querySelector("img.impresso")) fotografarGraficos();
});
window.addEventListener("afterprint", () => document.querySelectorAll("img.impresso").forEach((imagem) => imagem.remove()));

// O PDF é montado pelo painel, conforme a visão aberta.
$("pdf").onclick = () => {
  const aba = document.querySelector(".area").dataset.aba;
  const municipio = cidadeAtual();
  if (aba === "analise") {
    const dados = Analise.dados();
    return dados ? Relatorio.analise(dados, municipio) : toast("Nada para exportar", "A análise ainda não carregou.");
  }
  if (aba === "previsao" || aba === "cobertura") {
    const prefixo = aba === "previsao" ? "p" : "c";
    if ($(`${prefixo}-conteudo`).hidden) return toast("Nada para exportar", "Os modelos ainda não foram calculados.");
    return aba === "previsao" ? Relatorio.previsao() : Relatorio.ambulancias();
  }
  Relatorio.ocorrencias(ocorrencias.filter(passaTudo), municipio, $("tipo").value);
};

// ---------- atualização sozinha ----------
const ABERTA = () => document.querySelector(".area").dataset.aba;
const diaCurto = (iso) => `${iso.slice(8)}/${iso.slice(5, 7)}`;

const NIVEL = { atencao: "Atenção", alto: "Alto", critico: "Crítico" };
const PESO = { atencao: 1, alto: 2, critico: 3 };

// Barra fixa no topo, em qualquer visão: do alerta mais pesado ao mais leve, um chip por dia.
function desenharBarraAlertas(alertas) {
  // Alerta não se dispensa: fica na barra enquanto a previsão o mantiver.
  const ativos = [...alertas].sort((a, b) => (PESO[b.nivel] || 0) - (PESO[a.nivel] || 0) || a.dia.localeCompare(b.dia));
  $("barra-alertas").hidden = !ativos.length;
  const verDia = (dia) => {
    document.querySelector('[data-aba="previsao"]').click();
    Modelos.previsao(cidadeAtual()).then(() => Modelos.escolherDia(dia));
  };
  const chipDe = (nivel, negrito, texto, pequeno, titulo, aoClicar, classe = "") => {
    const chip = criar("div", undefined, `alerta-chip ${classe}`.trim());
    chip.dataset.nivel = nivel;
    const abrir = criar("button", undefined, "abrir");
    abrir.append(criar("b", negrito), criar("span", texto), criar("small", pequeno));
    abrir.title = titulo;
    abrir.onclick = aoClicar;
    chip.append(abrir);
    return chip;
  };

  // Vários dias do mesmo lado são um padrão: o resumo vem na frente, e cada dia continua logo atrás.
  const resumo = Alertas.resumir(ativos);
  const chips = [];
  if (resumo) {
    const sinal = resumo.sentido === "acima" ? "▲" : "▼";
    const mais = resumo.sentido === "acima" ? "+" : "−";
    chips.push(chipDe(
      resumo.nivel, `${sinal} Semana ${resumo.sentido} do normal`,
      `${diaCurto(resumo.de)} a ${diaCurto(resumo.ate)}  ${mais}${resumo.min}% a ${mais}${resumo.max}%`,
      `pico ${Modelos.extenso(resumo.pico)}${resumo.fator ? ` · ${resumo.fator}` : ""}`,
      "Ver o dia do pico na previsão", () => verDia(resumo.pico), "resumo",
    ));
  }
  for (const a of ativos) {
    const motivos = a.fatores.slice(0, 2).map((f) => `${f.nome} ${f.efeito > 0 ? "+" : ""}${f.efeito.toLocaleString("pt-BR")}`).join(" · ");
    chips.push(chipDe(a.nivel, `${a.pct > 0 ? "▲" : "▼"} ${NIVEL[a.nivel] || "Atenção"}`, `${Modelos.extenso(a.dia)}  ${a.pct > 0 ? "+" : ""}${a.pct}%`, motivos, "Ver este dia na previsão", () => verDia(a.dia)));
  }
  $("barra-alertas").replaceChildren(...chips);
}

// Avisa quando a previsão passa a ter um dia fora do normal que ainda não foi avisado.
async function conferirAlertasPrevisao() {
  const resposta = await fetch("/api/modelos?nome=previsao", { headers: { "x-painel": "1" } }).catch(() => null);
  if (!resposta?.ok) return;
  const alertas = (await resposta.json()).alertas || [];
  desenharBarraAlertas(alertas);
  const vistos = JSON.parse(localStorage.getItem("alertasPrevisao") || "null");
  localStorage.setItem("alertasPrevisao", JSON.stringify(alertas.map((a) => a.dia)));
  if (!vistos) return; // primeira leitura: só guarda
  for (const a of alertas.filter((x) => !vistos.includes(x.dia))) {
    const motivos = a.fatores.map((f) => f.nome).join(", ");
    if (alertasAtivos) tocar();
    toast(`⚠ Previsão: alerta ${(NIVEL[a.nivel] || "Atenção").toLowerCase()}`,
      `${diaCurto(a.dia)}: cerca de ${Math.abs(a.pct)}% ${a.pct > 0 ? "acima" : "abaixo"} do normal${motivos ? `. Pesa mais: ${motivos}` : ""}.`,
      () => document.querySelector('[data-aba="previsao"]').click(), a.nivel, true);
  }
}
conferirAlertasPrevisao();
setInterval(conferirAlertasPrevisao, 5 * 60 * 1000);

// A visão aberta se atualiza sozinha; os modelos recalculam a cada 6 horas e a análise, a cada 10 minutos.
setInterval(() => {
  const aba = ABERTA();
  if (aba === "analise") Analise.carregar(cidadeAtual());
  if (aba === "previsao") Modelos.previsao(cidadeAtual());
  if (aba === "cobertura") Modelos.cobertura();
}, 5 * 60 * 1000);

// ---------- abas internas (análise e previsão) ----------
for (const botao of document.querySelectorAll(".sub-abas button")) {
  botao.onclick = () => {
    botao.closest(".sub-abas").parentElement.dataset.sub = botao.dataset.sub;
    for (const outro of botao.parentElement.children) outro.setAttribute("aria-pressed", String(outro === botao));
  };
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
  const exemplo = {
    registro: "EXEMPLO", natureza: "Incêndio - Edificação (teste)", municipio: "CASCAVEL", endereco: "Rua de Exemplo, nº 100",
    dataHora: new Date().toLocaleString("pt-BR").slice(0, 17).replace(",", ""), obm: "", veiculos: "", vitimas: { total: 0, gravidade: "" },
  };
  tocar();
  avisar("🔥 Teste de alerta", "É assim que uma nova ocorrência vai aparecer.", [exemplo]);
  notificar("🔥 Teste de alerta", "É assim que uma nova ocorrência vai aparecer.", "teste", [exemplo]);
};

const abrirDaLista = (evento) => {
  const linha = evento.target.closest("tr[data-registro]");
  const o = linha && ocorrencias.find((item) => item.registro === linha.dataset.registro);
  if (o) abrirDetalhes([o]);
};
$("linhas").addEventListener("click", abrirDaLista);
$("linhas").addEventListener("keydown", (evento) => {
  if (evento.key !== "Enter" && evento.key !== " ") return;
  evento.preventDefault();
  abrirDaLista(evento);
});
$("d-fechar").onclick = () => $("detalhes").close();
$("detalhes").addEventListener("close", cancelarFechamentoAutomatico);
for (const tipo of ["pointerdown", "pointermove", "keydown", "wheel", "focusin"]) {
  $("detalhes").addEventListener(tipo, cancelarFechamentoAutomatico, { passive: true });
}
$("d-anterior").onclick = () => { posicao--; mostrarDetalhes(); };
$("d-proxima").onclick = () => { posicao++; mostrarDetalhes(); };
// Clique fora do conteúdo (no fundo escurecido) fecha.
$("detalhes").addEventListener("click", (evento) => {
  if (evento.target === $("detalhes")) $("detalhes").close();
});

// Abas: em telas menores, uma área por vez; no computador, a lista fica sempre visível.
const telaLarga = matchMedia("(min-width: 1100px) and (min-height: 650px)");
function escolherAba(aba) {
  const area = document.querySelector(".area");
  area.dataset.aba = aba;
  // Em telas menores não há "visão geral": ela equivale à lista.
  // O mapa é outra forma de ver as ocorrências: o menu continua em "Ocorrências".
  const ativa = (!telaLarga.matches && aba === "geral") || aba === "mapa" ? "lista" : aba;
  for (const botao of document.querySelectorAll(".vistas button")) botao.setAttribute("aria-pressed", String(botao.dataset.vista === (aba === "mapa" ? "mapa" : "lista")));
  for (const botao of document.querySelectorAll(".abas button")) {
    botao.setAttribute("aria-selected", String(botao.dataset.aba === ativa));
  }
  if (aba === "analise") Analise.carregar(cidadeAtual());
  if (aba === "previsao") Modelos.previsao(cidadeAtual());
  if (aba === "cobertura") Modelos.cobertura();
  if (aba === "batalhoes") Batalhoes.desenhar(ocorrencias, $("busca").value);
  if (aba === "config") Configuracao.carregar();
}
for (const botao of document.querySelectorAll(".abas button")) botao.onclick = () => escolherAba(botao.dataset.aba);
for (const botao of document.querySelectorAll(".vistas button")) botao.onclick = () => escolherAba(botao.dataset.vista === "mapa" ? "mapa" : "lista");
telaLarga.addEventListener("change", () => escolherAba(document.querySelector(".area").dataset.aba));
escolherAba("geral");
Mapa.aoClicar((cidade) => {
  $("municipio").value = cidadeAtual() === cidade ? "" : cidade;
  $("bairro").value = "";
  desenhar();
});

// Clicar no gráfico filtra a lista; clicar de novo desfaz.
Graficos.aoClicar((campo, valor) => {
  $(campo).value = $(campo).value === valor ? "" : valor;
  desenhar();
});
$("atualizar").onclick = async () => {
  const resposta = await fetch("/api/atualizar", { method: "POST", headers: { "x-painel": "1" } }).catch(() => null);
  if (!resposta?.ok) toast("Não foi possível atualizar", resposta?.status === 429 ? "Aguarde alguns segundos." : "O monitor não respondeu.");
};
for (const id of ["municipio", "bairro", "tipo", "busca"]) $(id).addEventListener("input", desenhar);
// Ao sair do campo, o bairro vira a grafia da lista e texto que não é bairro some.
$("bairro").addEventListener("change", () => { $("bairro").value = bairroAtual(); });
for (const bloco of document.querySelectorAll(".indicadores [data-recorte]")) {
  const escolher = () => { const novo = bloco.dataset.recorte; recorte = novo === recorte ? "" : novo; desenhar(); };
  bloco.addEventListener("click", escolher);
  bloco.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); escolher(); } });
}
$("busca").addEventListener("input", () => {
  if (document.querySelector(".area").dataset.aba === "batalhoes") Batalhoes.desenhar(ocorrencias, $("busca").value);
});
// O tempo acompanha o município escolhido e se renova a cada 10 minutos.
Clima.carregar(cidadeAtual());
setInterval(() => Clima.carregar(cidadeAtual()), 10 * 60 * 1000);
// Alertas da previsão e tempo agora correm sozinhos quando não cabem na largura.
Passando.ligar($("barra-alertas"));
Passando.ligar($("tempo-conteudo"), { laco: true, velocidade: 90 });
// O "normal" vem do histórico; atualiza só os indicadores quando chega.
const redesenharIndicadores = () => indicadores(ocorrencias.filter(passa));
Normal.carregar(redesenharIndicadores);
setInterval(() => Normal.carregar(redesenharIndicadores), 10 * 60 * 1000);
// As opções de alerta ficam recolhidas; clicar fora fecha.
document.addEventListener("click", (e) => {
  const opcoes = document.querySelector(".opcoes-alerta");
  if (opcoes.open && !opcoes.contains(e.target)) opcoes.open = false;
});
// A análise do histórico acompanha o filtro de município.
let cidadeAnterior = "";
$("municipio").addEventListener("input", () => {
  // Digitar passa por textos que ainda não são cidade: só recarrega quando a cidade escolhida muda.
  if (cidadeAtual() === cidadeAnterior) return;
  cidadeAnterior = cidadeAtual();
  // Outro município tem outros bairros: o recorte por bairro não vale mais.
  if ($("bairro").value) { $("bairro").value = ""; desenhar(); }
  Clima.carregar(cidadeAnterior);
  if (document.querySelector(".area").dataset.aba === "analise") Analise.carregar(cidadeAnterior);
  if (document.querySelector(".area").dataset.aba === "previsao") Modelos.previsao(cidadeAnterior);
});
// Ao sair do campo, o nome vira a grafia oficial (sem acento e em minúsculas também vale) e texto que não é cidade some.
$("municipio").addEventListener("change", () => { $("municipio").value = cidadeAtual(); });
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

fetch("/api/municipios").then((r) => r.json()).then((dados) => {
  municipios = Object.keys(dados);
  preencherMunicipios();
});

$("ocultar").onclick = () => Carregando.ocultar();

const fonte = new EventSource("/eventos");
fonte.onopen = () => { $("conexao").textContent = "Ao vivo"; $("conexao").className = "selo on"; Carregando.etapa("conectar"); };
fonte.onerror = () => { $("conexao").textContent = "Sem conexão com o monitor"; $("conexao").className = "selo off"; };
fonte.addEventListener("estado", (e) => { estado = JSON.parse(e.data); desenharEstado(); relogio(); });
fonte.addEventListener("ocorrencias", (e) => {
  ocorrencias = JSON.parse(e.data).sort((a, b) => instante(b) - instante(a));
  // A primeira carga não gera alerta; depois, só o que esta aba ainda não tinha visto.
  const novas = conhecidas ? ocorrencias.filter((o) => !conhecidas.has(o.registro)) : [];
  conhecidas ??= new Set();
  for (const o of ocorrencias) conhecidas.add(o.registro);
  preencherMunicipios();
  alertar($("so-filtrado").checked ? novas.filter(passa) : novas);
  desenhar();
  Carregando.pronto();
});
setInterval(relogio, 1000);
botaoAlertas();
marcarAba();
