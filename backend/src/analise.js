// Análise do histórico: recebe as linhas do banco e devolve só números agregados.
const { MUNICIPIOS } = require("./local");
// Estimativa do IBGE (tabela 6579), baixada uma vez.
const POPULACAO = require("./populacao-pr.json");

const DIA_MS = 24 * 60 * 60 * 1000;
const SEMANAS = 8; // quantas semanas anteriores entram na previsão
const GRUPOS = ["Acidente de Transito", "APH", "Busca e Salvamento", "Incêndio"];

// Sem acento, porque o site e a lista oficial escrevem de formas diferentes.
const chave = (nome) => nome.normalize("NFD").replace(/\p{Diacritic}/gu, "").toUpperCase().trim();
const oficiais = new Set(Object.keys(MUNICIPIOS).map(chave));

const grupoDe = (natureza) => natureza.split(" - ")[0];
const emMs = (dia) => Date.parse(`${dia}T00:00:00Z`);
const somarDias = (dia, n) => new Date(emMs(dia) + n * DIA_MS).toISOString().slice(0, 10);
const diaDaSemana = (dia) => (new Date(emMs(dia)).getUTCDay() + 6) % 7; // 0 = segunda
const media = (valores) => (valores.length ? valores.reduce((a, b) => a + b, 0) / valores.length : 0);
const uma = (n) => Math.round(n * 10) / 10;

function contar(lista, de) {
    const total = new Map();
    for (const item of lista) total.set(de(item), (total.get(de(item)) || 0) + 1);
    return total;
}
const maior = (mapa) => [...mapa].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

// O site escreve a mesma via de várias formas: "AV"/"AVENIDA", "PR 151"/"PR-151".
function viaDe(endereco = "") {
    const via = chave(endereco.split(/,| ESQUINA COM /i)[0])
        .replace(/\bAVENIDA\b|\bAV\./g, "AV")
        .replace(/\bRODOVIA\b|\bROD\./g, "ROD")
        .replace(/\s+/g, " ")
        .trim();
    const rodovia = /\b(BR|PR)[ -]?(\d{3})\b/.exec(via);
    return rodovia ? `${rodovia[1]}-${rodovia[2]}` : via;
}

// Só o tipo ("Motocicleta"): marca, modelo e cor ficam de fora.
const tiposDeVeiculo = (texto = "") => texto.split(";").map((v) => v.split(" - ")[0].trim()).filter(Boolean);

function veiculosDe(acidentes) {
    const informados = acidentes.map((l) => tiposDeVeiculo(l.veiculos)).filter((tipos) => tipos.length);
    const pct = (parte, todo) => (todo ? uma((100 * parte) / todo) : 0);
    return {
        informados: pct(informados.length, acidentes.length),
        tipos: [...contar(informados.flat(), (t) => t)].sort((a, b) => b[1] - a[1]).slice(0, 6),
        comMoto: pct(informados.filter((tipos) => tipos.includes("Motocicleta")).length, informados.length),
    };
}

function viasDe(acidentes) {
    const comVia = acidentes.map((l) => ({ via: viaDe(l.endereco), municipio: l.municipio })).filter((l) => l.via);
    return [...contar(comVia, (l) => `${l.via}|${l.municipio}`)]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([par, total]) => ({ via: par.split("|")[0], municipio: par.split("|")[1], total }));
}

// Média do mesmo dia da semana nas semanas anteriores; o erro é medido nos últimos 90 dias.
function prever(totais, dias) {
    if (dias.length < 28) return null;
    const esperado = (dia) => {
        const anteriores = [];
        for (let k = 1; k <= SEMANAS; k++) {
            // Para datas futuras, recua até a última semana que já tem dado.
            let base = somarDias(dia, -7 * k);
            while (base > dias[dias.length - 1]) base = somarDias(base, -7);
            if (totais.has(base)) anteriores.push(totais.get(base));
        }
        return anteriores.length >= 3 ? media(anteriores) : null;
    };
    const erros = [];
    const errosOntem = [];
    for (const dia of dias.slice(-90)) {
        const previsto = esperado(dia);
        const ontem = totais.get(somarDias(dia, -1));
        if (previsto === null || ontem === undefined) continue;
        erros.push(Math.abs(totais.get(dia) - previsto));
        errosOntem.push(Math.abs(totais.get(dia) - ontem));
    }
    if (!erros.length) return null;
    const ultimo = dias[dias.length - 1];
    return {
        dias: Array.from({ length: 7 }, (_, i) => {
            const data = somarDias(ultimo, i + 1);
            return { data, esperado: uma(esperado(data)) };
        }),
        erro: uma(media(erros)),
        erroRepetindoOntem: uma(media(errosOntem)),
    };
}

