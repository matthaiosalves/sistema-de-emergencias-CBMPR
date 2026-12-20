const test = require("node:test");
const assert = require("node:assert");
const { criarAlerta } = require("../src/alerta");

const falhas = async (alerta, vezes) => {
    for (let i = 0; i < vezes; i++) await alerta.falha(new Error("O site respondeu 503."));
};

test("avisa uma única vez após falhas seguidas e de novo quando volta", async () => {
    const avisos = [];
    const alerta = criarAlerta({ avisar: async (texto) => avisos.push(texto), limite: 3 });

    await falhas(alerta, 2);
    assert.strictEqual(avisos.length, 0);
    await falhas(alerta, 4);
    assert.strictEqual(avisos.length, 1);
    assert.match(avisos[0], /3 tentativas[\s\S]*503/);

    await alerta.sucesso();
    await alerta.sucesso();
    assert.strictEqual(avisos.length, 2);
    assert.match(avisos[1], /voltou/i);
});

test("um sucesso zera a contagem", async () => {
    const avisos = [];
    const alerta = criarAlerta({ avisar: async (texto) => avisos.push(texto), limite: 3 });

    await falhas(alerta, 2);
    await alerta.sucesso();
    await falhas(alerta, 2);
    assert.strictEqual(avisos.length, 0);
});

test("se o próprio aviso falhar, tenta de novo sem derrubar o monitor", async () => {
    const avisos = [];
    let discordFora = true;
    const alerta = criarAlerta({
        avisar: async (texto) => {
            if (discordFora) throw new Error("fora do ar");
            avisos.push(texto);
        },
        limite: 1,
    });

    await falhas(alerta, 1);
    discordFora = false;
    await falhas(alerta, 1);
    assert.strictEqual(avisos.length, 1);
});
