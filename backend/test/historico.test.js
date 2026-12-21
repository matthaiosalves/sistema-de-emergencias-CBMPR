// Cenários de features/historico.feature
const test = require("node:test");
const assert = require("node:assert");
const { paraLinha, criarBanco, comGravacao, normalizarMunicipio } = require("../src/banco");
const { datasEntre, carregarHistorico, recuperarDias } = require("../src/historico");

const ocorrencia = (registro, extra = {}) => ({
    registro, obm: "1º BBM", dataHora: "20/12/2026 00:46", municipio: "CASCAVEL", endereco: "RUA A",
    natureza: "Incêndio", veiculos: "", vitimas: "A B, Masculino, 30 anos Ferimentos Leves", ...extra,
});

test("Cenário: Guardar sem identificar as vítimas", () => {
    const linha = paraLinha(ocorrencia("R1"));
    assert.deepStrictEqual(linha, {
        registro: "R1", data_hora: "2026-12-20 00:46", municipio: "CASCAVEL", endereco: "RUA A",
        natureza: "Incêndio", obm: "1º BBM", veiculos: "", vitimas_total: 1, gravidade: "Leve",
    });
    assert.doesNotMatch(JSON.stringify(linha), /Masculino|30 anos|A B/);
});

test("Cenário: Um município tem um nome só (ocorrências antigas)", { skip: !process.env.BANCO_TESTE_URL }, async (t) => {
    const primeiro = criarBanco(process.env.BANCO_TESTE_URL, { esquema: "teste_nomes" });
    await primeiro.preparar();
    t.after(async () => {
        await primeiro.consultar("DROP SCHEMA teste_nomes CASCADE");
        await primeiro.fechar();
    });
    for (const [registro, nome] of [["A", "FOZ DO IGUAÇU"], ["B", "SAO JORGE D`OESTE"], ["C", "CASCAVEL"], ["D", "Nova Esperança "]]) {
        await primeiro.consultar(
            "INSERT INTO ocorrencias (registro, data_hora, municipio, endereco, natureza, obm, veiculos, vitimas_total, gravidade) VALUES ($1, now(), $2, 'x', 'x', 'x', '', 0, '')",
            [registro, nome],
        );
    }
    // Uma nova inicialização padroniza o que já estava gravado.
    const segundo = criarBanco(process.env.BANCO_TESTE_URL, { esquema: "teste_nomes" });
    await segundo.preparar();
    const { rows } = await segundo.consultar("SELECT registro, municipio FROM ocorrencias ORDER BY registro");
    await segundo.fechar();
    assert.deepStrictEqual(rows.map((r) => r.municipio), ["FOZ DO IGUACU", "SAO JORGE D'OESTE", "CASCAVEL", "NOVA ESPERANCA"]);
});

// Teste contra um PostgreSQL de verdade, quando BANCO_TESTE_URL estiver definida.
test("Cenário: Não duplicar e acompanhar atualizações", { skip: !process.env.BANCO_TESTE_URL }, async (t) => {
    const banco = criarBanco(process.env.BANCO_TESTE_URL, { esquema: "teste_automatico" });
    t.after(async () => {
        await banco.consultar("DROP SCHEMA teste_automatico CASCADE");
        await banco.fechar();
    });
    await banco.preparar();

    assert.deepStrictEqual(await banco.salvar([ocorrencia("R1"), ocorrencia("R1")]), { novas: 1, atualizadas: 0 });
    assert.deepStrictEqual(await banco.salvar([ocorrencia("R1")]), { novas: 0, atualizadas: 0 });
    assert.deepStrictEqual(await banco.salvar([ocorrencia("R1", { veiculos: "Moto" })]), { novas: 0, atualizadas: 1 });

    const { rows } = await banco.consultar("SELECT veiculos, to_char(data_hora AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') AS quando FROM ocorrencias");
    assert.deepStrictEqual(rows, [{ veiculos: "Moto", quando: "20/12/2026 00:46" }]);

    assert.deepStrictEqual(await banco.linhasParaAnalise(), [
        { dia: "2026-12-20", hora: 0, municipio: "CASCAVEL", natureza: "Incêndio", vitimas_total: 1, gravidade: "Leve", endereco: "RUA A", veiculos: "Moto" },
    ]);

    await banco.marcarDia("2026-12-19", 1);
    assert.deepStrictEqual([...(await banco.diasCarregados())], ["2026-12-19"]);
});

test("Cenário: Falha no banco não interrompe o alerta", async () => {
    const erros = [];
    const buscar = comGravacao(
        async () => [ocorrencia("R1")],
        { salvar: async () => { throw new Error("banco fora"); } },
        { log: () => {}, erro: (m) => erros.push(m) },
    );
    assert.strictEqual((await buscar()).length, 1);
    assert.match(erros[0], /banco fora/);
});

