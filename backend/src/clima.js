// O tempo agora em cada município, pelo Open-Meteo (gratuito, sem chave).
// Só as coordenadas saem do computador: nunca o nome do município nem dados de ocorrências.
const { chave } = require("./analise");
const COORDENADAS = require("./municipios-pr.json");

const BASE = "https://api.open-meteo.com/v1/forecast";
const PRINCIPAIS = [
    "CURITIBA", "LONDRINA", "MARINGA", "CASCAVEL", "PONTA GROSSA", "FOZ DO IGUACU", "GUARAPUAVA", "PARANAGUA",
    "SAO JOSE DOS PINHAIS", "TOLEDO", "APUCARANA", "PARANAVAI", "CAMPO MOURAO", "UMUARAMA", "PATO BRANCO", "FRANCISCO BELTRAO",
    "UNIAO DA VITORIA", "TELEMACO BORBA", "CORNELIO PROCOPIO", "GUARATUBA",
];
// O estado traz todos os municípios (as principais primeiro). O serviço gratuito conta uma consulta por coordenada,
// então o estado inteiro é renovado a cada 90 min (~6 mil consultas por dia, abaixo do limite de 10 mil).
const TODOS = [...PRINCIPAIS, ...Object.keys(COORDENADAS).filter((n) => !PRINCIPAIS.includes(n)).sort()];
const LOTE = 25; // coordenadas por pedido, para o endereço não ficar longo demais
const VALIDADE_ESTADO_MS = 90 * 60 * 1000;
const ATUAL = "temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,wind_gusts_10m";
const DIARIO = "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_gusts_10m_max";
const CHUVA_FORTE_MM = 30;
const RAJADA_FORTE_KMH = 60;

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

function resumirDia(d, i) {
    return {
        dia: d.time?.[i], ...descrever(d.weather_code?.[i]),
        max: inteiro(d.temperature_2m_max?.[i]), min: inteiro(d.temperature_2m_min?.[i]),
        chuva: decimal(d.precipitation_sum?.[i]), prob: inteiro(d.precipitation_probability_max?.[i]), rajada: inteiro(d.wind_gusts_10m_max?.[i]),
    };
}

// Aviso só quando o dia de hoje pede atenção: chuva ou rajadas fortes.
function avisoDe(hoje) {
    if ((hoje.chuva ?? 0) >= CHUVA_FORTE_MM) return `Chuva forte prevista hoje (${CHUVA_FORTE_MM} mm ou mais): o modelo de previsão usa a chuva como um dos fatores.`;
    if ((hoje.rajada ?? 0) >= RAJADA_FORTE_KMH) return `Rajadas fortes previstas hoje (${RAJADA_FORTE_KMH} km/h ou mais).`;
    return null;
}

function resumir(municipio, { current: c, daily: d }) {
    const dias = (d.time || []).map((_, i) => resumirDia(d, i));
    const [lat, lon] = COORDENADAS[municipio];
    return {
        municipio, lat, lon,
        temperatura: inteiro(c.temperature_2m), sensacao: inteiro(c.apparent_temperature), umidade: inteiro(c.relative_humidity_2m),
        chuva: decimal(c.precipitation), vento: inteiro(c.wind_speed_10m), rajada: inteiro(c.wind_gusts_10m),
        ...descrever(c.weather_code), hora: String(c.time || "").slice(11, 16),
        max: inteiro(d.temperature_2m_max?.[0]), min: inteiro(d.temperature_2m_min?.[0]),
        chuvaDia: decimal(d.precipitation_sum?.[0]), probChuva: inteiro(d.precipitation_probability_max?.[0]),
        dias, aviso: dias[0] ? avisoDe(dias[0]) : null,
    };
}

