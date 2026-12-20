const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { montarMensagens, enviarMensagem, LIMITE_DESCRICAO } = require("../src/discord");
const { abrirEstado } = require("../src/estado");
const { executarCiclo } = require("../src/monitor");
const { lerConfig } = require("../src/config");

const ocorrencia = (n, municipio = "CASCAVEL") => ({
    registro: `R${String(n).padStart(3, "0")}`,
    municipio,
    endereco: "RUA ``` MUITO LONGA ".repeat(4),
    natureza: "Incêndio - Edificação",
    dataHora: `20/12/2026 ${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`,
});
const lista = (quantidade) => Array.from({ length: quantidade }, (_, i) => ocorrencia(i + 1));

test("divide em mensagens dentro do limite sem perder ocorrências", () => {
    const mensagens = montarMensagens(lista(80));
    assert.ok(mensagens.length > 1);
    for (const { texto, registros } of mensagens) {
        assert.ok(texto.length <= LIMITE_DESCRICAO);
        for (const registro of registros) assert.ok(texto.includes(registro));
    }
    assert.strictEqual(mensagens.flatMap((m) => m.registros).length, 80);
    assert.deepStrictEqual(montarMensagens([]), []);
});

test("cada ocorrência vira um bloco sem cortes e com a formatação do site neutralizada", () => {
    const [{ texto }] = montarMensagens([
        {
            registro: "R1",
            municipio: "CASCAVEL",
            endereco: "RUA **A** [x](http://exemplo)",
            natureza: "Acidente de Transito - Queda de motocicleta",
            dataHora: "20/12/2026 00:46",
        },
    ]);
    assert.strictEqual(
        texto,
        "🚗 **Acidente de Transito - Queda de motocicleta**\n" +
            "📍 RUA \\*\\*A\\*\\* \\[x\\]\\(http://exemplo\\) — **CASCAVEL**\n" +
            "🕐 20/12/2026 00:46 · R1",
    );
});

test("espera e tenta de novo quando o Discord limita o envio", async () => {
    const respostas = [{ ok: false, status: 429, json: async () => ({ retry_after: 0.5 }) }, { ok: true }];
    const esperas = [];
    await enviarMensagem("https://exemplo", "oi", {
        fetchFn: async () => respostas.shift(),
        esperarFn: async (ms) => esperas.push(ms),
    });
    assert.deepStrictEqual(esperas, [500]);
    await assert.rejects(enviarMensagem("https://exemplo", "oi", { fetchFn: async () => ({ ok: false, status: 404 }) }));
});

test("primeira execução envia só as mais recentes e depois só as novas", async () => {
    const estado = abrirEstado(null);
    const enviados = [];
    let dados = lista(30).reverse();
    const deps = { buscar: async () => dados, enviar: async (t) => enviados.push(t), estado, enviarAoIniciar: 3 };

    assert.strictEqual(await executarCiclo(deps), 3);
    assert.match(enviados[0], /R028[\s\S]*R029[\s\S]*R030/);
    assert.doesNotMatch(enviados[0], /R027/);

    assert.strictEqual(await executarCiclo(deps), 0);
    dados = [ocorrencia(31), ...dados];
    assert.strictEqual(await executarCiclo(deps), 1);
    assert.strictEqual(enviados.length, 2);
});

test("o que falhou no envio é reenviado no ciclo seguinte", async () => {
    const estado = abrirEstado(null);
    let falhar = true;
    const deps = {
        buscar: async () => lista(5),
        enviar: async () => {
            if (falhar) throw new Error("fora do ar");
        },
        estado,
    };

    await assert.rejects(executarCiclo(deps));
    falhar = false;
    assert.strictEqual(await executarCiclo(deps), 5);
});

test("filtra por município ignorando acentos e maiúsculas", async () => {
    const deps = {
        buscar: async () => [ocorrencia(1, "MARINGA"), ocorrencia(2, "CASCAVEL")],
        enviar: async () => {},
        estado: abrirEstado(null),
        municipios: ["Maringá"],
    };
    assert.strictEqual(await executarCiclo(deps), 1);
});

test("o estado sobrevive a um reinício", (t) => {
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "estado-"));
    t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
    const arquivo = path.join(pasta, "estado.json");

    abrirEstado(arquivo).marcar(["R1"]);
    const reaberto = abrirEstado(arquivo);
    assert.strictEqual(reaberto.primeiraExecucao, false);
    assert.strictEqual(reaberto.jaViu("R1"), true);
});

test("valida a configuração", () => {
    assert.strictEqual(lerConfig({}).intervaloMs, 90000);
    assert.strictEqual(lerConfig({ INTERVALO_SEGUNDOS: "1" }).intervaloMs, 10000);
    assert.throws(() => lerConfig({ DISCORD_WEBHOOK_URL: "WEBHOOK_URL" }));
});
