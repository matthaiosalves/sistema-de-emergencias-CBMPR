"use strict";
// Relatório em PDF montado no navegador, sem janela de impressão.
const Relatorio = (() => {
  const VERMELHO = [180, 17, 27];
  const TEXTO = [30, 36, 50];
  const FRACO = [105, 112, 130];
  const MARGEM = 14;
  const LARGURA = 210 - 2 * MARGEM;
  const SEMANA = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];

  const textos = (seletor) => [...document.querySelectorAll(seletor)].map((e) => e.textContent.trim());
  // A fonte padrão do PDF não tem emojis nem setas.
  const limpo = (texto) => String(texto).replace(/✔\s*/g, "").replace(/✖\s*/g, "").replace(/–/g, "-");
  const numero = (n) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

  function novo(titulo, subtitulo) {
    const doc = new window.jspdf.jsPDF();
    let y = 38;

    doc.setFillColor(...VERMELHO).rect(0, 0, 210, 28, "F");
    doc.setTextColor(255).setFont("helvetica", "bold").setFontSize(16).text(titulo, MARGEM, 13);
    doc.setFont("helvetica", "normal").setFontSize(9.5).text(limpo(subtitulo), MARGEM, 21);

    const caber = (altura) => {
      if (y + altura <= 282) return;
      doc.addPage();
      y = 18;
    };
    const secao = (nome, altura = 20) => {
      caber(altura);
      doc.setFont("helvetica", "bold").setFontSize(12).setTextColor(...VERMELHO).text(nome, MARGEM, y);
      doc.setDrawColor(...VERMELHO).setLineWidth(0.4).line(MARGEM, y + 2, MARGEM + LARGURA, y + 2);
      y += 8;
    };

    return {
      resumo(frases) {
        if (!frases.length) return;
        secao("Resumo");
        doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(...TEXTO);
        for (const frase of frases) {
          const linhas = doc.splitTextToSize(limpo(frase), LARGURA - 5);
          caber(linhas.length * 5);
          doc.text("•", MARGEM, y).text(linhas, MARGEM + 5, y);
          y += linhas.length * 5 + 1;
        }
        y += 4;
      },
      // Quadros com os números principais, quatro por linha.
      numeros(itens) {
        const largura = (LARGURA - 9) / 4;
        itens.forEach(([rotulo, valor], i) => {
          if (i % 4 === 0) caber(27);
          const x = MARGEM + (i % 4) * (largura + 3);
          doc.setFillColor(243, 244, 248).roundedRect(x, y - 3, largura, 24, 2, 2, "F");
          // Rótulo e valor longos quebram em duas linhas, sem cortar.
          doc.setFont("helvetica", "normal").setFontSize(7.5).setTextColor(...FRACO);
          doc.text(doc.splitTextToSize(limpo(rotulo), largura - 5).slice(0, 2), x + 3, y + 2);
          doc.setFont("helvetica", "bold").setFontSize(String(valor).length > 10 ? 9 : 12).setTextColor(...TEXTO);
          doc.text(doc.splitTextToSize(limpo(valor), largura - 5).slice(0, 2), x + 3, y + 13);
          if (i % 4 === 3 || i === itens.length - 1) y += 27;
        });
        y += 3;
      },
      // Barras em pé, para horas, dias e meses.
      colunas(nome, pares) {
        if (!pares.length) return;
        secao(nome, 62);
        const maximo = Math.max(1, ...pares.map(([, v]) => v));
        const passo = LARGURA / pares.length;
        pares.forEach(([rotulo, valor], i) => {
          const altura = (valor / maximo) * 34;
          const x = MARGEM + i * passo;
          doc.setFillColor(...VERMELHO).rect(x + passo * 0.15, y + 40 - altura, passo * 0.7, altura, "F");
          doc.setFont("helvetica", "normal").setFontSize(6.5).setTextColor(...FRACO);
          doc.text(numero(Math.round(valor)), x + passo / 2, y + 38 - altura, { align: "center" });
          doc.text(String(rotulo), x + passo / 2, y + 44, { align: "center" });
        });
        y += 52;
      },
      // Barras deitadas, para tipos e municípios.
      barras(nome, pares) {
        if (!pares.length) return;
        secao(nome, pares.length * 7 + 12);
        const maximo = Math.max(1, ...pares.map(([, v]) => v));
        doc.setFont("helvetica", "normal").setFontSize(8.5);
        for (const [rotulo, valor] of pares) {
          const largura = (valor / maximo) * 105;
          doc.setTextColor(...TEXTO).text(limpo(rotulo).slice(0, 34), MARGEM, y + 3);
          doc.setFillColor(...VERMELHO).rect(MARGEM + 60, y, largura, 4, "F");
          doc.text(numero(valor), MARGEM + 62 + largura, y + 3);
          y += 7;
        }
        y += 4;
      },
      tabela(nome, opcoes) {
        secao(nome, 30);
        doc.autoTable({
          ...opcoes, startY: y - 3, margin: { left: MARGEM, right: MARGEM, bottom: 16 },
          styles: { fontSize: 8, textColor: TEXTO, cellPadding: 1.8 }, headStyles: { fillColor: VERMELHO, textColor: 255 },
          didParseCell: (c) => (c.cell.text = c.cell.text.map(limpo)),
        });
        y = doc.lastAutoTable.finalY + 10;
      },
      salvar(arquivo) {
        const paginas = doc.getNumberOfPages();
        for (let p = 1; p <= paginas; p++) {
          doc.setPage(p).setFont("helvetica", "normal").setFontSize(8).setTextColor(...FRACO);
          doc.text("Painel de ocorrências - não oficial", MARGEM, 291);
          doc.text(`Página ${p} de ${paginas}`, MARGEM + LARGURA, 291, { align: "right" });
        }
        doc.save(`${arquivo}-${new Date().toLocaleDateString("en-CA")}.pdf`);
      },
    };
  }

  const tabelaDaTela = (seletor) => ({ html: document.querySelector(seletor).closest("table") });
  const agora = () => `gerado em ${new Date().toLocaleString("pt-BR")}`;

  function analise(a, municipio) {
    const r = novo("Relatório de análise do histórico", `${textos("#a-resumo")[0]} ${agora()}`);
    r.resumo(textos("#a-explica li"));
    r.numeros([...document.querySelectorAll("#a-achados li")].map((li) => [li.querySelector("span").textContent, li.querySelector("b").textContent]));
    const soma = (lista) => lista.reduce((s, n) => s + (n ?? 0), 0);
    r.colunas("Média por dia em cada hora", Array.from({ length: 24 }, (_, h) => [`${h}h`, soma(a.calor.map((d) => d[h])) / 7]));
    r.colunas("Média por dia da semana", a.calor.map((horas, i) => [SEMANA[i], soma(horas)]));
    r.barras("Veículos envolvidos em acidentes", a.veiculos.tipos);
    r.tabela("Previsão para os próximos 7 dias", { head: [["Dia", "Esperado"]], body: textos("#a-previsao li span").map((dia, i) => [dia, textos("#a-previsao li b")[i]]) });
    r.tabela("Ocorrências por 100 mil habitantes (por ano)", tabelaDaTela("#a-taxas"));
    r.tabela("Vias com mais acidentes", tabelaDaTela("#a-vias"));
    r.tabela(`Onde há mais vítimas graves${municipio ? ` (${municipio})` : ""}`, tabelaDaTela("#a-cidades"));
    r.tabela("Dias fora do comum", tabelaDaTela("#a-extremos"));
    r.salvar("relatorio-analise");
  }

  function previsao() {
    const r = novo("Relatório de previsão", `${textos("#p-resumo")[0]} ${agora()}`);
    r.resumo(textos("#p-explica li"));
    r.tabela("Próximos 7 dias", { head: [["Dia", "Ocorrências esperadas"]], body: textos("#p-dias button span").map((dia, i) => [dia, textos("#p-dias button b")[i]]) });
    if (!document.getElementById("p-cartao-conferencia").hidden) r.tabela("O que a previsão acertou e errou", tabelaDaTela("#p-conferencia"));
    r.tabela("Comparação dos modelos", tabelaDaTela("#p-modelos"));
    r.salvar("relatorio-previsao");
  }

  function ambulancias() {
    const r = novo("Estudo de bases de ambulância", `${textos("#c-resumo")[0]} ${agora()}`);
    r.resumo(textos("#c-explica li"));
    r.tabela("Onde ficariam as bases", { head: [["Ordem", "Município"]], body: textos("#c-lista li").map((nome, i) => [i + 1, nome]) });
    r.salvar("relatorio-ambulancias");
  }

  function ocorrencias(lista, municipio, tipo) {
    const r = novo("Relatório de ocorrências das últimas 24h", [municipio || "Paraná", tipo, agora()].filter(Boolean).join(" · "));
    const contar = (de) => {
      const total = new Map();
      for (const o of lista) total.set(de(o), (total.get(de(o)) || 0) + 1);
      return [...total].sort((a, b) => b[1] - a[1]);
    };
    const horaDe = (o) => Number(o.dataHora.slice(11, 13));
    const horas = new Map(contar(horaDe));
    const tipos = contar((o) => o.natureza.split(" - ")[0]);
    const cidades = contar((o) => o.municipio);
    const comVitima = lista.filter((o) => o.vitimas.total > 0).length;
    const graves = lista.filter((o) => /Grave|Óbito/.test(o.vitimas.gravidade)).length;
    const pico = [...horas].sort((a, b) => b[1] - a[1])[0];
    if (lista.length) {
      r.resumo([
        `Foram ${numero(lista.length)} ocorrências no período, ${numero(comVitima)} com vítimas e ${numero(graves)} graves ou com óbito.`,
        `O tipo mais comum foi ${tipos[0][0]}, com ${numero(tipos[0][1])}.`,
        `A cidade com mais registros foi ${cidades[0][0]}, com ${numero(cidades[0][1])}.`,
        `O horário de maior movimento foi o das ${pico[0]}h, com ${numero(pico[1])}.`,
      ]);
    } else r.resumo(["Não há ocorrências com os filtros escolhidos."]);
    r.numeros([["Ocorrências", numero(lista.length)], ["Com vítimas", numero(comVitima)], ["Graves ou com óbito", numero(graves)], ["Municípios", numero(cidades.length)]]);
    r.colunas("Por hora do dia", lista.length ? Array.from({ length: 24 }, (_, h) => [`${h}h`, horas.get(h) || 0]) : []);
    r.barras("Por tipo", tipos.slice(0, 8));
    r.barras("Municípios com mais ocorrências", cidades.slice(0, 10));
    r.tabela("Lista de ocorrências", {
      head: [["Data e hora", "Município", "Natureza", "Endereço", "Gravidade", "Registro"]],
      body: lista.map((o) => [o.dataHora, o.municipio, o.natureza, o.endereco, o.vitimas.gravidade || "-", o.registro]),
    });
    r.salvar("relatorio-ocorrencias");
  }

  return { analise, previsao, ambulancias, ocorrencias };
})();