// Para o estado, cada dia é a média das principais cidades (a condição é a da cidade mais frequente).
function mediaDosDias(cidades) {
    const media = (lista) => lista.reduce((s, n) => s + (n ?? 0), 0) / lista.length;
    return cidades[0].dias.map((base, i) => {
        const doDia = cidades.map((c) => c.dias[i]).filter(Boolean);
        const contagem = new Map();
        for (const d of doDia) contagem.set(d.descricao, (contagem.get(d.descricao) || 0) + 1);
        const comum = doDia.find((d) => d.descricao === [...contagem].sort((a, b) => b[1] - a[1])[0][0]);
        return {
            dia: base.dia, descricao: comum.descricao, icone: comum.icone,
            max: inteiro(media(doDia.map((d) => d.max))), min: inteiro(media(doDia.map((d) => d.min))),
            chuva: decimal(media(doDia.map((d) => d.chuva))), prob: inteiro(media(doDia.map((d) => d.prob))),
            rajada: Math.max(...doDia.map((d) => d.rajada ?? 0)),
        };
    });
}

function criarClima({ buscar = fetch, agora = Date.now, validadeMs = 10 * 60 * 1000, ligado = true, pausa = (ms) => new Promise((r) => setTimeout(r, ms)), espera = 4000 } = {}) {
    const guardado = new Map();
    let completando = null;

    async function consultar(nomes) {
        const locais = nomes.map((n) => COORDENADAS[n]);
        const url = `${BASE}?latitude=${locais.map((l) => l[0]).join(",")}&longitude=${locais.map((l) => l[1]).join(",")}`
            + `&current=${ATUAL}&daily=${DIARIO}&timezone=America%2FSao_Paulo&forecast_days=7`;
        let resposta;
        for (let tentativa = 0; ; tentativa++) {
            try {
                resposta = await buscar(url, { signal: AbortSignal.timeout(10000) });
            } catch {
                throw erro(502, "O serviço de clima não respondeu.");
            }
            // 429: o serviço pediu calma. Esperamos e tentamos de novo, sem insistir.
            if (resposta.status === 429 && tentativa < 2) { await pausa(espera * 5); continue; }
            break;
        }
        if (!resposta.ok) throw erro(502, `O serviço de clima respondeu ${resposta.status}.`);
        const corpo = await resposta.json();
        const lista = Array.isArray(corpo) ? corpo : [corpo];
        return nomes.map((nome, i) => resumir(nome, lista[i]));
    }

    async function consultarTodos(nomes) {
        const lotes = [];
        for (let i = 0; i < nomes.length; i += LOTE) lotes.push(nomes.slice(i, i + LOTE));
        const feitos = [];
        // Um lote por vez, com um respiro entre eles: o serviço limita as consultas por minuto.
        for (const [i, lote] of lotes.entries()) {
            if (i) await pausa(espera);
            feitos.push(...await consultar(lote));
        }
        return feitos;
    }

    const clima = async (municipio = "") => {
        if (!ligado) throw erro(404, "Clima desligado (CLIMA=0).");
        const nome = municipio && chave(municipio);
        if (nome && !COORDENADAS[nome]) throw erro(404, "Município não encontrado.");
        const lido = guardado.get(nome);
        if (lido && agora() - lido.em < (nome ? validadeMs : Math.max(validadeMs, VALIDADE_ESTADO_MS))) return lido.dados;
        let dados;
        if (nome) dados = (await consultar([nome]))[0];
        else {
            const montar = (estado) => ({ estado, dias: mediaDosDias(estado.slice(0, PRINCIPAIS.length)) });
            if (!lido) {
                // Primeira vez: mostra logo as principais e completa o estado inteiro por trás.
                dados = montar(await consultar(PRINCIPAIS));
                completando ||= consultarTodos(TODOS)
                    .then((estado) => guardado.set(nome, { em: agora(), dados: montar(estado) }))
                    .catch(() => guardado.delete(nome)) // tenta de novo no próximo pedido
                    .finally(() => { completando = null; });
            } else {
                // Renovação por trás: quem pede recebe o que já tinha, sem esperar os lotes.
                completando ||= consultarTodos(TODOS)
                    .then((estado) => guardado.set(nome, { em: agora(), dados: montar(estado) }))
                    .catch(() => guardado.set(nome, { em: agora() - VALIDADE_ESTADO_MS + 5 * 60 * 1000, dados: lido.dados })) // falhou: de novo em 5 min
                    .finally(() => { completando = null; });
                return lido.dados;
            }
        }
        guardado.set(nome, { em: agora(), dados });
        return dados;
    };
    clima.aguardar = () => completando; // para os testes esperarem o estado completo
    return clima;
}

module.exports = { criarClima, PRINCIPAIS, TODOS };
