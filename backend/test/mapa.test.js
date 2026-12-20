// Cenários de features/mapa.feature
const test = require("node:test");
const assert = require("node:assert");
const http = require("http");
const { limparEndereco, criarLocalizador } = require("../src/local");
const { criarPainel } = require("../src/painel");

const resposta = (dados) => ({ ok: true, json: async () => dados });
const CASCAVEL = { endereco: "RUA BORORÓS, nº 939", municipio: "CASCAVEL" };

test("limpa o endereço antes de procurar", () => {
    assert.strictEqual(limparEndereco("RUA BORORÓS, nº 939"), "939 RUA BORORÓS");
    assert.strictEqual(limparEndereco("estrada Piquiri, n° 0"), "estrada Piquiri");
    assert.strictEqual(limparEndereco("RUA ESTRADA DA PEDREIRA ESQUINA COM RUA ROMARIO"), "RUA ESTRADA DA PEDREIRA");
});

test("Cenário: Respeitar o serviço gratuito de localização", async () => {
    const urls = [];
    const pausas = [];
    let relogio = 10000;
    const localizar = criarLocalizador({
        fetchFn: async (url, opcoes) => {
            urls.push(url);
            assert.ok(opcoes.headers["user-agent"]);
            return resposta([{ lat: "-24.95", lon: "-53.45" }]);
        },
        agora: () => relogio,
        esperar: async (ms) => {
            pausas.push(ms);
            relogio += ms;
        },
    });

    const [a, b] = await Promise.all([localizar(CASCAVEL), localizar({ ...CASCAVEL, endereco: "RUA B, nº 1" })]);
    assert.deepStrictEqual(a, { lat: -24.95, lon: -53.45, preciso: true });
    assert.ok(b.preciso);
    assert.deepStrictEqual(pausas, [1100]);
    await localizar(CASCAVEL);
    assert.strictEqual(urls.length, 2);
    assert.match(urls[0], /nominatim\.openstreetmap\.org\/search\?.*city=CASCAVEL/);
});

test("Cenário: Endereço não encontrado", async () => {
    // Sem resultado, resultado longe da cidade e serviço fora do ar caem no centro da cidade.
    for (const fetchFn of [async () => resposta([]), async () => resposta([{ lat: "-25.43", lon: "-49.27" }]), async () => { throw new Error("fora"); }]) {
        const local = await criarLocalizador({ fetchFn, esperar: async () => {} })(CASCAVEL);
        assert.strictEqual(local.preciso, false);
        assert.ok(Math.abs(local.lat + 24.96) < 0.2 && Math.abs(local.lon + 53.46) < 0.2);
    }
    assert.strictEqual(await criarLocalizador({ fetchFn: async () => resposta([]), esperar: async () => {} })({ endereco: "X", municipio: "NARNIA" }), null);
});

test("Cenário: Ver o local no modal com rota", async (t) => {
    const pedidos = [];
    const painel = criarPainel({ intervaloMs: 90000, localizar: async (o) => (pedidos.push(o.registro), { lat: -24.9, lon: -53.4, preciso: true }) });
    await new Promise((r) => painel.servidor.listen(0, "127.0.0.1", r));
    t.after(() => (painel.servidor.closeAllConnections(), painel.servidor.close()));
    painel.iniciarCiclo();
    painel.etapa("extrair", { status: "ok", total: 1, ms: 1, ocorrencias: [{ ...CASCAVEL, registro: "R1", dataHora: "20/12/2026 00:46", natureza: "APH", vitimas: "" }] });

    const pedir = (caminho, headers = { "x-painel": "1" }) =>
        fetch(`http://127.0.0.1:${painel.servidor.address().port}${caminho}`, { headers });
    assert.deepStrictEqual(await (await pedir("/api/local?registro=R1")).json(), { lat: -24.9, lon: -53.4, preciso: true });
    // Só endereços que estão no painel, e só a pedido da própria página.
    assert.strictEqual((await pedir("/api/local?registro=OUTRO")).status, 404);
    assert.strictEqual((await pedir("/api/local?registro=R1", {})).status, 403);
    assert.deepStrictEqual(pedidos, ["R1"]);
    assert.ok((await (await pedir("/api/municipios")).json()).CURITIBA);
    assert.strictEqual((await pedir("/vendor/leaflet.js")).status, 200);
    assert.strictEqual((await pedir("/vendor/leaflet.css")).status, 200);
    assert.match((await pedir("/")).headers.get("content-security-policy"), /tile\.openstreetmap\.org/);
});
