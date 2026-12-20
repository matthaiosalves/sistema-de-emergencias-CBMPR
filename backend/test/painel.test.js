// Cenários de servidor de features/painel.feature
const test = require("node:test");
const assert = require("node:assert");
const http = require("http");
const { criarPainel, resumirVitimas } = require("../src/painel");
const { executarCiclo } = require("../src/monitor");
const { abrirEstado } = require("../src/estado");

const ocorrencia = {
    registro: "R1", obm: "1º BBM", dataHora: "20/12/2026 00:46", municipio: "CASCAVEL",
    endereco: "RUA A", natureza: "Incêndio", veiculos: "", vitimas: "A B, Masculino, 30 anos Ferimentos Leves",
};

async function subir(t, opcoes) {
    const painel = criarPainel({ intervaloMs: 90000, ...opcoes });
    await new Promise((resolve) => painel.servidor.listen(0, "127.0.0.1", resolve));
    t.after(() => {
        painel.servidor.closeAllConnections();
        painel.servidor.close();
    });
    return { painel, porta: painel.servidor.address().port };
}

const pedir = (porta, caminho, { method = "GET", headers = {} } = {}) =>
    new Promise((resolve, reject) => {
        const req = http.request({ host: "127.0.0.1", port: porta, path: caminho, method, headers }, (res) => {
            let corpo = "";
            res.on("data", (parte) => {
                corpo += parte;
                // O fluxo de eventos não termina: basta a primeira carga.
                if (caminho === "/eventos" && corpo.includes("event: ocorrencias")) {
                    resolve({ status: res.statusCode, corpo });
                    req.destroy();
                }
            });
            res.on("end", () => resolve({ status: res.statusCode, corpo }));
        });
        req.on("error", reject);
        req.end();
    });

async function ciclo(painel, enviar) {
    painel.iniciarCiclo();
    const erro = await executarCiclo({
        buscar: async () => [ocorrencia],
        enviar,
        estado: abrirEstado(null),
        observar: painel.etapa,
    }).then(() => null, (e) => e);
    painel.terminarCiclo(erro);
}

test("Cenário: Acompanhar as etapas do ETL", async (t) => {
    const { painel, porta } = await subir(t);
    await ciclo(painel, async () => {});

    const { corpo } = await pedir(porta, "/eventos");
    for (const etapa of ["extrair", "transformar", "carregar"]) {
        assert.match(corpo, new RegExp(`"${etapa}":\\{"status":"ok","total":1`));
    }
    assert.match(corpo, /"extraidas":1,"novas":1,"enviadas":1/);
});

test("Cenário: Identificar a etapa que falhou", async (t) => {
    const { painel, porta } = await subir(t);
    await ciclo(painel, async () => {
        throw new Error("O Discord respondeu 500.");
    });

    const { corpo } = await pedir(porta, "/eventos");
    assert.match(corpo, /"carregar":\{"status":"erro"\}/);
    assert.match(corpo, /"erro":"O Discord respondeu 500\."/);
});

test("Cenário: Proteger os dados das vítimas", async (t) => {
    assert.deepStrictEqual(resumirVitimas(""), { total: 0, gravidade: "" });
    assert.deepStrictEqual(resumirVitimas("X, 20 anos Ferimentos Leves; Y, 40 anos Óbito"), { total: 2, gravidade: "Óbito" });

    const { painel, porta } = await subir(t);
    await ciclo(painel, async () => {});
    const { corpo } = await pedir(porta, "/eventos");
    assert.match(corpo, /"gravidade":"Leve"/);
    assert.doesNotMatch(corpo, /30 anos|Masculino/);
});

test("Cenário: Restringir o acesso ao painel", async (t) => {
    const { porta } = await subir(t);
    assert.match((await pedir(porta, "/")).corpo, /Painel de Ocorrências/);
    assert.strictEqual((await pedir(porta, "/app.js")).status, 200);
    assert.strictEqual((await pedir(porta, "/style.css")).status, 200);
    assert.strictEqual((await pedir(porta, "/emblema.svg")).status, 200);
    for (const caminho of ["/.env", "/../.env", "/constructor", "/src/painel.js"]) {
        assert.strictEqual((await pedir(porta, caminho)).status, 404, caminho);
    }
    assert.strictEqual((await pedir(porta, "/", { headers: { host: "exemplo.com" } })).status, 403);
});

test("Cenário: Atualizar sob demanda", async (t) => {
    let chamadas = 0;
    const { porta } = await subir(t, { atualizarAgora: () => chamadas++ });
    const atualizar = (headers) => pedir(porta, "/api/atualizar", { method: "POST", headers });

    assert.strictEqual((await atualizar({})).status, 403);
    assert.strictEqual((await atualizar({ "x-painel": "1" })).status, 202);
    assert.strictEqual((await atualizar({ "x-painel": "1" })).status, 429);
    assert.strictEqual(chamadas, 1);
});

test("Cenário: Usar um brasão guardado só neste computador", async (t) => {
    const fs = require("fs");
    const pasta = fs.mkdtempSync(require("path").join(require("os").tmpdir(), "brasao-"));
    t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
    const { porta } = await subir(t, { pastaLocal: pasta });

    assert.match((await pedir(porta, "/brasao")).corpo, /<svg/);
    fs.writeFileSync(require("path").join(pasta, "brasao.png"), "imagem-local");
    assert.strictEqual((await pedir(porta, "/brasao")).corpo, "imagem-local");
    assert.strictEqual((await pedir(porta, "/vendor/echarts.js")).status, 200);
});

test("Cenário: Painel sem banco de dados", async (t) => {
    const { porta } = await subir(t);
    const resposta = await pedir(porta, "/api/analise", { headers: { "x-painel": "1" } });
    assert.strictEqual(resposta.status, 404);
});

test("Cenário: Analisar um município (servidor)", async (t) => {
    const pedidos = [];
    const { porta } = await subir(t, { analise: async (municipio) => (pedidos.push(municipio), { total: 1 }) });
    assert.strictEqual((await pedir(porta, "/api/analise")).status, 403);
    const resposta = await pedir(porta, "/api/analise?municipio=Maring%C3%A1", { headers: { "x-painel": "1" } });
    assert.deepStrictEqual([resposta.status, JSON.parse(resposta.corpo)], [200, { total: 1 }]);
    assert.deepStrictEqual(pedidos, ["Maringá"]);
});

test("Cenário: Modelos ainda não calculados", async (t) => {
    const cabecalho = { headers: { "x-painel": "1" } };
    const { porta } = await subir(t, { modelos: async (nome) => (nome === "previsao" ? { escolhido: "x" } : null) });
    assert.strictEqual((await pedir(porta, "/api/modelos?nome=previsao")).status, 403);
    assert.strictEqual((await pedir(porta, "/api/modelos?nome=outro", cabecalho)).status, 404);
    assert.strictEqual((await pedir(porta, "/api/modelos?nome=cobertura", cabecalho)).status, 404);
    const resposta = await pedir(porta, "/api/modelos?nome=previsao", cabecalho);
    assert.deepStrictEqual([resposta.status, JSON.parse(resposta.corpo)], [200, { escolhido: "x" }]);
});
