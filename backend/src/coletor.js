// Consulta a grade de imprensa dos Bombeiros (aplicação ScriptCase) sem navegador.
const URL_GRADE = "http://www.bombeiroscascavel.com.br/sysbmnew/grid_imprensa/";

const CAMPOS = {
    rgo_nr_rgo: "registro",
    sigmavi_obm_obm: "obm",
    rgo_datahora_recebimento: "dataHora",
    rgo_municipio: "municipio",
    endereco: "endereco",
    evento: "natureza",
    vitimas: "vitimas",
    veiculos: "veiculos",
};

const ENTIDADES = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decodificar(texto) {
    return texto.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (original, codigo) => {
        if (codigo[0] !== "#") return ENTIDADES[codigo.toLowerCase()] ?? original;
        const hexa = codigo[1].toLowerCase() === "x";
        return String.fromCodePoint(parseInt(codigo.slice(hexa ? 2 : 1), hexa ? 16 : 10));
    });
}

function limpar(html) {
    const texto = html
        .replace(/<\/li>\s*<li>/gi, "; ")
        .replace(/<br\s*\/?>/gi, " ")
        .replace(/<[^>]+>/g, "");
    return decodificar(texto).replace(/\s+/g, " ").trim();
}

function extrairOcorrencias(html) {
    // Sem a área da grade, o site mudou ou respondeu com erro: falha em vez de parecer "sem ocorrências".
    if (!html.includes('id="sc_grid_body"')) {
        throw new Error("A resposta do site não contém a grade de ocorrências.");
    }

    const linhas = new Map();
    const celula = /<span id="id_sc_field_([a-z_]+)_(\d+)">([\s\S]*?)<\/span>\s*<\/td>/gi;
    for (const [, campo, linha, conteudo] of html.matchAll(celula)) {
        if (!CAMPOS[campo]) continue;
        if (!linhas.has(linha)) linhas.set(linha, {});
        linhas.get(linha)[CAMPOS[campo]] = limpar(conteudo);
    }

    const ocorrencias = [...linhas.values()]
        .filter((linha) => linha.registro)
        .map((linha) => Object.fromEntries(Object.values(CAMPOS).map((nome) => [nome, linha[nome] || ""])));

    if (ocorrencias.length === 0 && !html.includes("Registros não encontrados")) {
        throw new Error("Não foi possível ler a grade: o formato do site pode ter mudado.");
    }
    return ocorrencias;
}

function atributo(tag, nome) {
    const achado = new RegExp(`\\s${nome}\\s*=\\s*"([^"]*)"`, "i").exec(tag);
    return achado ? decodificar(achado[1]) : undefined;
}

// Reproduz o envio do formulário de busca, como o botão "Pesquisa" faria.
function montarBusca(html, { dia, mes, ano }) {
    const formulario = /<form name="F1"[\s\S]*?<\/form>/i.exec(html)?.[0];
    if (!formulario) throw new Error("Formulário de busca não encontrado no site.");

    const campos = new URLSearchParams();
    for (const [tag] of formulario.matchAll(/<input\b[^>]*>/gi)) {
        const nome = atributo(tag, "name");
        const marcavel = /^(radio|checkbox)$/i.test(atributo(tag, "type") || "");
        if (!nome || (marcavel && !/\schecked\b/i.test(tag))) continue;
        campos.append(nome, atributo(tag, "value") ?? "");
    }
    for (const [, nome, opcoes] of formulario.matchAll(/<select\b[^>]*?\sname="([^"]*)"[^>]*>([\s\S]*?)<\/select>/gi)) {
        const lista = [...opcoes.matchAll(/<option\b[^>]*>/gi)].map((m) => m[0]);
        const escolhida = lista.find((o) => /\sselected\b/i.test(o)) || lista[0] || "";
        campos.append(nome, atributo(escolhida, "value") ?? "");
    }

    campos.set("rgo_datahora_recebimento_dia", dia);
    campos.set("rgo_datahora_recebimento_mes", mes);
    campos.set("rgo_datahora_recebimento_ano", ano);
    campos.set("bprocessa", "pesq");
    return campos;
}

async function baixar(fetchFn, url, opcoes) {
    const resposta = await fetchFn(url, { ...opcoes, signal: AbortSignal.timeout(30000) });
    if (!resposta.ok) throw new Error(`O site respondeu ${resposta.status}.`);
    return { resposta, html: await resposta.text() };
}

async function buscarDia(data, fetchFn = fetch) {
    const inicial = await baixar(fetchFn, URL_GRADE);
    const cookie = inicial.resposta.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
    const headers = { cookie, referer: URL_GRADE };

    const busca = await baixar(fetchFn, URL_GRADE, {
        method: "POST",
        headers: { ...headers, "content-type": "application/x-www-form-urlencoded" },
        body: montarBusca(inicial.html, data).toString(),
    });
    const caminho = /'(index\.php\?nmgp_opcao=pesq[^']*)'/.exec(busca.html)?.[1];
    if (!caminho) throw new Error("O site não devolveu o resultado da busca.");

    const grade = await baixar(fetchFn, URL_GRADE + caminho, { headers });
    return extrairOcorrencias(grade.html);
}

const DIA_MS = 24 * 60 * 60 * 1000;

// Véspera e hoje, no fuso do Paraná.
function datasParaConsultar(agora = new Date()) {
    const formato = new Intl.DateTimeFormat("en-GB", {
        timeZone: "America/Sao_Paulo",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
    });
    const paraData = (instante) => {
        const p = Object.fromEntries(formato.formatToParts(instante).map((parte) => [parte.type, parte.value]));
        return { dia: p.day, mes: p.month, ano: p.year };
    };
    return [paraData(new Date(agora.getTime() - DIA_MS)), paraData(agora)];
}

// "20/12/2026 00:46" no horário do Paraná (sem horário de verão desde 2019).
function instante(dataHora) {
    const [, dia, mes, ano, hora] = /(\d{2})\/(\d{2})\/(\d{4}) (\d{2}:\d{2})/.exec(dataHora) || [];
    return ano ? Date.parse(`${ano}-${mes}-${dia}T${hora}:00-03:00`) : 0;
}

// Devolve sempre as últimas 24 horas. A véspera fica em cache para não dobrar os acessos ao site.
function criarBuscador({ buscar = buscarDia, validadeMs = 15 * 60 * 1000 } = {}) {
    let vespera = null;
    return async (agora = new Date()) => {
        const [ontem, hoje] = datasParaConsultar(agora);
        const chave = `${ontem.ano}-${ontem.mes}-${ontem.dia}`;
        if (!vespera || vespera.chave !== chave || agora.getTime() - vespera.lida >= validadeMs) {
            vespera = { chave, lida: agora.getTime(), lista: await buscar(ontem) };
        }
        const limite = agora.getTime() - DIA_MS;
        return [...vespera.lista, ...(await buscar(hoje))].filter((o) => instante(o.dataHora) >= limite);
    };
}

module.exports = { extrairOcorrencias, montarBusca, datasParaConsultar, buscarDia, criarBuscador, URL_GRADE };
