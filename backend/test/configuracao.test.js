// Cenários de features/configuracao.feature
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { abrirConfiguracao } = require("../src/configuracao");
const { abrirEstado } = require("../src/estado");

const URL_OK = "https://discord.com/api/webhooks/123456789/abcDEF_ghi-JKL";
const arquivo = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), "cfg-")), "configuracao.json");

test("Cenário: Ligar e desligar o envio ao Discord", () => {
    const c = abrirConfiguracao({ arquivo: arquivo(), padrao: { webhook: URL_OK, intervaloS: 90 } });
    assert.strictEqual(c.webhookAtivo(), URL_OK);
    assert.strictEqual(c.publico().discord.ativo, true);

    c.salvar({ discordAtivo: false });
    assert.strictEqual(c.webhookAtivo(), "");
    // Desligar não apaga a URL: ela continua guardada para religar.
    assert.strictEqual(c.publico().discord.configurado, true);
    c.salvar({ discordAtivo: true });
    assert.strictEqual(c.webhookAtivo(), URL_OK);

    // Sem URL não há o que ligar.
    const vazia = abrirConfiguracao({ arquivo: arquivo(), padrao: { webhook: "", intervaloS: 90 } });
    assert.strictEqual(vazia.publico().discord.ativo, false);
    assert.throws(() => vazia.salvar({ discordAtivo: true }), /URL do webhook/);
});

test("Cenário: Trocar a URL do webhook sem expor o segredo", () => {
    const c = abrirConfiguracao({ arquivo: arquivo(), padrao: { webhook: "", intervaloS: 90 } });
    c.salvar({ webhook: URL_OK });
    const publico = JSON.stringify(c.publico());
    assert.ok(publico.includes("JKL") && !publico.includes("abcDEF") && !publico.includes("123456789"), "só o final aparece");
    assert.strictEqual(c.publico().discord.final, URL_OK.slice(-6));
    assert.throws(() => c.salvar({ webhook: "https://exemplo.com/hook" }), /webhook do Discord/);
    assert.throws(() => c.salvar({ webhook: "http://discord.com/api/webhooks/1/a" }), /webhook do Discord/);
    // Salvar vazio remove a URL e desliga o envio.
    c.salvar({ webhook: "" });
    assert.deepStrictEqual([c.publico().discord.configurado, c.publico().discord.ativo], [false, false]);
    // A primeira URL colada já liga o envio.
    c.salvar({ webhook: URL_OK });
    assert.strictEqual(c.publico().discord.ativo, true);
});

test("Cenário: Mudar o intervalo da consulta", () => {
    const c = abrirConfiguracao({ arquivo: arquivo(), padrao: { webhook: "", intervaloS: 90 } });
    assert.strictEqual(c.intervaloMs(), 90000);
    c.salvar({ intervaloS: 15 });
    assert.strictEqual(c.intervaloMs(), 15000);
    for (const ruim of [9, 3601, 1.5, "abc", null]) assert.throws(() => c.salvar({ intervaloS: ruim }), /entre 10 e 3600/);
    assert.strictEqual(c.intervaloMs(), 15000);
});

test("Cenário: O intervalo nunca fica abaixo de 10 segundos, nem por arquivo editado", () => {
    const f = arquivo();
    for (const ruim of [3, 0, -5, "x"]) {
        fs.writeFileSync(f, JSON.stringify({ intervaloS: ruim }));
        const c = abrirConfiguracao({ arquivo: f, padrao: { webhook: "", intervaloS: 90 } });
        assert.ok(c.intervaloMs() >= 10000, `valor ${ruim} não pode valer`);
    }
});

test("Cenário: As configurações ficam salvas", () => {
    const f = arquivo();
    const a = abrirConfiguracao({ arquivo: f, padrao: { webhook: "", intervaloS: 90 } });
    a.salvar({ webhook: URL_OK, discordAtivo: false, intervaloS: 20 });
    const b = abrirConfiguracao({ arquivo: f, padrao: { webhook: "", intervaloS: 90 } });
    assert.deepStrictEqual([b.webhookAtivo(), b.webhook(), b.intervaloMs()], ["", URL_OK, 20000]);
    // Um arquivo estragado não derruba o monitor: valem os padrões.
    fs.writeFileSync(f, "{ quebrado");
    assert.strictEqual(abrirConfiguracao({ arquivo: f, padrao: { webhook: "", intervaloS: 90 } }).intervaloMs(), 90000);
});

test("Cenário: Religar o Discord envia só as mais recentes", () => {
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "est-")), "estado.json");
    const estado = abrirEstado(f);
    estado.marcar(["A", "B"]);
    assert.strictEqual(estado.primeiraExecucao, false);
    estado.recomecar();
    assert.strictEqual(estado.primeiraExecucao, true);
    assert.strictEqual(estado.jaViu("A"), true);
});
