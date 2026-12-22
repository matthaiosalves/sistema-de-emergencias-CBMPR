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

test("Cenário: Descobrir o bairro pelo mapa", async () => {
    const urls = [];
    const achado = (address) => async (url) => (urls.push(url), resposta([{ lat: "-24.95", lon: "-53.45", address }]));
    const localizar = (address) => criarLocalizador({ fetchFn: achado(address), esperar: async () => {} });
    assert.match((await (async () => { await localizar({ suburb: "Centro" })(CASCAVEL); return urls[0]; })()), /addressdetails=1/);
    // O nome do bairro vem de suburb, ou de neighbourhood, city_district e quarter quando faltar.
    assert.strictEqual((await localizar({ suburb: "Centro", neighbourhood: "Outro" })(CASCAVEL)).bairro, "Centro");
    assert.strictEqual((await localizar({ neighbourhood: "Jardim Europa" })({ ...CASCAVEL, endereco: "RUA B, nº 1" })).bairro, "Jardim Europa");
    assert.strictEqual((await localizar({ city_district: "Boa Vista" })({ ...CASCAVEL, endereco: "RUA C, nº 2" })).bairro, "Boa Vista");
    // Sem nome de bairro, a resposta continua igual à de antes.
    assert.deepStrictEqual(await localizar({ road: "Rua Bororós" })({ ...CASCAVEL, endereco: "RUA D, nº 3" }), { lat: -24.95, lon: -53.45, preciso: true });
    // Resultado longe da cidade, ou serviço fora do ar, cai no centro e não inventa bairro.
    const longe = criarLocalizador({ fetchFn: async () => resposta([{ lat: "-25.43", lon: "-49.27", address: { suburb: "Batel" } }]), esperar: async () => {} });
    assert.strictEqual((await longe(CASCAVEL)).bairro, undefined);
});

test("Cenário: Descobrir o bairro de todas as ocorrências aos poucos", async (t) => {
    const pedidos = [];
    let liberar;
    const portao = new Promise((r) => (liberar = r));
    const localizar = async (o) => {
        pedidos.push(o.registro);
        if (o.registro === "R1") await portao;
        return { lat: -24.9, lon: -53.4, preciso: o.registro !== "R3", ...(o.registro === "R3" ? {} : { bairro: `Bairro ${o.registro}` }) };
    };
    const painel = criarPainel({ intervaloMs: 90000, localizar, descobrirBairros: true });
    await new Promise((r) => painel.servidor.listen(0, "127.0.0.1", r));
    t.after(() => (painel.servidor.closeAllConnections(), painel.servidor.close()));
    const base = `http://127.0.0.1:${painel.servidor.address().port}`;
    const recebidas = [];
    const sse = await fetch(`${base}/eventos`);
    const leitor = sse.body.getReader();
    (async () => {
        let texto = "";
        for (;;) {
            const { value, done } = await leitor.read().catch(() => ({ done: true }));
            if (done) return;
            texto += Buffer.from(value).toString();
            for (const bloco of texto.split("\n\n").slice(0, -1)) {
                const [, nome, dados] = /^event: (\w+)\ndata: (.*)$/ms.exec(bloco) || [];
                if (nome === "ocorrencias") recebidas.push(JSON.parse(dados));
            }
            texto = texto.slice(texto.lastIndexOf("\n\n") + 2);
        }
    })();
    painel.iniciarCiclo();
    const lista = ["R1", "R2", "R3"].map((registro, i) => ({ ...CASCAVEL, endereco: `RUA ${i}, nº ${i}`, registro, dataHora: "20/12/2026 00:46", natureza: "APH", vitimas: "" }));
    painel.etapa("extrair", { status: "ok", total: 3, ms: 1, ocorrencias: lista });

    // Um de cada vez: enquanto a primeira não volta, as outras esperam.
    await new Promise((r) => setTimeout(r, 50));
    assert.deepStrictEqual(pedidos, ["R1"]);
    // Abrir os detalhes de outra ocorrência não espera a fila: a pedido da página vai direto ao localizador.
    const pedido = await fetch(`${base}/api/local?registro=R2`, { headers: { "x-painel": "1" } });
    assert.strictEqual((await pedido.json()).bairro, "Bairro R2");
    liberar();
    await new Promise((r) => setTimeout(r, 150));
    assert.deepStrictEqual([...new Set(pedidos)].sort(), ["R1", "R2", "R3"]);
    // A lista chega de novo com o bairro; quem caiu no centro da cidade fica sem.
    const ultima = recebidas.at(-1);
    assert.deepStrictEqual(ultima.map((o) => [o.registro, o.bairro]), [["R1", "Bairro R1"], ["R2", "Bairro R2"], ["R3", ""]]);
    // Uma nova rodada com as mesmas ocorrências não pergunta de novo.
    const antes = pedidos.length;
    painel.etapa("extrair", { status: "ok", total: 3, ms: 1, ocorrencias: lista });
    await new Promise((r) => setTimeout(r, 100));
    assert.strictEqual(pedidos.length, antes);
    assert.strictEqual(recebidas.at(-1)[0].bairro, "Bairro R1");
});
