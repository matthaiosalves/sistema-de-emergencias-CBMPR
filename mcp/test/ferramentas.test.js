const test = require("node:test");
const assert = require("node:assert/strict");
const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
const { InMemoryTransport } = require("@modelcontextprotocol/sdk/inMemory.js");
const { criarServidor } = require("../src/servidor");

// Banco falso: guarda as consultas feitas e devolve o que cada teste combinar.
async function conectar(respostas = {}) {
    const consultas = [];
    const consultar = async (sql, params = []) => {
        consultas.push({ sql, params });
        const achou = Object.entries(respostas).find(([trecho]) => sql.includes(trecho));
        return achou ? achou[1] : [];
    };
    const servidor = criarServidor({ consultar });
    const [lado1, lado2] = InMemoryTransport.createLinkedPair();
    const cliente = new Client({ name: "teste", version: "1.0.0" });
    await Promise.all([servidor.connect(lado1), cliente.connect(lado2)]);
    const chamar = async (name, args) => {
        const r = await cliente.callTool({ name, arguments: args });
        return { ...r, json: r.content?.[0]?.text && !r.isError ? JSON.parse(r.content[0].text) : null, texto: r.content?.[0]?.text };
    };
    return { cliente, chamar, consultas };
}

test("Cenário: Listar as ferramentas disponíveis", async () => {
    const { cliente } = await conectar();
    const nomes = (await cliente.listTools()).tools.map((t) => t.name).sort();
    assert.deepEqual(nomes, ["comparar_com_o_normal", "dias_incompletos", "ocorrencias_por_dia", "previsao_e_acertos", "situacao_do_banco"]);
});

test("Cenário: Ocorrências por dia e tipo - devolve o total e a consulta", async () => {
    const { chamar } = await conectar({ "group by": [{ dia: "2026-12-24", grupo: "APH", total: 120 }, { dia: "2026-12-24", grupo: "Incêndio", total: 9 }] });
    const r = await chamar("ocorrencias_por_dia", { inicio: "2026-12-24", fim: "2026-12-24" });
    assert.deepEqual(r.json.dias, [{ dia: "2026-12-24", grupo: "APH", total: 120 }, { dia: "2026-12-24", grupo: "Incêndio", total: 9 }]);
    assert.match(r.json.consulta, /analytics\.stg_ocorrencias/);
});

test("Cenário: Ocorrências por dia e tipo - período maior que 366 dias é recusado", async () => {
    const { chamar, consultas } = await conectar();
    const r = await chamar("ocorrencias_por_dia", { inicio: "2025-01-01", fim: "2026-12-31" });
    assert.equal(r.isError, true);
    assert.match(r.texto, /366/);
    assert.equal(consultas.length, 0);
});

test("Cenário: Município escrito de qualquer jeito", async () => {
    const { chamar, consultas } = await conectar();
    await chamar("ocorrencias_por_dia", { inicio: "2026-12-01", fim: "2026-12-02", municipio: "Foz do Iguaçu" });
    assert.ok(consultas[0].params.includes("FOZ DO IGUACU"));
});

test("Cenário: Comparar um dia com o normal - usa as 8 semanas anteriores", async () => {
    const { chamar, consultas } = await conectar({ "stg_ocorrencias": [{ grupo: "APH", real: 130, normal: 112 }, { grupo: "Incêndio", real: 6, normal: 11 }] });
    const r = await chamar("comparar_com_o_normal", { dia: "2026-12-23" });
    assert.equal(r.json.tipos[0].diferenca, 18);
    assert.equal(r.json.tipos[1].diferenca, -5);
    const datas = consultas[0].params.find(Array.isArray);
    assert.equal(datas.length, 9);
    assert.equal(datas[0], "2026-12-23");
    assert.equal(datas[1], "2026-12-16");
    assert.equal(datas[8], "2026-10-28");
});

test("Cenário: Previsão e acertos - separa os dias incompletos", async () => {
    const dados = {
        versao: "diario-ridge-arvores-v4", geradoEm: "2026-12-31T08:00:00Z", saude: { nivel: "ok" },
        conferencia: [
            { dia: "2026-12-30", real: 380, previsto: 370, acertou: true, simulada: false, diferenca: -10 },
            { dia: "2026-12-29", real: 100, previsto: 360, acertou: false, simulada: false, diferenca: 260, incompleto: 8 },
        ],
    };
    const { chamar } = await conectar({ "modelos.resultados": [{ dados }] });
    const r = await chamar("previsao_e_acertos", { dias: 14 });
    assert.equal(r.json.versao, "diario-ridge-arvores-v4");
    assert.equal(r.json.conferidos.length, 1);
    assert.equal(r.json.incompletos[0].dia, "2026-12-29");
});

test("Cenário: Previsão e acertos - sem resultado ainda", async () => {
    const { chamar } = await conectar();
    const r = await chamar("previsao_e_acertos", {});
    assert.equal(r.isError, true);
    assert.match(r.texto, /ainda/i);
});

test("Cenário: Situação do banco - idade da ocorrência mais recente", async () => {
    const { chamar } = await conectar({ "public.ocorrencias": [{ total: 803316, primeiro_dia: "2020-01-01", ultima: new Date(Date.now() - 3 * 3600 * 1000).toISOString(), no_futuro: 2 }] });
    const r = await chamar("situacao_do_banco", {});
    assert.equal(r.json.total, 803316);
    assert.equal(r.json.primeiroDia, "2020-01-01");
    assert.ok(r.json.horasDesdeAUltima >= 2.9 && r.json.horasDesdeAUltima <= 3.2);
    // registros com hora depois de agora (erro da origem) não valem como "mais recente": são contados à parte
    assert.equal(r.json.registrosComHoraNoFuturo, 2);
    assert.match(r.json.consulta, /data_hora <= now\(\)/);
});

test("Cenário: Nunca expor dados de vítimas nem endereços - nenhuma consulta lê esses campos nem altera dados", async () => {
    const { chamar, consultas } = await conectar({ "modelos.resultados": [{ dados: { conferencia: [] } }] });
    await chamar("ocorrencias_por_dia", { inicio: "2026-12-01", fim: "2026-12-02", municipio: "CURITIBA" });
    await chamar("comparar_com_o_normal", { dia: "2026-12-23", municipio: "CURITIBA" });
    await chamar("previsao_e_acertos", {});
    await chamar("dias_incompletos", {});
    await chamar("situacao_do_banco", {});
    assert.ok(consultas.length >= 5);
    for (const { sql } of consultas) {
        assert.doesNotMatch(sql, /endereco|veiculos|vitimas|gravidade_?vitima|inicial/i, sql);
        assert.doesNotMatch(sql, /\b(insert|update|delete|drop|alter|truncate|create|grant)\b/i, sql);
        assert.match(sql.trim(), /^(select|with)\b/i, sql);
    }
});
