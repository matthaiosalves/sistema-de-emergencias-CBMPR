// Cenários de features/painel.feature: indicadores com contexto
const test = require("node:test");
const assert = require("node:assert");
const Normal = require("../public/normal.js");

// 1 ocorrência por hora em todo dia da semana (24 por dia).
const uniforme = Array.from({ length: 7 }, () => Array(24).fill(1));
// 21/12/2026 10:30 no Paraná (UTC-3) = 13:30 UTC; é uma segunda-feira.
const agora = Date.parse("2026-12-21T10:30:00-03:00");

test("Cenário: Indicadores mostram se o movimento está normal", () => {
    assert.strictEqual(Normal.esperadoJanela(uniforme, agora, 24 * 60), 24);
    assert.strictEqual(Normal.esperadoJanela(uniforme, agora, 60), 1);
    assert.strictEqual(Normal.esperadoHoje(uniforme, agora), 10.5);
    // O dia da semana conta: só a segunda-feira tem movimento.
    const segunda = uniforme.map((h, d) => h.map(() => (d === 0 ? 2 : 0)));
    assert.strictEqual(Normal.esperadoHoje(segunda, agora), 21);
    assert.strictEqual(Normal.esperadoJanela(segunda, agora, 60), 2);
    // Atravessar a meia-noite troca o dia da semana: terça 00:30, a última hora é metade terça, metade segunda.
    const terca = Date.parse("2026-12-22T00:30:00-03:00");
    const doisDias = uniforme.map((h, d) => h.map(() => (d === 0 ? 2 : d === 1 ? 4 : 0)));
    assert.strictEqual(Normal.esperadoJanela(doisDias, terca, 60), 3);
    assert.strictEqual(Normal.esperadoHoje(doisDias, terca), 2);
});

test("Cenário: Indicadores mostram se o movimento está normal (classificação)", () => {
    // 300 esperados num dia: o acaso e a variação do dia a dia deixam passar uns 15%.
    assert.deepStrictEqual(Normal.classificar(310, 300).nivel, 0);
    assert.deepStrictEqual(Normal.classificar(290, 300).nivel, 0);
    const alto = Normal.classificar(370, 300);
    assert.strictEqual(alto.nivel, 1);
    assert.strictEqual(alto.sentido, "acima");
    assert.strictEqual(Normal.classificar(450, 300).nivel, 2);
    assert.strictEqual(Normal.classificar(200, 300).sentido, "abaixo");
    // Numa hora, o acaso é bem maior em termos relativos.
    assert.strictEqual(Normal.classificar(16, 13).nivel, 0);
    assert.strictEqual(Normal.classificar(30, 13).nivel, 2);
    // Sem esperado não há o que comparar.
    assert.strictEqual(Normal.classificar(5, 0), null);
});

test("Cenário: Indicadores mostram se o movimento está normal (frase)", () => {
    assert.strictEqual(Normal.frase(Normal.classificar(305, 300), 305, 300), "dentro do normal");
    assert.strictEqual(Normal.frase(Normal.classificar(450, 300), 450, 300), "▲ 50% acima do normal");
    assert.strictEqual(Normal.frase(Normal.classificar(200, 300), 200, 300), "▼ 33% abaixo do normal");
});

test("Cenário: O normal acompanha o nível recente e não a média de todos os anos", () => {
    // Histórico de 24 por dia, mas os últimos 28 dias tiveram 36 por dia: o normal sobe 50%.
    const porDia = [...Array(100).fill(["d", 24]), ...Array(28).fill(["d", 36])];
    const escalado = Normal.escalar(uniforme, porDia, 24);
    assert.strictEqual(escalado[0][0], 1.5);
    assert.strictEqual(Normal.esperadoJanela(escalado, agora, 24 * 60), 36);
    // A forma da semana é preservada: só muda o nível.
    const forma = uniforme.map((h, d) => h.map(() => d + 1));
    const escalaDobro = Normal.escalar(forma, [...Array(28).fill(["d", 2 * 24])], 24);
    assert.strictEqual(escalaDobro[2][5], 6);
    // Poucos dias ou média zero: usa o histórico como está.
    assert.deepStrictEqual(Normal.escalar(uniforme, Array(10).fill(["d", 99]), 24), uniforme);
    assert.deepStrictEqual(Normal.escalar(uniforme, porDia, 0), uniforme);
});
