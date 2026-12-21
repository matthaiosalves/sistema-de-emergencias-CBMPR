// O tempo agora em cada município, pelo Open-Meteo (gratuito, sem chave).
// Só as coordenadas saem do computador: nunca o nome do município nem dados de ocorrências.
const { chave } = require("./analise");
const COORDENADAS = require("./municipios-pr.json");

const BASE = "https://api.open-meteo.com/v1/forecast";
const PRINCIPAIS = ["CURITIBA", "LONDRINA", "MARINGA", "CASCAVEL", "PONTA GROSSA", "FOZ DO IGUACU", "GUARAPUAVA", "PARANAGUA"];
const ATUAL = "temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,wind_gusts_10m";
const DIARIO = "temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max";

// Códigos WMO do Open-Meteo.
const CODIGOS = [
    [[0], "Céu limpo", "☀️"], [[1], "Poucas nuvens", "🌤️"], [[2], "Parcialmente nublado", "⛅"], [[3], "Nublado", "☁️"],
    [[45, 48], "Neblina", "🌫️"], [[51, 53, 55, 56, 57], "Garoa", "🌦️"], [[61, 63, 65, 66, 67], "Chuva", "🌧️"],
    [[71, 73, 75, 77, 85, 86], "Neve", "❄️"], [[80, 81, 82], "Pancadas de chuva", "🌧️"], [[95, 96, 99], "Tempestade", "⛈️"],
];
const descrever = (codigo) => {
    const [, texto, icone] = CODIGOS.find(([codigos]) => codigos.includes(codigo)) || [0, "Sem informação", "·"];
    return { descricao: texto, icone };
};

const inteiro = (n) => (n === null || n === undefined ? null : Math.round(n));
const decimal = (n) => (n === null || n === undefined ? null : Math.round(n * 10) / 10);
const erro = (status, mensagem) => Object.assign(new Error(mensagem), { status });

function resumir(municipio, { current: c, daily: d }) {
    return {
        municipio,
        temperatura: inteiro(c.temperature_2m), sensacao: inteiro(c.apparent_temperature), umidade: inteiro(c.relative_humidity_2m),
        chuva: decimal(c.precipitation), vento: inteiro(c.wind_speed_10m), rajada: inteiro(c.wind_gusts_10m),
        ...descrever(c.weather_code), hora: String(c.time || "").slice(11, 16),
        max: inteiro(d.temperature_2m_max?.[0]), min: inteiro(d.temperature_2m_min?.[0]),
        chuvaDia: decimal(d.precipitation_sum?.[0]), probChuva: inteiro(d.precipitation_probability_max?.[0]),
    };
}

function criarClima({ buscar = fetch, agora = Date.now, validadeMs = 10 * 60 * 1000, ligado = true } = {}) {
    const guardado = new Map();

    async function consultar(nomes) {
        const locais = nomes.map((n) => COORDENADAS[n]);
        const url = `${BASE}?latitude=${locais.map((l) => l[0]).join(",")}&longitude=${locais.map((l) => l[1]).join(",")}`
            + `&current=${ATUAL}&daily=${DIARIO}&timezone=America%2FSao_Paulo&forecast_days=1`;
        let resposta;
        try {
            resposta = await buscar(url, { signal: AbortSignal.timeout(10000) });
        } catch {
            throw erro(502, "O serviço de clima não respondeu.");
        }
        if (!resposta.ok) throw erro(502, `O serviço de clima respondeu ${resposta.status}.`);
        const corpo = await resposta.json();
        const lista = Array.isArray(corpo) ? corpo : [corpo];
        return nomes.map((nome, i) => resumir(nome, lista[i]));
    }

    return async (municipio = "") => {
        if (!ligado) throw erro(404, "Clima desligado (CLIMA=0).");
        const nome = municipio && chave(municipio);
        if (nome && !COORDENADAS[nome]) throw erro(404, "Município não encontrado.");
        const lido = guardado.get(nome);
        if (lido && agora() - lido.em < validadeMs) return lido.dados;
        const dados = nome ? (await consultar([nome]))[0] : { estado: await consultar(PRINCIPAIS) };
        guardado.set(nome, { em: agora(), dados });
        return dados;
    };
}

module.exports = { criarClima, PRINCIPAIS };
