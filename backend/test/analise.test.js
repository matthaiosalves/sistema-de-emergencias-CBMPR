// Cenários de features/analise.feature
const test = require("node:test");
const assert = require("node:assert");
const { analisar, criarAnalise } = require("../src/analise");
const historico = require("./fixtures/historico");

test("Cenário: Resumir o histórico", () => {
    const a = analisar(historico, { hoje: "2026-03-02", minimoGraves: 1 });

    // 01/01 a 01/03 são 60 dias; o dia 02/03 (hoje) fica de fora.
    assert.deepStrictEqual(a.periodo, { de: "2026-01-01", ate: "2026-03-01", dias: 60 });
    assert.strictEqual(a.porDia.length, 60);
    assert.strictEqual(a.total, a.porDia.reduce((soma, [, n]) => soma + n, 0));
    assert.strictEqual(a.calor.length, 7);
    assert.strictEqual(a.calor[0].length, 24);
    assert.strictEqual(a.achados.picoGeral, 18);
    assert.strictEqual(a.achados.picoTransito, 7);
    assert.ok(a.achados.graveFimDeSemana > a.achados.graveDiaUtil);
    assert.strictEqual(a.achados.semGravidade, 1);
    assert.deepStrictEqual(a.achados.nomesForaDaLista, ["CIDADE INVENTADA"]);
    assert.strictEqual(a.extremos[0].data, "2026-02-14");
    assert.strictEqual(a.cidadesGraves[0].municipio, "CASCAVEL");
    assert.strictEqual(a.meses.grupos["Incêndio"].length, 12);
});

test("Cenário: Prever os próximos sete dias", () => {
    const { previsao } = analisar(historico, { hoje: "2026-03-02" });

    assert.strictEqual(previsao.dias.length, 7);
    assert.strictEqual(previsao.dias[0].data, "2026-03-02"); // segunda
    assert.strictEqual(previsao.dias[0].esperado, 2.1); // uma das 8 segundas teve 3
    assert.strictEqual(previsao.dias[5].esperado, 3.1); // sábado, puxado pelo dia 14/02
    assert.ok(previsao.erro >= 0 && previsao.erroRepetindoOntem > previsao.erro);
    assert.strictEqual(analisar(historico, { hoje: "2026-01-10" }).previsao, null);
});

test("Cenário: Analisar um município", async () => {
    const a = analisar(historico, { hoje: "2026-03-02", municipio: "Maringá" });
    assert.strictEqual(a.total, 60);
    assert.strictEqual(a.periodo.dias, 60);

    // As linhas do banco são lidas uma vez e reaproveitadas por alguns minutos.
    let leituras = 0;
    let relogio = 0;
    const analise = criarAnalise({ carregar: async () => (leituras++, historico), agora: () => relogio, hoje: () => "2026-03-02" });
    await analise();
    assert.strictEqual((await analise("Maringá")).total, 60);
    assert.strictEqual(leituras, 1);
    relogio = 11 * 60 * 1000;
    await analise();
    assert.strictEqual(leituras, 2);
});
