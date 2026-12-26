const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { abrirBatimento, lacuna } = require("../src/batimento");

const HORA = 3600 * 1000;

test("Cenário: Avisar quando o monitor ficou parado - lacuna maior que o limite", () => {
    const l = lacuna(1_000_000, 1_000_000 + 5 * HORA);
    assert.equal(l.horas, 5);
    assert.equal(l.de, 1_000_000);
    assert.equal(l.ate, 1_000_000 + 5 * HORA);
});

test("Cenário: Avisar quando o monitor ficou parado - pausa curta não avisa", () => {
    assert.equal(lacuna(1_000_000, 1_000_000 + 90 * 60 * 1000), null);
});

test("Cenário: Avisar quando o monitor ficou parado - primeira execução não avisa", () => {
    assert.equal(lacuna(null, Date.now()), null);
});

test("Cenário: Avisar quando o monitor ficou parado - a hora da última coleta sobrevive ao reinício", () => {
    const arquivo = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "bat-")), "batimento.json");
    const a = abrirBatimento(arquivo);
    assert.equal(a.ultimo(), null);
    a.marcar(123456);
    assert.equal(abrirBatimento(arquivo).ultimo(), 123456);
});

test("Cenário: Avisar quando o monitor ficou parado - arquivo corrompido vale como primeira execução", () => {
    const arquivo = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "bat-")), "batimento.json");
    fs.writeFileSync(arquivo, "{lixo");
    assert.equal(abrirBatimento(arquivo).ultimo(), null);
});