test("Cenário: Um município tem um nome só, com ou sem acento", () => {
    const base = { registro: "R1", dataHora: "20/12/2026 10:00", endereco: "X", natureza: "APH - Y", obm: "1", veiculos: "", vitimas: "" };
    const nome = (municipio) => paraLinha({ ...base, municipio }).municipio;
    // O site já escreveu "FOZ DO IGUAÇU" e hoje escreve "FOZ DO IGUACU": é a mesma cidade.
    assert.strictEqual(nome("FOZ DO IGUAÇU"), "FOZ DO IGUACU");
    assert.strictEqual(nome("FOZ DO IGUACU"), "FOZ DO IGUACU");
    assert.strictEqual(nome("  Foz do Iguaçu "), "FOZ DO IGUACU");
    assert.strictEqual(nome("NOVA ESPERANÇA"), "NOVA ESPERANCA");
    assert.strictEqual(nome("SAO JORGE D`OESTE"), "SAO JORGE D'OESTE");
    assert.strictEqual(normalizarMunicipio("PAIÇANDU"), "PAICANDU");
});

test("Cenário: Marcar as ocorrências já atualizadas pelos bombeiros", async () => {
    const consultados = [];
    const banco = {
        salvar: async () => ({ novas: 0, atualizadas: 0 }),
        // R1 mudou depois de coletada; R2 continua como foi registrada; R3 ainda não está no banco.
        situacao: async (registros) => (consultados.push(registros), new Map([["R1", "2026-12-20T23:50:00Z"], ["R2", null]])),
    };
    const lista = await comGravacao(async () => [ocorrencia("R1"), ocorrencia("R2"), ocorrencia("R3")], banco, { log: () => {} })();
    assert.deepStrictEqual(consultados[0], ["R1", "R2", "R3"]);
    assert.deepStrictEqual(lista.map((o) => o.atualizadaEm), ["2026-12-20T23:50:00Z", null, null]);

    // Sem a informação do banco, a lista sai como veio, sem marcação.
    const erros = [];
    const sem = await comGravacao(
        async () => [ocorrencia("R1")],
        { salvar: async () => ({ novas: 0, atualizadas: 0 }), situacao: async () => { throw new Error("banco fora"); } },
        { log: () => {}, erro: (m) => erros.push(m) },
    )();
    assert.strictEqual(sem[0].atualizadaEm, undefined);
    assert.match(erros[0], /banco fora/);
});

test("Cenário: Carregar o histórico por período", async () => {
    assert.deepStrictEqual(datasEntre("2026-02-27", "2026-03-01"), ["2026-02-27", "2026-02-28", "2026-03-01"]);
    assert.throws(() => datasEntre("2026-03-02", "2026-03-01"));
    assert.throws(() => datasEntre("01/03/2026", "2026-03-01"));

    const consultas = [];
    const pausas = [];
    const marcados = [];
    await carregarHistorico({
        datas: datasEntre("2026-12-17", "2026-12-20"),
        hoje: "2026-12-20",
        buscar: async (data) => (consultas.push(data), [ocorrencia("R" + data.dia)]),
        banco: {
            diasCarregados: async () => new Set(["2026-12-17"]),
            salvar: async (lista) => ({ novas: lista.length, atualizadas: 0 }),
            marcarDia: async (dia) => marcados.push(dia),
        },
        pausaMs: 3000,
        esperar: async (ms) => pausas.push(ms),
        log: () => {},
    });

    assert.deepStrictEqual(consultas.map((d) => d.dia), ["18", "19", "20"]);
    assert.deepStrictEqual(pausas, [3000, 3000]);
    // Hoje e ontem ainda podem receber ocorrências, então não ficam marcados como completos.
    assert.deepStrictEqual(marcados, ["2026-12-18"]);
});

test("Cenário: Tentar de novo quando o site demora", async () => {
    const banco = {
        diasCarregados: async () => new Set(),
        salvar: async (lista) => ({ novas: lista.length, atualizadas: 0 }),
        marcarDia: async () => {},
    };
    const carregar = (buscar, pausas) => carregarHistorico({
        datas: ["2026-12-01"], hoje: "2026-12-20", buscar, banco,
        pausaMs: 3000, esperar: async (ms) => pausas.push(ms), log: () => {},
    });

    let chamadas = 0;
    const pausas = [];
    await carregar(async () => {
        if (++chamadas < 3) throw new Error("timeout");
        return [ocorrencia("R1")];
    }, pausas);
    assert.strictEqual(chamadas, 3);
    assert.deepStrictEqual(pausas, [30000, 60000]);

    // Se o site continua fora, a carga desiste e mostra o erro.
    chamadas = 0;
    await assert.rejects(carregar(async () => { chamadas++; throw new Error("fora do ar"); }, []), /fora do ar/);
    assert.strictEqual(chamadas, 5);
});

test("Cenário: Recarregar os dias sem coleta", async () => {
    const buscados = [];
    const banco = {
        diasCarregados: async () => new Set(["2026-03-01", "2026-03-03"]),
        salvar: async () => ({ novas: 0 }),
        marcarDia: async () => {},
    };
    const buscar = async ({ dia }) => (buscados.push(dia), []);
    await recuperarDias({ hoje: "2026-03-06", banco, buscar, pausaMs: 0, esperar: async () => {}, log: () => {} });
    // Do primeiro dia carregado até anteontem; ontem e hoje são do monitor.
    assert.deepStrictEqual(buscados, ["02", "04"]);
});
