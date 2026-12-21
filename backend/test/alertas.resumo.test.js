// Cenários de features/painel.feature: resumo dos alertas da semana
const test = require("node:test");
const assert = require("node:assert");
const Alertas = require("../public/alertas.js");

const alerta = (dia, pct, nivel, ...fatores) => ({ dia, pct, nivel, fatores: fatores.map((nome) => ({ nome, efeito: 10 })) });

test("Cenário: Resumir vários alertas do mesmo lado numa frase só", () => {
    const resumo = Alertas.resumir([
        alerta("2026-12-21", 11, "atencao", "Temperatura máxima", "Chuva prevista"),
        alerta("2026-12-24", 16, "alto", "Temperatura máxima"),
        alerta("2026-12-22", 10, "atencao", "Temperatura máxima", "Dia da semana"),
        alerta("2026-12-26", 10, "atencao", "Dia da semana"),
    ]);
    assert.deepStrictEqual(
        { sentido: resumo.sentido, nivel: resumo.nivel, de: resumo.de, ate: resumo.ate, min: resumo.min, max: resumo.max, pico: resumo.pico, fator: resumo.fator, total: resumo.total },
        { sentido: "acima", nivel: "alto", de: "2026-12-21", ate: "2026-12-26", min: 10, max: 16, pico: "2026-12-24", fator: "Temperatura máxima", total: 4 },
    );
});

test("Cenário: Resumir vários alertas do mesmo lado numa frase só (poucos ou mistos)", () => {
    // Menos de 3 alertas: nada a resumir.
    assert.strictEqual(Alertas.resumir([alerta("2026-12-21", 11, "atencao", "Chuva"), alerta("2026-12-22", 12, "atencao", "Chuva")]), null);
    assert.strictEqual(Alertas.resumir([]), null);
    // Misturados: resume o lado que tem 3 ou mais; os outros seguem só como chips do dia.
    const misto = Alertas.resumir([
        alerta("2026-12-21", 11, "atencao", "Chuva"), alerta("2026-12-22", -12, "atencao", "Feriado"),
        alerta("2026-12-23", 13, "atencao", "Chuva"), alerta("2026-12-24", 14, "atencao", "Chuva"),
    ]);
    assert.strictEqual(misto.sentido, "acima");
    assert.strictEqual(misto.total, 3);
    // Sem um motivo que aparece na maioria, não inventa causa.
    const variado = Alertas.resumir([
        alerta("2026-12-21", 11, "atencao", "Chuva"), alerta("2026-12-22", 12, "atencao", "Feriado"),
        alerta("2026-12-23", 13, "atencao", "Temperatura máxima"),
    ]);
    assert.strictEqual(variado.fator, null);
    // Abaixo do normal também.
    const abaixo = Alertas.resumir([alerta("2026-12-25", -20, "alto", "Feriado"), alerta("2026-12-26", -12, "atencao", "Feriado"), alerta("2026-12-27", -11, "atencao", "Feriado")]);
    assert.strictEqual(abaixo.sentido, "abaixo");
    assert.strictEqual(abaixo.max, 20);
    assert.strictEqual(abaixo.pico, "2026-12-25");
});
