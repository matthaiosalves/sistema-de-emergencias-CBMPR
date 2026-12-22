// Estudo de cobertura fictício para a demonstração: a demanda de cada cidade é proporcional à população (não vem dos Bombeiros)
// e as bases são escolhidas de forma gulosa; as distâncias pelas estradas são as do próprio projeto.
const municipios = require("../src/municipios-pr.json");
const populacao = require("../src/populacao-pr.json");
const estradas = require("../src/distancias-pr.json");

const RAIOS = [20, 30, 50, 80];
const MAXIMO = 30;
const ATUAIS = ["APUCARANA", "CASCAVEL", "CIANORTE", "COLOMBO", "CURITIBA", "FOZ DO IGUACU", "FRANCISCO BELTRAO", "GUARAPUAVA", "IRATI", "IVAIPORA",
    "LONDRINA", "MARINGA", "PARANAGUA", "PARANAVAI", "PATO BRANCO", "PONTA GROSSA", "SANTO ANTONIO DA PLATINA", "SAO JOSE DOS PINHAIS", "TOLEDO", "UMUARAMA"];

function montar() {
    const posicao = new Map(estradas.nomes.map((n, i) => [n, i]));
    const km = (a, b) => estradas.km[posicao.get(a)][posicao.get(b)] ?? Infinity;
    const nomes = Object.keys(municipios).filter((n) => posicao.has(n));
    const demanda = Object.fromEntries(nomes.map((n) => [n, Math.round((populacao[n] || 5000) * 0.05)]));
    const total = nomes.reduce((s, n) => s + demanda[n], 0);
    const coberto = (bases, raio) => nomes.filter((n) => bases.some((b) => km(b, n) <= raio)).reduce((s, n) => s + demanda[n], 0);
    const pct = (valor) => Math.round((1000 * valor) / total) / 10;
    // Escolha gulosa: a cada passo entra a cidade que cobre mais demanda ainda descoberta (a sequência é a mesma para qualquer número de bases).
    const sequencia = (raio) => {
        const alcance = new Map(nomes.map((c) => [c, nomes.filter((n) => km(c, n) <= raio)]));
        const feito = new Set();
        const bases = [];
        while (bases.length < MAXIMO) {
            let melhor = null;
            for (const c of nomes) {
                if (bases.includes(c)) continue;
                const ganho = alcance.get(c).reduce((s, n) => s + (feito.has(n) ? 0 : demanda[n]), 0);
                if (!melhor || ganho > melhor.ganho) melhor = { c, ganho };
            }
            bases.push(melhor.c);
            for (const n of alcance.get(melhor.c)) feito.add(n);
        }
        return bases;
    };
    const cenarios = {};
    for (const raio of RAIOS) {
        cenarios[raio] = {};
        const todas = sequencia(raio);
        for (let p = 1; p <= MAXIMO; p++) cenarios[raio][p] = { bases: todas.slice(0, p), pct: pct(coberto(todas.slice(0, p), raio)) };
    }
    const descobertas = (raio) => nomes.filter((n) => ATUAIS.every((b) => km(b, n) > raio)).sort((a, b) => demanda[b] - demanda[a]).slice(0, 10)
        .map((n) => ({ nome: n, atendimentos: demanda[n], km: Math.round(Math.min(...ATUAIS.map((b) => km(b, n)))) }));
    return {
        geradoEm: "2026-03-02T08:00", periodo: ["2025-03-02", "2026-03-01"], raios: RAIOS, maximo: MAXIMO, total, estradas: true, semCoordenada: 0,
        atual: {
            bases: ATUAIS,
            pct: Object.fromEntries(RAIOS.map((r) => [r, pct(coberto(ATUAIS, r))])),
            otimo: Object.fromEntries(RAIOS.map((r) => [r, cenarios[r][ATUAIS.length].pct])),
            descobertas: Object.fromEntries(RAIOS.map((r) => [r, descobertas(r)])),
        },
        validacao: { dias: 60, bases: 8, raios: Object.fromEntries(RAIOS.map((r) => [r, { bases: cenarios[r][8].bases, passado: cenarios[r][8].pct, recente: cenarios[r][8].pct - 0.4, otimoRecente: cenarios[r][8].pct, perda: 0.4 }])) },
        locais: Object.fromEntries(nomes.map((n) => [n, [...municipios[n], demanda[n]]])),
        cenarios,
    };
}

module.exports = { montar };
