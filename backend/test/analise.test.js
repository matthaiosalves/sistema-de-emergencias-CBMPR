// Cenários de features/analise.feature
const test = require("node:test");
const assert = require("node:assert");
const { analisar, criarAnalise } = require("../src/analise");
const historico = require("./fixtures/historico");

test("Cenário: Resumir o histórico", () => {
    const a = analisar(historico, { hoje: "2026-03-02", minimoGraves: 1 });

    // 01/01 a 01/03 são 60 dias; o dia 02/03 (hoje) fica de fora.
    assert.deepStrictEqual(a.periodo, { de: "2026-01-01", ate: "2026-03-01", dias: 60, faltando: [] });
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

test("Cenário: Ver em que hora cada cidade mais chama", () => {
    const a = analisar(historico, { hoje: "2026-03-02", minimoGraves: 1 });
    assert.ok(a.cidadeHora.cidades.length >= 1 && a.cidadeHora.cidades.length <= 10);
    assert.strictEqual(a.cidadeHora.matriz.length, a.cidadeHora.cidades.length);
    for (const linha of a.cidadeHora.matriz) {
        assert.strictEqual(linha.length, 24);
        // Cada linha é a distribuição das ocorrências da cidade pelas horas: soma 100%.
        assert.ok(Math.abs(linha.reduce((s, n) => s + n, 0) - 100) < 1);
    }
    // Dentro de uma cidade só há uma linha, então o quadro some.
    const uma = analisar(historico, { hoje: "2026-03-02", municipio: "CASCAVEL", minimoGraves: 1 });
    assert.deepStrictEqual(uma.cidadeHora, { cidades: [], matriz: [] });
});

test("Cenário: Ver quantos graves e óbitos há por dia, por dia da semana e por mês", () => {
    const linhasComObito = [...historico, { dia: "2026-02-10", hora: 22, municipio: "CASCAVEL", natureza: "Acidente de Transito - Colisão", vitimas_total: 1, gravidade: "Óbito", endereco: "", veiculos: "" }];
    const { gravidade } = analisar(linhasComObito, { hoje: "2026-03-02" });
    // Graves ficam à parte dos óbitos: só os fins de semana têm um grave por dia na amostra.
    assert.ok(gravidade.mediaDia.graves > 0.2 && gravidade.mediaDia.graves < 0.5);
    assert.ok(gravidade.mediaDia.obitos > 0 && gravidade.mediaDia.obitos < 0.05);
    assert.strictEqual(gravidade.semana.graves.length, 7);
    assert.ok(gravidade.semana.graves[5] > 0.9 && gravidade.semana.graves[1] === 0); // sábado x terça
    assert.ok(gravidade.semana.obitos[1] > 0.1 && gravidade.semana.obitos[1] < 0.15); // 10/02/2026 foi terça: 1 óbito em cerca de 8 terças
    assert.strictEqual(gravidade.meses.graves.length, 12);
    assert.ok(gravidade.meses.obitos[1] > 0 && gravidade.meses.obitos[0] === 0);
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

test("Cenário: Veículos envolvidos e vias com mais acidentes", () => {
    const acidente = (endereco, veiculos, extra = {}) =>
        ({ dia: "2026-01-02", hora: 8, municipio: "CURITIBA", natureza: "Acidente de Transito - Colisão", vitimas_total: 0, gravidade: "", endereco, veiculos, ...extra });
    const moto = "Motocicleta - HONDA - CG 160, Cor: Preto";
    const carro = "Automóvel - NÃO IDENTIFICADA, Cor: Não Apurado";
    const a = analisar([
        acidente("AVENIDA COLOMBO, nº 10", `${moto}; ${carro}`),
        acidente("AV COLOMBO, n° 2000", moto),
        acidente("Av. Colombo esquina com RUA A", ""),
        acidente("ROD BR 116 LINHA VERDE, nº 1", carro),
        acidente("BR-116, nº 500", ""),
        acidente(", nº 0", ""),
        acidente("RUA B, nº 1", moto, { natureza: "Incêndio - Meio de Transporte" }),
    ], { hoje: "2026-03-02" });

    assert.deepStrictEqual(a.vias.slice(0, 2), [
        { via: "AV COLOMBO", municipio: "CURITIBA", total: 3 },
        { via: "BR-116", municipio: "CURITIBA", total: 2 },
    ]);
    assert.strictEqual(a.vias.length, 2);
    // Só acidentes entram; o campo de veículos está preenchido em 3 dos 6.
    assert.deepStrictEqual(a.veiculos, { informados: 50, tipos: [["Motocicleta", 2], ["Automóvel", 2]], comMoto: 66.7 });
});

test("Cenário: Comparar municípios pela população", () => {
    const populacao = { CASCAVEL: 100000, MARINGA: 30000 };
    const a = analisar(historico, { hoje: "2026-03-02", populacao, minimoHabitantes: 20000 });
    // 60 ocorrências em 60 dias, numa cidade de 30 mil: 1217 por 100 mil habitantes ao ano.
    assert.deepStrictEqual(a.taxas[0], { municipio: "MARINGA", ocorrencias: 60, populacao: 30000, por100mil: 1217 });
    assert.strictEqual(a.taxas[1].municipio, "CASCAVEL");
});

test("Cenário: Avisar sobre dias sem coleta", () => {
    const comBuraco = historico.filter((l) => l.dia !== "2026-01-10" && l.dia !== "2026-01-11");
    const a = analisar(comBuraco, { hoje: "2026-03-02" });
    assert.deepStrictEqual(a.periodo.faltando, ["2026-01-10", "2026-01-11"]);
});
