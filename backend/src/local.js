// Converte o endereço em coordenadas pelo Nominatim (OpenStreetMap), gratuito e sem chave.
// A política de uso pede no máximo uma consulta por segundo, identificação e cache.
const MUNICIPIOS = require("./municipios-pr.json");

const chaveCidade = (nome) => nome.normalize("NFD").replace(/\p{Diacritic}/gu, "").toUpperCase().trim();

function limparEndereco(endereco) {
    const [antes] = endereco.split(/\s+ESQUINA\s+/i);
    const [, rua, numero] = /^(.*?)(?:,\s*n[º°o.]*\s*(\d+).*)?$/i.exec(antes.trim());
    return Number(numero) > 0 ? `${numero} ${rua}` : rua;
}

function criarLocalizador({ fetchFn = fetch, esperar = (ms) => new Promise((r) => setTimeout(r, ms)), agora = Date.now, intervaloMs = 1100 } = {}) {
    const cache = new Map();
    let fila = Promise.resolve();
    let ultima = 0;

    async function consultar(endereco, municipio, centro) {
        const falta = ultima + intervaloMs - agora();
        if (falta > 0) await esperar(falta);
        ultima = agora();
        const busca = new URLSearchParams({
            format: "jsonv2", limit: "1", addressdetails: "1", street: limparEndereco(endereco), city: municipio, state: "Paraná", country: "Brasil",
        });
        const resposta = await fetchFn(`https://nominatim.openstreetmap.org/search?${busca}`, {
            headers: { "user-agent": "painel-ocorrencias-local/2.0", "accept-language": "pt-BR" },
            signal: AbortSignal.timeout(8000),
        });
        if (!resposta.ok) throw new Error(`Nominatim respondeu ${resposta.status}.`);
        const [achado] = await resposta.json();
        const lat = Number(achado?.lat);
        const lon = Number(achado?.lon);
        // Descarta resultado longe da cidade informada (rua homônima em outro lugar).
        const perto = Math.abs(lat - centro[0]) < 0.5 && Math.abs(lon - centro[1]) < 0.5;
        if (!perto) return { lat: centro[0], lon: centro[1], preciso: false };
        // O bairro é o que o mapa (OpenStreetMap) diz para aquele ponto; a grade dos Bombeiros não traz esse dado.
        const a = achado.address || {};
        const bairro = a.suburb || a.neighbourhood || a.city_district || a.quarter;
        return bairro ? { lat, lon, preciso: true, bairro } : { lat, lon, preciso: true };
    }

    return function localizar({ endereco, municipio }) {
        const centro = MUNICIPIOS[chaveCidade(municipio)];
        if (!centro) return Promise.resolve(null);
        const chave = `${endereco}|${municipio}`;
        if (!cache.has(chave)) {
            const pedido = fila.then(() => consultar(endereco, municipio, centro)).catch(() => {
                // Falha de rede não fica em cache, para tentar de novo depois.
                cache.delete(chave);
                return { lat: centro[0], lon: centro[1], preciso: false };
            });
            fila = pedido;
            cache.set(chave, pedido);
            if (cache.size > 2000) cache.delete(cache.keys().next().value);
        }
        return cache.get(chave);
    };
}

module.exports = { limparEndereco, criarLocalizador, MUNICIPIOS };