// Dias entre o primeiro e o último sem nenhum registro no estado.
function diasSemColeta(dias) {
    const faltando = [];
    for (let dia = dias[0]; dia && dia < dias[dias.length - 1]; dia = somarDias(dia, 1)) {
        if (!dias.includes(dia)) faltando.push(dia);
    }
    return faltando;
}

// Ocorrências por 100 mil habitantes ao ano, para cidade grande não ganhar só por ser grande.
function taxasDe(linhas, dias, populacao, minimo) {
    if (!dias.length) return [];
    const habitantes = new Map(Object.entries(populacao).map(([nome, n]) => [chave(nome), n]));
    return [...contar(linhas, (l) => l.municipio)]
        .map(([nome, total]) => ({ municipio: nome, ocorrencias: total, populacao: habitantes.get(chave(nome)) || 0 }))
        .filter((c) => c.populacao >= minimo)
        .map((c) => ({ ...c, por100mil: Math.round((c.ocorrencias / c.populacao) * 100000 * (365 / dias.length)) }))
        .sort((a, b) => b.por100mil - a.por100mil)
        .slice(0, 10);
}

function analisar(todas, { hoje, municipio = "", minimoGraves = 300, populacao = POPULACAO, minimoHabitantes = 20000 } = {}) {
    // O dia de hoje ainda não acabou e puxaria as médias para baixo.
    const completas = todas.filter((l) => l.dia < hoje);
    // Os dias vêm do estado inteiro: numa cidade, um dia sem ocorrência vale zero.
    const dias = [...new Set(completas.map((l) => l.dia))].sort();
    const linhas = municipio ? completas.filter((l) => chave(l.municipio) === chave(municipio)) : completas;

    const totais = new Map(dias.map((d) => [d, 0]));
    for (const l of linhas) totais.set(l.dia, totais.get(l.dia) + 1);

    const diasPorSemana = contar(dias, diaDaSemana);
    const calor = Array.from({ length: 7 }, () => Array(24).fill(0));
    for (const l of linhas) calor[diaDaSemana(l.dia)][l.hora]++;
    calor.forEach((horas, d) => horas.forEach((n, h) => (horas[h] = uma(n / (diasPorSemana.get(d) || 1)))));

    // Em que hora cada uma das maiores cidades mais chama: a parte (%) das ocorrências dela em cada hora.
    const cidadeHora = { cidades: [], matriz: [] };
    if (!municipio) {
        for (const [nome] of [...contar(completas, (l) => l.municipio)].sort((a, b) => b[1] - a[1]).slice(0, 10)) {
            const horas = Array(24).fill(0);
            const dela = completas.filter((l) => l.municipio === nome);
            for (const l of dela) horas[l.hora]++;
            cidadeHora.cidades.push(nome);
            cidadeHora.matriz.push(horas.map((n) => Math.round((n / dela.length) * 1000) / 10));
        }
    }

    // Média por dia de cada mês do ano, para meses com mais dias não parecerem maiores.
    const mesDe = (dia) => Number(dia.slice(5, 7)) - 1;
    const diasPorMes = contar(dias, mesDe);
    const mensal = (filtro) => {
        const total = Array(12).fill(0);
        for (const l of linhas) if (filtro(l)) total[mesDe(l.dia)]++;
        return total.map((n, m) => (diasPorMes.has(m) ? uma(n / diasPorMes.get(m)) : null));
    };

    // Graves e óbitos contados à parte: média por dia, por dia da semana e por mês.
    const gravidade = {
        mediaDia: {}, semana: {}, meses: {},
    };
    for (const [nome, valor] of [["graves", "Grave"], ["obitos", "Óbito"]]) {
        const so = linhas.filter((l) => l.gravidade === valor);
        const porSemana = Array(7).fill(0);
        for (const l of so) porSemana[diaDaSemana(l.dia)]++;
        gravidade.mediaDia[nome] = dias.length ? Math.round((so.length / dias.length) * 100) / 100 : 0;
        gravidade.semana[nome] = porSemana.map((n, d) => Math.round((n / (diasPorSemana.get(d) || 1)) * 100) / 100);
        // Eventos raros: duas casas, senão um óbito por mês some no arredondamento.
        const porMes = Array(12).fill(0);
        for (const l of so) porMes[mesDe(l.dia)]++;
        gravidade.meses[nome] = porMes.map((n, m) => (diasPorMes.has(m) ? Math.round((n / diasPorMes.get(m)) * 100) / 100 : null));
    }

    const transito = linhas.filter((l) => grupoDe(l.natureza) === "Acidente de Transito");
    const comVitima = linhas.filter((l) => l.vitimas_total > 0);
    const eGrave = (l) => l.gravidade === "Grave" || l.gravidade === "Óbito";
    const pctGrave = (lista) => (lista.length ? uma((100 * lista.filter(eGrave).length) / lista.length) : null);
    const vegetacao = mensal((l) => l.natureza === "Incêndio - Vegetação");
    const mesPico = Math.max(...vegetacao.map((v) => v ?? 0));

    const porCidade = new Map();
    for (const l of comVitima) {
        if (!porCidade.has(l.municipio)) porCidade.set(l.municipio, []);
        porCidade.get(l.municipio).push(l);
    }

    const extremos = [...totais]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([data, total]) => ({
            data,
            total,
            tipos: [...contar(linhas.filter((l) => l.dia === data), (l) => grupoDe(l.natureza))].sort((a, b) => b[1] - a[1]).slice(0, 3),
        }));

    return {
        periodo: { de: dias[0] ?? null, ate: dias[dias.length - 1] ?? null, dias: dias.length, faltando: diasSemColeta(dias) },
        taxas: taxasDe(linhas, dias, populacao, minimoHabitantes),
        total: linhas.length,
        mediaDia: uma(media([...totais.values()])),
        porDia: [...totais],
        calor,
        cidadeHora,
        meses: {
            grupos: Object.fromEntries(GRUPOS.map((g) => [g, mensal((l) => grupoDe(l.natureza) === g)])),
            vegetacao,
        },
        cidadesGraves: [...porCidade]
            .filter(([, lista]) => lista.length >= minimoGraves)
            .map(([nome, lista]) => ({ municipio: nome, ocorrencias: lista.length, pct: pctGrave(lista) }))
            .sort((a, b) => b.pct - a.pct)
            .slice(0, 10),
        gravidade,
        extremos,
        veiculos: veiculosDe(transito),
        vias: viasDe(transito),
        achados: {
            picoGeral: maior(contar(linhas, (l) => l.hora)),
            picoTransito: maior(contar(transito, (l) => l.hora)),
            graveFimDeSemana: pctGrave(comVitima.filter((l) => diaDaSemana(l.dia) >= 5)),
            graveDiaUtil: pctGrave(comVitima.filter((l) => diaDaSemana(l.dia) < 5)),
            mesPicoVegetacao: mesPico > 0 ? vegetacao.indexOf(mesPico) + 1 : null,
            semGravidade: comVitima.filter((l) => !l.gravidade).length,
            nomesForaDaLista: [...new Set(completas.map((l) => l.municipio))].filter((nome) => !oficiais.has(chave(nome))).sort(),
        },
        previsao: prever(totais, dias),
    };
}

const hojeNoParana = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

// Ler o ano inteiro custa caro, então as linhas são reaproveitadas por alguns minutos.
function criarAnalise({ carregar, agora = Date.now, hoje = hojeNoParana, validadeMs = 10 * 60 * 1000 }) {
    let leitura = null;
    let lidaEm = 0;
    return async (municipio = "") => {
        if (!leitura || agora() - lidaEm > validadeMs) {
            lidaEm = agora();
            leitura = carregar();
            leitura.catch(() => (leitura = null));
        }
        return analisar(await leitura, { hoje: hoje(), municipio });
    };
}

module.exports = { analisar, criarAnalise, chave };
