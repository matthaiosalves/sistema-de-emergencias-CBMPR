// Cenários de features/modelos.feature: acompanhar hoje se a previsão está acertando
const test = require("node:test");
const assert = require("node:assert");
const { criarHoje } = require("../src/hoje");

// 02/03/2026 15:30 no Paraná.
const agora = () => new Date("2026-03-02T18:30:00Z");
const linhas = [
    { hora: 8, municipio: "CASCAVEL" }, { hora: 8, municipio: "CASCAVEL" }, { hora: 14, municipio: "CASCAVEL" },
    { hora: 15, municipio: "TOLEDO" }, { hora: 9, municipio: "SÃO JOSÉ DOS PINHAIS" },
];

test("Cenário: Acompanhar hoje se a previsão está acertando", async () => {
    let pedido;
    const hoje = criarHoje({ carregar: async (dia) => ((pedido = dia), linhas), agora });

    const estado = await hoje("");
    assert.strictEqual(pedido, "2026-03-02");
    assert.deepStrictEqual({ dia: estado.dia, hora: estado.hora, minuto: estado.minuto, total: estado.total }, { dia: "2026-03-02", hora: 15, minuto: 30, total: 5 });
    assert.strictEqual(estado.horas.length, 24);
    assert.strictEqual(estado.horas[8], 2);

    // Uma cidade conta só as dela, sem se importar com acento ou maiúsculas.
    const cascavel = await hoje("Cascavel");
    assert.strictEqual(cascavel.total, 3);
    assert.strictEqual(cascavel.horas[14], 1);
    assert.strictEqual((await hoje("sao jose dos pinhais")).total, 1);
});
