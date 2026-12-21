// Cenários de features/painel.feature: tempo agora no estado e em cada município
const test = require("node:test");
const assert = require("node:assert");
const { criarClima } = require("../src/clima");

const atual = { temperature_2m: 27.4, apparent_temperature: 29.1, relative_humidity_2m: 55, precipitation: 0.2, weather_code: 61, wind_speed_10m: 12.3, wind_gusts_10m: 25.8, time: "2026-12-20T15:00" };
const diario = { temperature_2m_max: [31.2], temperature_2m_min: [18.4], precipitation_sum: [4.6], precipitation_probability_max: [70] };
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
    assert.ok(c.icone);
    assert.strictEqual(c.municipio, "CASCAVEL");

    // Só as coordenadas saem; o nome do município não vai ao serviço de clima.
    assert.match(pedidos[0], /latitude=-24\.9\d*&longitude=-53\.4\d*/);
    assert.ok(!/cascavel/i.test(pedidos[0]));
});

test("Cenário: Ver o tempo agora no estado e em cada município (várias cidades)", async () => {
    const { pedidos, buscar } = falso((url) => {
        const n = url.match(/latitude=([^&]+)/)[1].split(",").length;
        return { ok: true, status: 200, json: async () => Array.from({ length: n }, () => ({ current: atual, daily: diario })) };
    });
    const estado = await criarClima({ buscar })("");
    assert.strictEqual(pedidos.length, 1, "uma só consulta para todas as cidades");
    assert.strictEqual(estado.estado.length, 8);
    assert.strictEqual(estado.estado[0].municipio, "CURITIBA");
    assert.strictEqual(estado.estado[0].temperatura, 27);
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
