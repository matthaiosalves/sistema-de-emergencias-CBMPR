"use strict";
// Visões "Previsão" e "Ambulâncias": resultados calculados pelo serviço de modelos.
const Modelos = (() => {
  const el = (id) => document.getElementById(id);
  const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
  const chave = (nome) => nome.normalize("NFD").replace(/\p{Diacritic}/gu, "").toUpperCase().replaceAll("`", "'").trim();
  const inteiroBr = (n) => Math.round(n).toLocaleString("pt-BR");
  const numero = (n) => (n === null ? "-" : n.toLocaleString("pt-BR", { maximumFractionDigits: 2 }));
  const curto = (iso) => `${SEMANA[new Date(`${iso}T12:00:00Z`).getUTCDay()]} ${iso.slice(8)}/${iso.slice(5, 7)}`;
  const variavel = (nome) => getComputedStyle(document.documentElement).getPropertyValue(nome).trim();
  const guardados = {};
  let cidade = "";
  let escolhido = 0;
  let horaEscolhida = null;
  let diaPassado = null;
  let grafico = null;
  let mapa = null;
  let camada = null;

  function criar(tag, texto, classe) {
    const elemento = document.createElement(tag);
    if (texto !== undefined) elemento.textContent = texto;
    if (classe) elemento.className = classe;
    return elemento;
  }

  async function buscar(nome, resumo, conteudo) {
    const resposta = await fetch(`/api/modelos?nome=${nome}`, { headers: { "x-painel": "1" } }).catch(() => null);
    if (resposta?.ok) guardados[nome] = await resposta.json();
    el(conteudo).hidden = !guardados[nome];
    if (!guardados[nome]) {
      el(resumo).textContent = "Ainda não calculado. Ligue o serviço com docker compose up -d e aguarde alguns minutos.";
    }
    return guardados[nome];
  }

  const PESO = { atencao: 1, alto: 2, critico: 3 };
  const NIVEIS = { atencao: "Atenção:", alto: "Alto:", critico: "Crítico:" };
  const EXTENSO = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
  const porExtenso = (iso) => `${EXTENSO[new Date(`${iso}T12:00:00Z`).getUTCDay()]}, ${iso.slice(8)}/${iso.slice(5, 7)}`;

  // O que os números querem dizer, em frases.
  function explicar(dias, dia, lugar, erroEstado, faixa) {
    const inteiro = (n) => Math.round(n).toLocaleString("pt-BR");
    const media = dias.reduce((soma, d) => soma + d.total, 0) / dias.length;
    const diferenca = Math.round((dia.total / media - 1) * 100);
    const comparacao = Math.abs(diferenca) < 5 ? "um dia dentro do normal para a semana"
      : `${Math.abs(diferenca)}% ${diferenca > 0 ? "acima" : "abaixo"} da média da semana`;
    const pico = dia.horas.indexOf(Math.max(...dia.horas));
    const calmo = dia.horas.indexOf(Math.min(...dia.horas));
    const cheio = dias.reduce((maior, d) => (d.total > maior.total ? d : maior));
    const total = dia.total < 10 ? numero(Math.round(dia.total * 10) / 10) : inteiro(dia.total);
    const noPico = dia.horas[pico] >= 1 ? `, com cerca de ${inteiro(dia.horas[pico])}` : "";
    return [
      `Para ${porExtenso(dia.dia)}, esperamos cerca de ${total} ocorrências ${lugar}: ${comparacao}.`,
      `O horário de maior movimento deve ser às ${pico}h${noPico}. O mais calmo, às ${calmo}h.`,
      `Dos próximos 7 dias, o mais movimentado deve ser ${porExtenso(cheio.dia)}.`,
      erroEstado !== undefined
        ? `É uma média esperada, não é uma certeza.${faixa ? ` Com 80% de confiança, o total deve ficar entre ${inteiro(faixa[0])} e ${inteiro(faixa[1])}.` : ""} Nos testes, o total do dia no estado errou em média ${inteiro(erroEstado)} ocorrências, para mais ou para menos.`
        : "É uma média esperada, não é uma certeza. Em uma cidade os números são pequenos e variam mais: leia como tendência.",
    ];
  }

  const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const SEMANA_LONGA = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];

  // Fatores do SHAP do modelo por hora: um por variável, com o valor que a explica.
  function fatoresDasHoras(d, regiao, dia, hora) {
    const e = d.horas?.regioes?.[regiao]?.[dia.dia];
    if (!e) return null;
    const cols = d.horas.colunas;
    const [ano, mes, numero_] = dia.dia.split("-").map(Number);
    const semana = new Date(Date.UTC(ano, mes - 1, numero_)).getUTCDay();
    const indices = hora === null ? e.efeitos.map((_, h) => h) : [hora];
    const soma = (lista) => lista.reduce((s, n) => s + n, 0);
    const base = soma(indices.map((h) => e.base[h]));
    const efeito = (c) => (cols.includes(c) ? soma(indices.map((h) => e.efeitos[h][cols.indexOf(c)])) : 0); // resultados antigos não têm as variáveis de calendário novas
    // Médias valem por hora; o dia inteiro mostra o total por dia.
    const media = (k) => (hora === null ? soma(e.valores.map((v) => v[k])) : e.valores[hora][k]);
    const unidade = hora === null ? "por dia" : "por hora";
    const lista = [
      ["Hora do dia", hora === null ? "todas as horas" : `${hora}h`, efeito("hora"), false],
      ["Dia da semana", SEMANA_LONGA[semana], efeito("dia_semana"), false],
      ["Mês do ano", MESES[mes - 1], efeito("mes"), false],
      ["Feriado", "", efeito("feriado"), false],
      ["Véspera de feriado", "", efeito("vespera"), false],
      ["Emenda de feriado", "", efeito("emenda"), false],
      ["Data comemorativa", "", efeito("comemorativa"), false],
      ["Distância do próximo feriado", "", efeito("dias_ate_feriado"), false],
      ["Distância do último feriado", "", efeito("dias_desde_feriado"), false],
      [hora === null ? "Mesmo dia da semana nas últimas 8 semanas" : "Média desta hora nas últimas 8 semanas", `${numero(Math.round(media(0) * 100) / 100)} ${unidade}`, efeito("media_semana"), true],
      [hora === null ? "Mesmo dia na semana passada" : "Esta hora na semana passada", `${numero(Math.round(media(1) * 100) / 100)} ${unidade}`, efeito("semana_anterior"), true],
      [hora === null ? "Média dos últimos 28 dias" : "Média por hora dos últimos 28 dias", `${numero(Math.round(media(2) * 100) / 100)} ${unidade}`, efeito("media_28d"), true],
      ["Cidade", "", efeito("codigo"), false],
    ].map(([nome, detalhe, valor, nivel]) => ({ nome, detalhe, efeito: Math.round(valor * 1000) / 1000, nivel }));
    const total = soma(indices.map((h) => dia.horas[h]));
    return { base: Math.round(base * 100) / 100, total: Math.round(total * 100) / 100, fatores: lista.sort((a, b) => Math.abs(b.efeito) - Math.abs(a.efeito)), shap: true };
  }

  // Quanto cada fator somou ou tirou do dia (ou da hora) escolhido, em barras.
  function desenharPorque(d, dia, regiao) {
    let e = null;
    if (horaEscolhida !== null || cidade) e = fatoresDasHoras(d, regiao, dia, horaEscolhida);
    if (!e && !cidade) e = d.explicacao?.[dia.dia];
    el("p-cartao-porque").hidden = !e;
    if (!e) return;
    const onde = !cidade ? "o Paraná" : cidade;
    const quando = horaEscolhida === null ? porExtenso(dia.dia) : `${porExtenso(dia.dia)}, ${horaEscolhida}h`;
    el("p-titulo-porque").textContent = `Por que ${onde}, ${quando}, tem esse número?`;
    el("p-porque-nota").textContent = e.shap
      ? "Valores SHAP do modelo por cidade e hora (gradient boosting): quanto cada fator somou (+) ou tirou (-) em relação a uma hora normal dessa cidade. Clique numa barra do gráfico por hora para ver aquela hora; clique de novo para voltar ao dia."
      : "Quanto cada fator somou (+) ou tirou (-) em relação a um dia médio. No modelo linear do total do dia isso é o valor SHAP de cada fator. Clique numa barra do gráfico por hora para ver aquela hora.";
    const limite = e.shap ? 0.004 : 0.05;
    const visiveis = e.fatores.filter((f) => Math.abs(f.efeito) >= limite).slice(0, 10);
    const maximo = Math.max(0.001, ...visiveis.map((f) => Math.abs(f.efeito)));
    const sinal = (n) => `${n > 0 ? "+" : ""}${numero(n)}`;
    const base = e.shap ? (cidade ? "Uma hora normal dessa cidade" : "Uma hora normal") : "Um dia médio";
    const linhas = [[base === "Uma hora normal dessa cidade" && horaEscolhida === null ? "Um dia normal dessa cidade" : base, "", e.base, true], ...visiveis.map((f) => [f.nome, f.detalhe, f.efeito, false]), ["Previsão", "", e.total, true]];
    el("p-porque").replaceChildren(...linhas.map(([nome, detalhe, valor, total]) => {
      const item = criar("li", undefined, total ? "total" : valor >= 0 ? "mais" : "menos");
      const barra = criar("i");
      if (!total) barra.style.width = `${Math.max(2, (Math.abs(valor) / maximo) * 100)}%`;
      const rotulo = criar("span", nome);
      if (detalhe) rotulo.append(criar("small", ` ${detalhe}`));
      item.append(rotulo, barra, criar("b", total ? numero(e.shap && horaEscolhida !== null ? valor : Math.round(valor * 10) / 10) : sinal(e.shap && horaEscolhida !== null ? valor : Math.round(valor * 10) / 10)));
      return item;
    }));
  }

  // O tempo previsto de cada dia, ao lado do botão do dia: o clima é um dos fatores do modelo.
  const tempoLido = new Map();
  let pedidoTempo = 0;

  function lerTempo(municipio) {
    const guardado = tempoLido.get(municipio);
    if (guardado && Date.now() - guardado.em < 10 * 60 * 1000) return guardado.dados;
    const dados = fetch(`/api/clima?municipio=${encodeURIComponent(municipio)}`, { headers: { "x-painel": "1" } })
      .then((r) => (r.ok ? r.json() : null)).catch(() => null);
    tempoLido.set(municipio, { em: Date.now(), dados });
    return dados;
  }

  async function anexarTempo(dias, disponivel) {
    const pedido = ++pedidoTempo;
    if (!disponivel) return;
    const dados = await lerTempo(cidade);
    if (pedido !== pedidoTempo || !dados?.dias) return;
    const porDia = new Map(dados.dias.map((d) => [d.dia, d]));
    [...el("p-dias").children].forEach((botao, i) => {
      const t = porDia.get(dias[i]?.dia);
      if (!t || botao.querySelector("small")) return;
      const pequeno = criar("small", `${t.icone} ${t.max}°/${t.min}° · ${numero(t.chuva ?? 0)} mm`, t.chuva >= 30 ? "forte" : "");
      pequeno.title = `${t.descricao}. Chance de chuva ${t.prob}%, rajadas de até ${t.rajada} km/h.`;
      botao.append(pequeno);
    });
  }

  // Hoje: o que já aconteceu contra o que o modelo esperava, para ver na hora se a previsão está certa.
  const hojeLido = new Map();
  let pedidoHoje = 0;

  function lerHoje(municipio) {
    const guardado = hojeLido.get(municipio);
    if (guardado && Date.now() - guardado.em < 20000) return guardado.dados;
    const dados = fetch(`/api/hoje?municipio=${encodeURIComponent(municipio)}`, { headers: { "x-painel": "1" } })
      .then((r) => (r.ok ? r.json() : null)).catch(() => null);
    hojeLido.set(municipio, { em: Date.now(), dados });
    return dados;
  }

  async function acompanharHoje(dia, lugar, disponivel) {
    const cartao = el("p-cartao-hoje");
    const pedido = ++pedidoHoje;
    if (!disponivel) { cartao.hidden = true; return; }
    const h = await lerHoje(cidade);
    if (pedido !== pedidoHoje) return; // outra escolha chegou antes
    const mostrar = Boolean(h) && h.dia === dia.dia;
    cartao.hidden = !mostrar;
    if (!mostrar) {
      grafico?.setOption({ series: [{ name: "esperado" }, { name: "aconteceu", data: [] }] });
      return;
    }
    const soma = (lista) => lista.reduce((s, n) => s + n, 0);
    const ate = soma(dia.horas.slice(0, h.hora)) + dia.horas[h.hora] * (h.minuto / 60);
    const resto = soma(dia.horas) - ate;
    const real = h.total;
    const arredonda = (n) => numero(Math.round(n * 10) / 10);
    const relogio = `${String(h.hora).padStart(2, "0")}:${String(h.minuto).padStart(2, "0")}`;
    // O acaso numa contagem varia com a raiz do esperado; só fugir muito disso conta como fora do normal.
    // 0 = dentro do esperado (até 1,5 desvio), 1 = um pouco fora (até 2,5), 2 = bem fora.
    const gravidade = (desvios) => (Math.abs(desvios) <= 1.5 ? 0 : Math.abs(desvios) <= 2.5 ? 1 : 2);
    const ritmoNivel = gravidade((real - ate) / Math.sqrt(Math.max(ate, 1)));
    const previsto = dia.total;
    const acima = real >= ate;
    const porcento = ate >= 1 ? ` (${real >= ate ? "+" : ""}${Math.round((real / ate - 1) * 100)}% do esperado até agora)` : "";
    const frases = [
      `Até as ${relogio} ${real === 1 ? "já aconteceu 1 ocorrência" : `já aconteceram ${inteiroBr(real)} ocorrências`} ${lugar}: o modelo esperava ${arredonda(ate)} até agora e ${arredonda(previsto)} no dia todo.`,
      ritmoNivel === 0 ? `O dia está dentro do esperado até agora${porcento}.`
        : `O dia está ${acima ? "acima" : "abaixo"} do ritmo previsto${ritmoNivel === 1 ? ", um pouco fora do normal" : ", bem fora do normal"}${porcento}.`,
    ];
    let totalNivel = 0;
    if (real >= previsto) {
      if (real - previsto <= 0.1 * real) {
        frases.push(`Já está a menos de 10% do total previsto para o dia: pelo critério de acerto do projeto, é acerto se fechar assim.`);
      } else {
        totalNivel = gravidade((real - previsto) / Math.sqrt(Math.max(previsto, 1)));
        frases.push([
          `Passou do total previsto, mas dentro da variação normal para ${cidade ? "uma cidade" : "o estado"}.`,
          "Passou do total previsto: está um pouco fora do normal.",
          "Está bem fora do previsto: dia atípico ou o modelo errou.",
        ][totalNivel]);
      }
    } else if (h.hora < 23) {
      frases.push(`Se o resto do dia seguir o previsto, ele deve fechar perto de ${arredonda(real + resto)}.`);
    }
    cartao.dataset.nivel = ["", "atencao", "alto"][Math.max(ritmoNivel, totalNivel)];
    if (cidade) frases.push("Em uma cidade os números são pequenos e variam muito de hora em hora: leia como tendência.");
    el("p-hoje").replaceChildren(...frases.map((f) => criar("li", f)));
    el("p-hoje-titulo").textContent = `Hoje até agora (${relogio})`;
    grafico?.setOption({
      series: [{ name: "esperado" }, {
        name: "aconteceu", type: "line", z: 3, symbolSize: 7, lineStyle: { width: 2 }, itemStyle: { color: variavel("--texto") },
        data: h.horas.map((n, i) => (i <= h.hora ? n : null)),
      }],
    });
  }

  // Com a Previsão aberta, o acompanhamento de hoje se atualiza sozinho a cada minuto.
  setInterval(() => { if (guardados.previsao && el("painel-previsao").offsetWidth) desenharPrevisao(); }, 60000);

  function escolherHora(hora) {
    horaEscolhida = horaEscolhida === hora ? null : hora;
    desenharPrevisao();
  }

  // Dias muito acima ou abaixo do normal para o dia da semana.
  function desenharAlerta(d, dias) {
    const avisos = cidade ? [] : (d.alertas || []).filter((a) => dias.some((x) => x.dia === a.dia));
    el("p-alerta").hidden = !avisos.length;
    el("p-alerta").dataset.nivel = avisos.reduce((maior, a) => (PESO[a.nivel] > PESO[maior] ? a.nivel : maior), "atencao");
    el("p-alerta").replaceChildren(...avisos.map((a) => {
      const linha = criar("span", `⚠ ${NIVEIS[a.nivel] || ""} ${porExtenso(a.dia)}: cerca de ${Math.abs(a.pct)}% ${a.pct > 0 ? "acima" : "abaixo"} do normal para esse dia da semana`);
      const motivos = a.fatores.map((f) => `${f.nome} ${f.efeito > 0 ? "+" : ""}${numero(f.efeito)}`).join(", ");
      linha.append(criar("small", motivos ? ` Pesa mais: ${motivos}. É uma estimativa.` : " É uma estimativa."));
      return linha;
    }));
  }

  // Graves e óbitos são raros: a conta é o total previsto do dia × a proporção recente, com faixa de Poisson. Só para o estado.
  function desenharGravidade(d) {
    const g = d.gravidade;
    el("p-cartao-gravidade").hidden = Boolean(cidade) || !g?.graves?.length;
    if (el("p-cartao-gravidade").hidden) return;
    const duas = (n) => n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
    const cabeca = criar("tr");
    cabeca.append(...["", ...g.graves.map((x) => curto(x.dia))].map((t) => criar("th", t)));
    el("p-gravidade-cab").replaceChildren(cabeca);
    const linha = (nome, lista, comChance) => {
      const tr = criar("tr");
      tr.append(criar("th", nome));
      for (const x of lista) {
        const celula = criar("td", duas(x.esperado));
        celula.append(criar("small", ` (${x.min}–${x.max})`));
        if (comChance && x.chance !== undefined) celula.append(criar("small", ` · ${Math.round(x.chance * 100)}% de haver ao menos 1`));
        tr.append(celula);
      }
      return tr;
    };
    el("p-gravidade").replaceChildren(linha("Graves", g.graves, false), linha("Óbitos", g.obitos, true));
    const a = g.avaliacao;
    const conferido = a?.graves
      ? ` Conferido nos últimos ${a.graves.dias} dias: o erro nos graves é ${duas(a.graves.erroModelo)} por dia, contra ${duas(a.graves.erroSimples)} da média recente, e a faixa acerta ${Math.round(a.graves.dentroDaFaixa)}% dos dias.`
      : "";
    el("p-gravidade-nota").textContent = `Número esperado por dia (entre parênteses, a faixa de 80%). É o total previsto do dia multiplicado pela proporção recente de graves (${duas(g.taxas.graves)}% hoje) e de óbitos (${duas(g.taxas.obitos)}%) para aquele dia da semana. São eventos raros: o acaso pesa muito, então vale como expectativa, nunca como contagem exata.${conferido}`;
  }

  function desenharPrevisao() {
    const d = guardados.previsao;
    if (!d || !el("painel-previsao").offsetWidth) return;
    const propria = cidade && Object.keys(d.regioes).find((r) => chave(r) === chave(cidade));
    const regiao = cidade ? propria || "DEMAIS" : "PARANA";
    const dias = d.regioes[regiao] || d.regioes.PARANA;
    const nome = !cidade ? "Paraná" : propria ? cidade : `${cidade} não tem previsão própria: mostrando a soma dos demais municípios`;
    el("p-resumo").textContent = `${nome}. ${d.escolhidoDia ? `Total do dia: ${d.escolhidoDia}. Divisão por cidade e hora: ${d.escolhido}` : `Modelo em uso: ${d.escolhido}`}. Calculado em ${d.geradoEm.slice(0, 16).replace("T", " às ").replace(/(\d{4})-(\d{2})-(\d{2})/, "$3/$2/$1")}.`;

    el("p-dias").replaceChildren(...dias.map((dia, i) => {
      const botao = criar("button");
      botao.setAttribute("aria-pressed", String(i === escolhido));
      const alerta = !cidade && (d.alertas || []).some((a) => a.dia === dia.dia);
      // Para o estado há faixa de 80%: o número vira inteiro, porque o modelo não tem precisão de décimos.
      const faixa = !cidade ? d.intervalos?.[dia.dia] : undefined;
      botao.append(criar("span", `${alerta ? "⚠ " : ""}${curto(dia.dia)}`), criar("b", faixa ? inteiroBr(dia.total) : numero(Math.round(dia.total * 10) / 10)));
      if (faixa) {
        const aba = criar("em", `${inteiroBr(faixa[0])}–${inteiroBr(faixa[1])}`, "faixa");
        aba.title = `Com 80% de confiança, o total do dia deve ficar entre ${inteiroBr(faixa[0])} e ${inteiroBr(faixa[1])}.`;
        botao.append(aba);
      }
      botao.onclick = () => { escolhido = i; horaEscolhida = null; desenharPrevisao(); };
      return botao;
    }));

    anexarTempo(dias, !cidade || Boolean(propria));
    const dia = dias[escolhido];
    desenharAlerta(d, dias);
    desenharPorque(d, dia, regiao);
    acompanharHoje(dia, !cidade ? "no Paraná" : `em ${cidade}`, !cidade || Boolean(propria));
    el("p-titulo-horas").textContent = `Ocorrências esperadas por hora, ${curto(dia.dia)}`;
    const lugar = !cidade ? "no Paraná" : propria ? `em ${cidade}` : "nos demais municípios somados";
    const erroEstado = cidade ? undefined : d.modelos.find((m) => m.nome === (d.escolhidoDia || d.escolhido))?.erroDiaEstado;
    el("p-explica").replaceChildren(...explicar(dias, dia, lugar, erroEstado, !cidade ? d.intervalos?.[dia.dia] : undefined).map((frase) => criar("li", frase)));
    if (!grafico) {
      grafico = echarts.init(el("p-horas"));
      grafico.on("click", (e) => escolherHora(e.dataIndex));
      new ResizeObserver(() => grafico.resize()).observe(el("p-horas"));
    }
    const eixo = { axisTick: { show: false }, axisLine: { lineStyle: { color: variavel("--linha") } }, axisLabel: { color: variavel("--fraco"), fontSize: 11 } };
    grafico.setOption({
      animationDuration: 300,
      tooltip: { renderMode: "richText", trigger: "axis", backgroundColor: variavel("--cartao"), textStyle: { color: variavel("--texto") } },
      grid: { left: 4, right: 8, top: 10, bottom: 2, containLabel: true },
      xAxis: { ...eixo, type: "category", data: dia.horas.map((_, h) => `${h}h`) },
      yAxis: { ...eixo, type: "value", splitLine: { lineStyle: { color: variavel("--linha") } } },
      series: [{ type: "bar", name: "esperado", data: dia.horas.map((v, h) => ({ value: v, itemStyle: { color: h === horaEscolhida ? variavel("--n-alto") : variavel("--serie"), borderRadius: [4, 4, 0, 0] } })), barMaxWidth: 22 }],
    }, true);

    desenharGravidade(d);

    const grupos = Object.entries(d.grupos || {}).sort((a, b) => b[1].media - a[1].media);
    el("p-cartao-grupos").hidden = Boolean(cidade) || !grupos.length;
    if (grupos.length) {
      const diasGrupo = Object.keys(grupos[0][1].futuro);
      const rotulo = { APH: "Atendimento médico", "Acidente de Transito": "Acidente de trânsito", "Atendimento Comunitario": "Atendimento comunitário", "Busca e Salvamento": "Busca e salvamento" };
      const cabeca = criar("tr");
      cabeca.append(...["Tipo", "Últimos 28 dias", ...diasGrupo.map(curto)].map((t) => criar("th", t)));
      el("p-grupos-cab").replaceChildren(cabeca);
      el("p-grupos").replaceChildren(...grupos.map(([nome, g]) => {
        const linha = criar("tr");
        linha.append(...[rotulo[nome] || nome, numero(g.media), ...diasGrupo.map((x) => numero(Math.round(g.futuro[x])))].map((t) => criar("td", t)));
        return linha;
      }));
    }

    // Com uma cidade escolhida a conferência é dela (ou dos demais municípios somados); sem esse dado, cai no estado.
    const daCidade = cidade ? d.cidades?.conferencia?.[regiao] : undefined;
    const conferidos = daCidade || d.conferencia || [];
    el("p-cartao-conferencia").hidden = !conferidos.length;
    const s = d.saude;
    el("p-saude").hidden = Boolean(daCidade) || !s || s.nivel === "ok";
    if (s && s.nivel !== "ok" && !daCidade) {
      el("p-saude").dataset.nivel = s.nivel === "alerta" ? "alto" : "atencao";
      el("p-saude").textContent = `${s.nivel === "alerta" ? "Atenção: o modelo está errando mais que o normal" : "O erro do modelo subiu"}. Nos últimos ${s.dias} dias o erro médio foi de ${numero(s.erroRecente)} por dia (no teste era ${numero(s.erroTeste)}) e ${s.acertosRecentes}% dos dias foram acertos. Pode ter mudado o padrão das ocorrências ou o site; vale rever o treino.`;
    }
    const incompletos = conferidos.filter((c) => c.incompleto);
    const validos = conferidos.filter((c) => !c.incompleto);
    const acertos = validos.filter((c) => c.acertou).length;
    const semColeta = incompletos.length ? ` ${incompletos.length === 1 ? "1 dia com a coleta parada ficou fora da conta" : `${incompletos.length} dias com a coleta parada ficaram fora da conta`}.` : "";
    const onde = propria ? `em ${cidade}` : "nos demais municípios somados";
    el("p-placar").textContent = daCidade
      ? `Ficou dentro da faixa esperada em ${acertos} de ${validos.length} dias ${onde}.${semColeta}${propria ? "" : ` ${cidade} não tem previsão própria: o modelo prevê só as cidades mais movimentadas e soma o resto.`}`
      : `Acertou ${acertos} de ${validos.length} dias.${semColeta}${cidade ? ` A conferência é do estado inteiro; este resultado ainda não traz a conferência por cidade (${cidade}).` : ""}`;
    const simulada = 'Simulada" é a previsão recalculada para um dia passado, sem o modelo ver aquele dia no treino.';
    el("p-regra-acerto").textContent = daCidade
      ? `Acerto: o que aconteceu cair dentro da faixa esperada para o dia (80% dos dias, pela contagem de Poisson em torno do previsto). Numa cidade pequena a ocorrência do dia é quase sorteio, então um ponto só seria injusto: com 17 por dia, de 12 a 23 é normal, e um modelo perfeito ficaria dentro em cerca de 8 de cada 10 dias. "${simulada}`
      : `Acerto: de 10% abaixo até 25% acima do que aconteceu, no estado inteiro (prever abaixo é o erro que custa; prever um pouco acima só deixa sobra). "${simulada}`;
    el("p-conferencia").replaceChildren(...conferidos.map((c) => {
      const linha = criar("tr");
      const dia = `${curto(c.dia)}${c.simulada ? " (simulada)" : ""}`;
      const diferenca = `${c.diferenca > 0 ? "+" : ""}${numero(c.diferenca)}`;
      const comFaixa = c.min !== undefined; // a conferência de cidade traz a faixa esperada
      const veredito = c.incompleto ? "⚠ Dados incompletos"
        : comFaixa ? (c.acertou ? "✔ Dentro da faixa" : `✖ Fora da faixa, ${c.real > c.max ? "acima" : "abaixo"} do esperado`)
        : c.acertou ? "✔ Acertou" : `✖ Errou, ${c.diferenca < 0 ? "abaixo" : "acima"} do real`;
      const previsto = comFaixa ? `${numero(c.previsto)} (${c.min} a ${c.max})` : numero(c.previsto);
      linha.append(...[dia, previsto, numero(c.real), diferenca, veredito].map((t) => criar("td", t)));
      if (c.incompleto) linha.dataset.incompleto = "true";
      // O dia que o modelo sabe explicar abre o porquê ao clicar (só no estado: a explicação é do total do dia).
      if (!daCidade && (d.passado?.[c.dia] || c.incompleto)) {
        linha.dataset.dia = c.dia;
        linha.tabIndex = 0;
        linha.title = "Clique para ver por que o dia deu esse resultado";
        linha.setAttribute("aria-selected", String(c.dia === diaPassado));
        const abrir = () => { diaPassado = diaPassado === c.dia ? null : c.dia; desenharPrevisao(); };
        linha.onclick = abrir;
        linha.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); abrir(); } };
      }
      return linha;
    }));
    el("p-dica-passado").textContent = !daCidade && d.passado ? "Clique num dia da lista para ver por que ele deu esse resultado." : "";
    desenharPassado(d, daCidade ? undefined : conferidos.find((c) => c.dia === diaPassado));

    el("p-modelos").replaceChildren(...d.modelos.map((m) => {
      const linha = criar("tr");
      linha.append(...[[d.escolhido, d.escolhidoDia].includes(m.nome) ? `✔ ${m.nome}` : m.nome, numero(m.erroHora), numero(m.desvio), numero(m.erroDiaEstado)].map((t) => criar("td", t)));
      return linha;
    }));
    const melhorDia = [...d.modelos].sort((a, b) => a.erroDiaEstado - b.erroDiaEstado)[0].nome;
    desenharAvaliacao(d);
    desenharHorizontes(d);
    desenharCidades(d);
    el("p-nota").textContent = `Testado de ${d.teste[0].split("-").reverse().join("/")} a ${d.teste[1].split("-").reverse().join("/")}, dias que o modelo não viu. Quanto menor, melhor. O escolhido é o de menor desvio; no total diário do estado, quem erra menos é: ${melhorDia}.`;
  }

  // O dia que já passou: o que o modelo levou em conta, o que o tempo explica e o que ficou fora do normal.
  function desenharPassado(d, c) {
    if (c?.incompleto) {
      // Coleta parada: o total do dia está faltando, então não dá para julgar o modelo por ele.
      el("p-cartao-passado").hidden = false;
      el("p-titulo-passado").textContent = `${porExtenso(c.dia)}: dados incompletos`;
      el("p-passado").replaceChildren(...[
        `O monitor ficou ${numero(c.incompleto)} horas seguidas sem registrar nenhuma ocorrência no estado nesse dia. Por isso o total de ${numero(c.real)} está incompleto, e o modelo previu ${numero(c.previsto)}.`,
        "Não dá para dizer que o modelo errou: esse dia fica fora do placar de acertos e do aviso de saúde do modelo.",
        "Se o monitor recuperar as ocorrências perdidas, o dia é conferido de novo no próximo cálculo.",
      ].map((f) => criar("li", f)));
      el("p-passado-nota").textContent = "A coleta pode parar quando o monitor ou o computador ficam desligados. O dia é marcado quando passa de 4 horas seguidas sem nenhum registro no estado inteiro, o que não acontece num dia normal.";
      return;
    }
    const p = c && d.passado?.[c.dia];
    el("p-cartao-passado").hidden = !p;
    if (!p) return;
    const sinal = (n) => `${n > 0 ? "+" : ""}${numero(n)}`;
    const erro = c.real - c.previsto; // positivo: aconteceu mais que o previsto
    el("p-titulo-passado").textContent = `Por que ${porExtenso(c.dia)} deu ${numero(c.real)} ocorrências?`;
    const frases = [];
    const pct = c.real ? Math.round((Math.abs(erro) / c.real) * 100) : 0;
    frases.push(Math.abs(erro) < 0.5
      ? `O modelo previu ${numero(c.previsto)} e aconteceram ${numero(c.real)}: acertou em cheio.`
      : `O modelo previu ${numero(c.previsto)} e aconteceram ${numero(c.real)}: ficou ${numero(Math.round(Math.abs(erro) * 10) / 10)} ${erro > 0 ? "abaixo" : "acima"} do que houve (${pct}%).`);
    // A previsão guardada antes do dia pode diferir da recalculada (o modelo é retreinado): a explicação é da recalculada.
    const refeita = Math.abs(c.previsto - p.previsto) >= 1;
    if (refeita) frases.push(`Recalculando com o que se sabia na véspera, o modelo chega a ${numero(p.previsto)}, e a explicação abaixo é desse número (a previsão guardada na época foi ${numero(c.previsto)}).`);
    const motivos = p.fatores.map((f) => `${f.nome}${f.detalhe ? ` (${f.detalhe})` : ""} ${sinal(f.efeito)}`).join("; ");
    frases.push(`O normal para esse dia da semana era cerca de ${numero(p.tipico)}.${motivos ? ` Na hora de prever, pesaram mais: ${motivos}.` : ""}`);
    const t = p.tempo || {};
    const partes = [];
    if (t.chuva) partes.push(`previa-se chuva de ${numero(t.chuva.previsto)} mm e ${t.chuva.real > 0 ? `choveu ${numero(t.chuva.real)} mm` : "não choveu"}`);
    if (t.temperatura) partes.push(`a máxima prevista era ${numero(t.temperatura.previsto)} °C e foi ${numero(t.temperatura.real)} °C`);
    if (t.rajada) partes.push(`as rajadas previstas eram ${numero(t.rajada.previsto)} km/h e foram ${numero(t.rajada.real)} km/h`);
    if (partes.length) frases.push(`O tempo: ${partes.join("; ")}.`);
    const resto = c.real - p.previsto; // o que sobra contra a previsão recalculada, a que o tempo real ajuda a explicar
    if (Math.abs(resto) >= 0.5) {
      const mesmoLado = Math.sign(p.efeitoTempo) === Math.sign(resto) && Math.abs(p.efeitoTempo) >= 0.5;
      const explicado = Math.min(Math.abs(p.efeitoTempo), Math.abs(resto));
      frases.push(mesmoLado
        ? `Com o tempo que de fato fez, o modelo teria previsto ${numero(p.comTempoReal)} (${sinal(p.efeitoTempo)}): o tempo explica ${numero(Math.round(explicado))} dos ${numero(Math.round(Math.abs(resto)))} de diferença${Math.abs(p.efeitoTempo) > Math.abs(resto) ? ", e até passaria" : ""}. O resto vem de algo que o modelo não vê.`
        : `Com o tempo que de fato fez, o modelo teria previsto ${numero(p.comTempoReal)}: o tempo não ajuda a explicar a diferença, que vem de algo que o modelo não vê.`);
    }
    const lista = (itens) => itens.map((i) => `${i.nome} ${i.real} (normal ${i.normal})`).join(", ");
    const todos = [...(p.grupos || []), ...(p.cidades || [])];
    const acima = (p.grupos || []).filter((i) => i.real > i.normal).concat((p.cidades || []).filter((i) => i.real > i.normal));
    const abaixo = (p.grupos || []).filter((i) => i.real < i.normal).concat((p.cidades || []).filter((i) => i.real < i.normal));
    if (acima.length) frases.push(`Acima do normal: ${lista(acima)}.`);
    if (abaixo.length) frases.push(`Abaixo do normal: ${lista(abaixo)}.`);
    if (!todos.length) frases.push("Nenhum tipo de ocorrência nem cidade se afastou do normal para esse dia da semana.");
    el("p-passado").replaceChildren(...frases.map((f) => criar("li", f)));
    // Relatório do dia: todos os tipos de ocorrência, o que houve contra o normal do mesmo dia da semana.
    const tipos = p.tipos || [];
    el("p-tipos-caixa").hidden = !tipos.length;
    const celula = (t, classe) => criar("td", t, classe);
    const linhaTipo = (nome, real, normal, total) => {
      const tr = criar("tr", "", total ? "total" : "");
      const dif = real - normal;
      tr.append(celula(nome), celula(numero(real)), celula(numero(normal)), celula(dif ? sinal(dif) : "0", dif > 0 ? "acima" : dif < 0 ? "abaixo" : ""));
      return tr;
    };
    el("p-tipos").tBodies[0].replaceChildren(...tipos.map((t) => linhaTipo(t.nome, t.real, t.normal, false)),
      ...(tipos.length ? [linhaTipo("Total", tipos.reduce((n, t) => n + t.real, 0), tipos.reduce((n, t) => n + t.normal, 0), true)] : []));
    el("p-passado-nota").textContent = "É a previsão recalculada com o que se sabia na véspera. O normal é a média do mesmo dia da semana nas 8 semanas anteriores. Isso explica o que mudou nos números e o que o modelo usou, mas não prova a causa: um evento, uma obra ou um feriado local podem pesar sem aparecer aqui.";
  }

  // Cidade por cidade: onde o modelo acerta e onde não passa da média simples. Clicar numa cidade a escolhe como filtro.
  function desenharCidades(d) {
    const lista = d.cidades?.resumo || [];
    el("p-cartao-cidades").hidden = !lista.length;
    if (!lista.length) return;
    const sinal = (n) => `${n > 0 ? "+" : ""}${numero(n)}`;
    el("p-cidades").replaceChildren(...lista.map((c) => {
      const linha = criar("tr");
      const nome = criar("td");
      if (c.nome === "DEMAIS") nome.textContent = "Demais municípios";
      else {
        const botao = criar("button", c.nome, "link");
        botao.type = "button";
        botao.title = `Ver os acertos e erros de ${c.nome}`;
        botao.onclick = () => escolherCidade(c.nome);
        nome.append(botao);
      }
      linha.append(nome, ...[numero(c.porDia), numero(c.erro), sinal(c.vies), numero(c.erroSimples), `${c.ganhoPct > 0 ? "+" : ""}${c.ganhoPct}%`, `${c.dentroDaFaixa}%`].map((t) => criar("td", t)));
      if (c.ganhoPct <= 0) linha.dataset.fraco = "1";
      return linha;
    }));
    const ganha = lista.filter((c) => c.ganhoPct > 0).length;
    const periodo = d.cidades.periodo.map((x) => x.split("-").reverse().join("/"));
    el("p-cidades-nota").textContent = `O modelo ganha da conta simples (a média do mesmo dia da semana nas últimas 8 semanas) em ${ganha} de ${lista.length}. Conferido de ${periodo[0]} a ${periodo[1]}, em dias que o modelo não viu, com o modelo por hora somado no dia de cada cidade, antes do ajuste ao total do dia do estado (que usa a previsão do tempo). Em destaque, onde ele não ganha: ali vale mais a média simples. Cidades pequenas têm poucas ocorrências por dia, então o acaso pesa e o erro em ocorrências é pequeno mesmo quando o ganho é fraco. Dentro da faixa: o real cair na faixa esperada de 80% (Poisson em torno do previsto); um modelo perfeito ficaria dentro em cerca de 80% dos dias.`;
  }

  // O filtro do painel é o campo de município: preenche como se tivesse sido digitado e abre a conferência.
  function escolherCidade(nome) {
    const campo = el("municipio");
    campo.value = nome;
    campo.dispatchEvent(new Event("input", { bubbles: true }));
    document.querySelector('#painel-previsao .sub-abas button[data-sub="acertos"]').click();
  }

  // O teste do modelo olha 2 dias à frente, mas o painel mostra 7: cada distância é conferida à parte, com o tempo que se previa então.
  function desenharHorizontes(d) {
    const lista = d.horizontes || [];
    el("p-cartao-horizontes").hidden = !lista.length;
    if (!lista.length) return;
    el("p-horizontes").replaceChildren(...lista.map((h) => {
      const linha = criar("tr");
      const faixa = `${Math.round(h.baixo * 100)}% a +${Math.round(h.alto * 100)}%`;
      linha.append(...[`${h.h} ${h.h === 1 ? "dia" : "dias"}`, numero(h.erro), numero(h.erroSimples), `${h.ganhoPct > 0 ? "+" : ""}${h.ganhoPct}%`, faixa].map((t) => criar("td", t)));
      if (h.ganhoPct < 10) linha.dataset.fraco = "1";
      return linha;
    }));
    const fracos = lista.filter((h) => h.ganhoPct < 10).map((h) => h.h);
    const corrigidos = lista.filter((h) => h.correcao).map((h) => h.h);
    el("p-horizontes-nota").textContent = `Erro por dia: média da diferença entre o previsto e o real, em ocorrências, conferida em ${lista[0].dias} dias recentes com o total até a véspera da distância e o tempo que se previa então (nunca o que de fato fez). Conta simples: média do mesmo dia da semana nas últimas semanas. Ganho: quanto o modelo erra menos que ela. A faixa mostra onde o real caiu em 80% dos dias, e é essa que aparece nos botões dos dias.${fracos.length ? ` ${fracos.length === 1 ? "A distância de" : "As distâncias de"} ${fracos.join(" e ")} dias ${fracos.length === 1 ? "ganha" : "ganham"} pouco da conta simples: a previsão do tempo perde precisão e o dia vale quase como a média do dia da semana.` : ""}${corrigidos.length ? ` Para ${corrigidos.join(" e ")} dias o modelo costuma ficar abaixo do real e leva uma correção pelo erro recente.` : ""}`;
  }

  function desenharAvaliacao(d) {
    const a = d.avaliacao;
    for (const id of ["p-ganho", "p-calibracao"]) el(id).textContent = "";
    el("p-referencias").replaceChildren();
    el("p-segmentos").replaceChildren();
    el("p-versao").textContent = "";
    if (a) {
      const sinal = (v) => `${v > 0 ? "+" : ""}${numero(v)}`;
      const linha = (nome, m, forte) => {
        const tr = criar("tr");
        tr.append(...[nome, numero(m.erro), sinal(m.vies), `${m.acertos}%`].map((t) => criar("td", t)));
        if (forte) tr.className = "destaque";
        return tr;
      };
      el("p-referencias").replaceChildren(linha("✔ Modelo", a.modelo, true), ...a.referencias.map((r) => linha(r.nome, r)));
      const periodo = a.periodo.map((x) => x.split("-").reverse().join("/"));
      el("p-ganho").textContent = a.ganhoPct > 0
        ? `Em ${a.modelo.dias} dias que o modelo não viu (${periodo[0]} a ${periodo[1]}), ele erra ${numero(a.modelo.erro)} por dia e a melhor conta simples, “${a.melhorReferencia}”, erra ${numero(a.referencias.find((r) => r.nome === a.melhorReferencia).erro)}: o modelo erra ${a.ganhoPct}% menos.`
        : `Em ${a.modelo.dias} dias que o modelo não viu, ele não ganha da conta simples "${a.melhorReferencia}". Vale rever o modelo.`;
      const c = a.calibracao;
      const folga = Math.abs(c.observado - c.nominal);
      const veredito = folga <= 5 ? "A faixa é honesta" : c.observado < c.nominal ? "A faixa é otimista: estreita demais" : "A faixa é conservadora: larga demais";
      el("p-calibracao").textContent = `${veredito}. Em ${c.dias} dias, o real caiu dentro da faixa de ${c.nominal}% em ${Math.round(c.observado)}% deles; em ${Math.round(c.abaixo)}% ficou abaixo e em ${Math.round(c.acima)}% ficou acima.`;
      el("p-segmentos").replaceChildren(...a.segmentos.map((s) => {
        const tr = criar("tr");
        tr.append(...[s.nome, s.grupo, String(s.dias), numero(s.erro), sinal(s.vies)].map((t) => criar("td", t)));
        return tr;
      }));
    }
    const v = d.versao;
    if (v) el("p-versao").textContent = `Versão do modelo: ${v.modelo}, treinado com dados até ${v.treinadoAte.split("-").reverse().join("/")} (${v.dias} dias). Cada previsão fica guardada com a versão que a fez.`;
    for (const parte of document.querySelectorAll('#painel-previsao [data-parte="modelos"]')) {
      if (parte.querySelector("#p-ganho, #p-calibracao, #p-segmentos")) parte.hidden = !a;
    }
  }

  async function previsao(municipio) {
    cidade = municipio;
    if (await buscar("previsao", "p-resumo", "p-conteudo")) desenharPrevisao();
  }

  function explicarCobertura(d, raio, bases, cenario, principal) {
    const emDez = Math.round(cenario.pct / 10);
    const frases = [
      `Com ${bases} base${bases > 1 ? "s" : ""}, cerca de ${emDez} de cada 10 atendimentos acontecem a até ${raio} km de uma delas.`,
      `A base que atende a cidade com mais chamados é ${principal}.`,
    ];
    const proximo = d.cenarios[raio][Number(bases) + 1];
    if (proximo) {
      const ganho = Math.round((proximo.pct - cenario.pct) * 10) / 10;
      frases.push(ganho > 0 ? `Uma base a mais cobriria ${numero(ganho)} pontos percentuais a mais.` : "Uma base a mais não mudaria a cobertura.");
    }
    if (cenario.pct < 100) frases.push(`Ficam fora desse raio ${numero(Math.round((100 - cenario.pct) * 10) / 10)}% dos atendimentos.`);
    if (d.atual) {
      const n = d.atual.bases.length;
      frases.push(`Hoje, com unidades em ${n} cidade${n > 1 ? "s" : ""}, o alcance nesse raio é de ${numero(d.atual.pct[raio])}%. Escolhendo as cidades só por esta conta, o mesmo número chegaria a ${numero(d.atual.otimo[raio])}%.`);
    }
    const v = d.validacao?.raios?.[raio];
    if (v) {
      frases.push(`Teste com o tempo: escolhendo ${d.validacao.bases} bases só com os atendimentos de antes dos últimos ${d.validacao.dias} dias, elas cobririam ${numero(v.recente)}% do que aconteceu depois. As melhores para esse período cobririam ${numero(v.otimoRecente)}%${v.perda >= 1 ? `: a demanda mudou e a escolha do passado perde ${numero(v.perda)} pontos` : ": a escolha do passado continua valendo"}.`);
    }
    frases.push(d.estradas ? "A distância é medida pelas estradas, do centro de uma cidade ao de outra, sem considerar o trânsito."
      : "A conta usa distância em linha reta: pelas estradas, o alcance real é menor.");
    return frases;
  }

  // Quem fica fora do alcance das bases de hoje e quanto se espera de chamados ali no próximo dia previsto.
  function desenharFalta(d, raio) {
    const falta = d.atual?.descobertas?.[raio];
    el("c-cartao-falta").hidden = !falta;
    if (!falta) return;
    const dia = guardados.previsao?.regioes?.PARANA?.[1];
    const fora = 100 - d.atual.pct[raio];
    el("c-falta-resumo").textContent = falta.length
      ? `Com as bases de hoje e raio de ${raio} km, ${numero(fora)}% dos atendimentos acontecem fora do alcance${dia ? `; ${porExtenso(dia.dia)} deve ter cerca de ${Math.round(dia.total * fora / 100).toLocaleString("pt-BR")} chamados nessas cidades` : ""}. As que mais pesam:`
      : `Com as bases de hoje e raio de ${raio} km, todas as cidades ficam ao alcance.`;
    el("c-falta-dia").textContent = dia ? `Esperado em ${porExtenso(dia.dia)}` : "Atendimentos no histórico";
    el("c-falta").replaceChildren(...falta.map((c) => {
      const linha = criar("tr");
      const esperado = dia ? Math.round(dia.total * c.atendimentos / d.total).toLocaleString("pt-BR") : `${numero(c.atendimentos)} no histórico`;
      linha.append(...[c.nome, esperado, `${c.km} km`].map((t) => criar("td", t)));
      return linha;
    }));
  }

  function desenharCobertura() {
    const d = guardados.cobertura;
    if (!d || !el("painel-cobertura").offsetWidth) return;
    const raio = el("c-raio").value;
    const bases = el("c-bases").value;
    const cenario = d.cenarios[raio][bases];
    el("c-quantas").textContent = bases;
    el("c-resumo").textContent = `Com ${bases} base${bases > 1 ? "s" : ""} e raio de ${raio} km, ${numero(cenario.pct)}% dos ${numero(d.total)} atendimentos ficam cobertos (distância ${d.estradas ? "pelas estradas" : "em linha reta"}).`;
    // Da base com mais demanda no próprio município para a com menos.
    const ordenadas = [...cenario.bases].sort((a, b) => d.locais[b][2] - d.locais[a][2]);
    desenharFalta(d, raio);
    el("c-lista").replaceChildren(...ordenadas.map((nome) => criar("li", nome)));
    el("c-explica").replaceChildren(...explicarCobertura(d, raio, bases, cenario, ordenadas[0]).map((frase) => criar("li", frase)));

    if (!mapa) {
      mapa = L.map(el("c-mapa"), { scrollWheelZoom: false }).fitBounds([[-26.7, -54.6], [-22.5, -48.0]]);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(mapa);
      camada = L.layerGroup().addTo(mapa);
      new ResizeObserver(() => mapa.invalidateSize()).observe(el("c-mapa"));
    }
    mapa.invalidateSize();
    camada.clearLayers();
    for (const [nome, [lat, lon, total]] of Object.entries(d.locais)) {
      const rotulo = criar("span", `${nome}: ${numero(total)} atendimentos`);
      L.circleMarker([lat, lon], { radius: Math.min(9, 2 + Math.sqrt(total) / 12), color: "#2a78d6", weight: 1, fillOpacity: 0.5 }).bindTooltip(rotulo).addTo(camada);
    }
    for (const nome of cenario.bases) {
      const [lat, lon] = d.locais[nome];
      L.circle([lat, lon], { radius: raio * 1000, color: "#c8202a", weight: 2, fillOpacity: 0.15 }).bindTooltip(criar("span", `Base: ${nome}`)).addTo(camada);
    }
  }

  async function cobertura() {
    const d = await buscar("cobertura", "c-resumo", "c-conteudo");
    if (!d) return;
    // O total previsto de amanhã vem da previsão; sem ele, o quadro mostra só o histórico.
    if (!guardados.previsao) {
      const resposta = await fetch("/api/modelos?nome=previsao", { headers: { "x-painel": "1" } }).catch(() => null);
      if (resposta?.ok) guardados.previsao = await resposta.json();
    }
    const raio = el("c-raio");
    if (!raio.options.length) {
      raio.replaceChildren(...d.raios.map((r) => new Option(`${r} km`, r)));
      raio.value = d.raios.includes(30) ? 30 : d.raios[0];
      el("c-bases").max = d.maximo;
      el("c-bases").value = Math.min(10, d.maximo);
      raio.onchange = desenharCobertura;
      el("c-bases").oninput = desenharCobertura;
    }
    desenharCobertura();
  }

  // Abre a previsão já no dia escolhido (usado pela barra de alertas).
  function escolherDia(iso) {
    const dias = guardados.previsao?.regioes?.PARANA || [];
    const posicao = dias.findIndex((d) => d.dia === iso);
    if (posicao >= 0) escolhido = posicao;
    desenharPrevisao();
  }

  const redesenhar = () => { desenharPrevisao(); desenharCobertura(); };

  return { previsao, cobertura, redesenhar, escolherDia, escolherHora, extenso: porExtenso };
})();
