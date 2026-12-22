// Cenários de features/painel.feature: tempo agora no estado e em cada município
const test = require("node:test");
const assert = require("node:assert");
const { criarClima, PRINCIPAIS, TODOS } = require("../src/clima");

const atual = { temperature_2m: 27.4, apparent_temperature: 29.1, relative_humidity_2m: 55, precipitation: 0.2, weather_code: 61, wind_speed_10m: 12.3, wind_gusts_10m: 25.8, time: "2026-12-20T15:00" };
const diario = {
    time: ["2026-12-20", "2026-12-21", "2026-12-22"], weather_code: [61, 0, 95],
    temperature_2m_max: [31.2, 33.0, 24.6], temperature_2m_min: [18.4, 19.0, 17.2],
    precipitation_sum: [4.6, 0, 45.2], precipitation_probability_max: [70, 5, 95], wind_gusts_10m_max: [40, 30, 72],
};
const resposta = () => ({ ok: true, status: 200, json: async () => ({ current: atual, daily: diario }) });

function falso(corpo = resposta) {
    const pedidos = [];
    return { pedidos, buscar: async (url) => (pedidos.push(String(url)), corpo(String(url))) };
}

test("Cenário: Ver o tempo agora no estado e em cada município", async () => {
    const { pedidos, buscar } = falso();
    const clima = criarClima({ buscar });

    const c = await clima("Cascavel");
    assert.deepStrictEqual(
        { t: c.temperatura, s: c.sensacao, u: c.umidade, v: c.vento, r: c.rajada, ch: c.chuva, max: c.max, min: c.min, dia: c.chuvaDia, p: c.probChuva },
        { t: 27, s: 29, u: 55, v: 12, r: 26, ch: 0.2, max: 31, min: 18, dia: 4.6, p: 70 },
    );
    assert.strictEqual(c.descricao, "Chuva");
    // Os próximos dias vêm junto, para a Previsão mostrar o tempo ao lado de cada dia.
    assert.strictEqual(c.dias.length, 3);
    assert.deepStrictEqual(
        { dia: c.dias[2].dia, max: c.dias[2].max, min: c.dias[2].min, chuva: c.dias[2].chuva, prob: c.dias[2].prob, rajada: c.dias[2].rajada, descricao: c.dias[2].descricao },
        { dia: "2026-12-22", max: 25, min: 17, chuva: 45.2, prob: 95, rajada: 72, descricao: "Tempestade" },
    );
    assert.strictEqual(c.aviso, null, "hoje (4,6 mm, rajadas de 40) não pede aviso");
    assert.ok(c.icone);
    assert.strictEqual(c.municipio, "CASCAVEL");
    // As coordenadas vão junto para o mapa do tempo no painel.
    assert.ok(c.lat < -24 && c.lat > -25.5 && c.lon < -53 && c.lon > -54, "Cascavel fica perto de -24,9 / -53,4");

    // Só as coordenadas saem; o nome do município não vai ao serviço de clima.
    assert.match(pedidos[0], /latitude=-24\.9\d*&longitude=-53\.4\d*/);
    assert.ok(!/cascavel/i.test(pedidos[0]));
});

test("Cenário: Ver o tempo agora no estado e em cada município (várias cidades)", async () => {
    const { pedidos, buscar } = falso((url) => {
        const n = url.match(/latitude=([^&]+)/)[1].split(",").length;
        return { ok: true, status: 200, json: async () => Array.from({ length: n }, () => ({ current: atual, daily: diario })) };
    });
    const clima = criarClima({ buscar, pausa: async () => {} });
    // Na primeira vez as principais aparecem logo; o estado inteiro se completa por trás.
    assert.strictEqual((await clima("")).estado.length, PRINCIPAIS.length);
    await clima.aguardar();
    const estado = await clima("");
    assert.strictEqual(estado.estado.length, TODOS.length, "todos os municípios do Paraná");
    assert.strictEqual(TODOS.length, 399);
    assert.strictEqual(pedidos.length, 1 + Math.ceil(TODOS.length / 25), "em lotes, para o endereço não ficar enorme");
    assert.deepStrictEqual(estado.estado.slice(0, PRINCIPAIS.length).map((c) => c.municipio), PRINCIPAIS, "as principais vêm primeiro");
    assert.strictEqual(estado.estado[0].municipio, "CURITIBA");
    assert.strictEqual(estado.estado[0].temperatura, 27);
});

test("Cenário: Avisar de chuva ou vento forte previsto", async () => {
    const forte = (chuva, rajada) => ({ ok: true, status: 200, json: async () => ({ current: atual, daily: { ...diario, precipitation_sum: [chuva, 0, 0], wind_gusts_10m_max: [rajada, 30, 30] } }) });
    assert.match((await criarClima({ buscar: async () => forte(45, 40) })("CASCAVEL")).aviso, /Chuva forte prevista hoje/);
    assert.match((await criarClima({ buscar: async () => forte(2, 75) })("CASCAVEL")).aviso, /Rajadas fortes previstas hoje/);
    assert.strictEqual((await criarClima({ buscar: async () => forte(29, 59) })("CASCAVEL")).aviso, null);
});

test("Cenário: Tempo dos próximos dias para o estado inteiro", async () => {
    const { buscar } = falso((url) => {
        const n = url.match(/latitude=([^&]+)/)[1].split(",").length;
        return { ok: true, status: 200, json: async () => Array.from({ length: n }, () => ({ current: atual, daily: diario })) };
    });
    const estado = await criarClima({ buscar })("");
    // Para o estado, cada dia é a média das principais cidades.
    assert.strictEqual(estado.dias.length, 3);
    assert.deepStrictEqual([estado.dias[0].max, estado.dias[2].chuva], [31, 45.2]);
});

test("Cenário: O tempo é reaproveitado por alguns minutos", async () => {
    let agora = 1_000_000;
    const { pedidos, buscar } = falso();
    const clima = criarClima({ buscar, agora: () => agora, validadeMs: 10 * 60 * 1000 });
    await clima("TOLEDO");
    agora += 5 * 60 * 1000;
    await clima("toledo");
    assert.strictEqual(pedidos.length, 1);
    agora += 6 * 60 * 1000;
    await clima("TOLEDO");
    assert.strictEqual(pedidos.length, 2);
});

test("Cenário: Município desconhecido, clima desligado e serviço fora do ar", async () => {
    const { buscar } = falso();
    await assert.rejects(criarClima({ buscar })("NAO EXISTE"), (e) => e.status === 404 && /Município/.test(e.message));
    await assert.rejects(criarClima({ buscar, ligado: false })("CASCAVEL"), (e) => e.status === 404 && /desligado/.test(e.message));
    const fora = falso(() => ({ ok: false, status: 503, json: async () => ({}) }));
    await assert.rejects(criarClima({ buscar: fora.buscar })("CASCAVEL"), (e) => e.status === 502);
});
