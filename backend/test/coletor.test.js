const test = require("node:test");
const assert = require("node:assert");
const { extrairOcorrencias, montarBusca, datasParaConsultar, buscarDia, criarBuscador } = require("../src/coletor");

// Dados fictícios, na mesma estrutura de HTML do site.
const celula = (campo, linha, valor) =>
    `<TD class="x"><span id="id_sc_field_${campo}_${linha}">${valor}</span></TD>`;
const grade = `<td id="sc_grid_body"><table><TR>
${celula("rgo_nr_rgo", 1, "2026X001")}
${celula("sigmavi_obm_obm", 1, "5º BBM")}
${celula("rgo_datahora_recebimento", 1, "20/12/2026<br>00:46")}
${celula("rgo_municipio", 1, "MARINGA")}
${celula("endereco", 1, "RUA A &amp; B, nº 1")}
${celula("evento", 1, "Acidente - Capotamento")}
${celula("vitimas", 1, "<li>X, 30 anos <br>Leve</li><li>Y, 20 anos <br>Leve</li>")}
${celula("veiculos", 1, "&nbsp;")}
</TR></table></td>`;

const formulario = `<FORM name="F1" action="./" method="post">
<input type="hidden" name="script_case_init" value="123">
<input type="text" name="rgo_datahora_recebimento_dia" value="01">
<input type="radio" name="op" value="a"><input type="radio" name="op" value="b" checked>
<select name="rgo_id_municipio" class="y"><option value="">Todos</option><option value="7">Sete</option></select>
</FORM>`;

test("lê os campos da grade", () => {
    assert.deepStrictEqual(extrairOcorrencias(grade), [
        {
            registro: "2026X001",
            obm: "5º BBM",
            dataHora: "20/12/2026 00:46",
            municipio: "MARINGA",
            endereco: "RUA A & B, nº 1",
            natureza: "Acidente - Capotamento",
            vitimas: "X, 30 anos Leve; Y, 20 anos Leve",
            veiculos: "",
        },
    ]);
});

test("grade vazia não é erro, mas formato desconhecido é", () => {
    assert.deepStrictEqual(extrairOcorrencias('<td id="sc_grid_body">Registros não encontrados</td>'), []);
    assert.throws(() => extrairOcorrencias('<td id="sc_grid_body">outra coisa</td>'));
    assert.throws(() => extrairOcorrencias("<html>manutenção</html>"));
});

test("monta a busca com os campos do formulário e a data pedida", () => {
    const campos = montarBusca(formulario, { dia: "20", mes: "12", ano: "2026" });
    assert.strictEqual(campos.get("script_case_init"), "123");
    assert.strictEqual(campos.get("rgo_datahora_recebimento_dia"), "20");
    assert.strictEqual(campos.get("op"), "b");
    assert.strictEqual(campos.get("rgo_id_municipio"), "");
    assert.strictEqual(campos.get("bprocessa"), "pesq");
});

test("consulta ontem e hoje no fuso do Paraná", () => {
    const data = (dia) => ({ dia, mes: "12", ano: "2026" });
    assert.deepStrictEqual(datasParaConsultar(new Date("2026-12-20T15:00:00Z")), [data("19"), data("20")]);
    assert.deepStrictEqual(datasParaConsultar(new Date("2026-12-20T02:30:00Z")), [data("18"), data("19")]);
});

test("Cenário: Mostrar sempre as últimas 24 horas", async () => {
    const consultas = [];
    const dias = {
        19: [{ registro: "velha", dataHora: "19/12/2026 05:00" }, { registro: "ontem", dataHora: "19/12/2026 13:00" }],
        20: [{ registro: "hoje", dataHora: "20/12/2026 11:00" }],
    };
    const buscar = criarBuscador({ buscar: async ({ dia }) => (consultas.push(dia), dias[dia] || []) });
    const agora = new Date("2026-12-20T15:00:00Z"); // 12h no Paraná

    assert.deepStrictEqual((await buscar(agora)).map((o) => o.registro), ["ontem", "hoje"]);
    // A véspera quase não muda: fica em cache por 15 minutos para poupar o site.
    await buscar(new Date(agora.getTime() + 90000));
    assert.deepStrictEqual(consultas, ["19", "20", "20"]);
    await buscar(new Date(agora.getTime() + 16 * 60000));
    assert.deepStrictEqual(consultas, ["19", "20", "20", "19", "20"]);
});

test("segue o fluxo formulário -> busca -> grade, mantendo a sessão", async () => {
    const respostas = [formulario, "x.src = 'index.php?nmgp_opcao=pesq&script_case_init=123';", grade];
    const chamadas = [];
    const fetchFalso = async (url, opcoes) => {
        chamadas.push({ url, opcoes });
        const html = respostas.shift();
        return { ok: true, text: async () => html, headers: { getSetCookie: () => ["PHPSESSID=abc; path=/"] } };
    };

    const ocorrencias = await buscarDia({ dia: "20", mes: "12", ano: "2026" }, fetchFalso);

    assert.strictEqual(ocorrencias.length, 1);
    assert.strictEqual(chamadas[1].opcoes.method, "POST");
    assert.match(chamadas[2].url, /index\.php\?nmgp_opcao=pesq/);
    assert.strictEqual(chamadas[2].opcoes.headers.cookie, "PHPSESSID=abc");
});
