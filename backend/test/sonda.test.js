// Cenários de features/disponibilidade.feature
const test = require("node:test");
const assert = require("node:assert");
const { diagnosticar, esperaAposFalhas, criarSonda } = require("../src/sonda");

const erroDeRede = (codigo, mensagem = "fetch failed") => Object.assign(new Error(mensagem), { cause: { code: codigo, message: codigo } });

test("Cenário: Diferenciar site fora do ar, bloqueio e falta de internet", async () => {
    const internet = async () => true;
    const semInternet = async () => false;
    assert.strictEqual(await diagnosticar(new Error("O site respondeu 403."), { internet }), "bloqueio");
    assert.strictEqual(await diagnosticar(new Error("O site respondeu 429."), { internet }), "bloqueio");
    assert.strictEqual(await diagnosticar(new Error("O site respondeu 503."), { internet }), "fora");
    for (const codigo of ["ECONNREFUSED", "ETIMEDOUT", "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_SOCKET", "ECONNRESET"]) {
        assert.strictEqual(await diagnosticar(erroDeRede(codigo), { internet }), "fora", codigo);
        assert.strictEqual(await diagnosticar(erroDeRede(codigo), { internet: semInternet }), "sem-internet", codigo);
    }
    const tempo = Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" });
    assert.strictEqual(await diagnosticar(tempo, { internet }), "fora");
    // Formato do site mudou: é um erro nosso, não deve ativar a espera.
    assert.strictEqual(await diagnosticar(new Error("Não foi possível ler a grade: o formato do site pode ter mudado."), { internet }), null);
    assert.strictEqual(await diagnosticar(new Error("Formulário de busca não encontrado no site."), { internet }), null);
});

test("Cenário: Esperar cada vez mais enquanto o site não volta", () => {
    const min = 60000;
    // Até 2 falhas seguidas: segue o ritmo normal.
    assert.strictEqual(esperaAposFalhas(1, "fora"), null);
    assert.strictEqual(esperaAposFalhas(2, "fora"), null);
    assert.deepStrictEqual([3, 4, 5, 6, 7, 20].map((n) => esperaAposFalhas(n, "fora") / min), [1, 2, 5, 10, 15, 15]);
    assert.deepStrictEqual([3, 4, 5, 20].map((n) => esperaAposFalhas(n, "bloqueio") / min), [30, 45, 60, 60]);
    assert.deepStrictEqual([3, 4, 20].map((n) => esperaAposFalhas(n, "sem-internet") / min), [1, 2, 15]);
    assert.strictEqual(esperaAposFalhas(10, null), null);
});

test("Cenário: Esperar cada vez mais enquanto o site não volta (sonda leve e volta ao normal)", async () => {
    let porta = false;
    const testes = [];
    const sonda = criarSonda({
        internet: async () => true,
        portaAberta: async () => (testes.push("porta"), porta),
    });
    // Ciclo normal: sem diagnóstico, nada de espera.
    assert.deepStrictEqual(await sonda.aposFalha(new Error("O site respondeu 503.")), { espera: null, motivo: null });
    await sonda.aposFalha(new Error("O site respondeu 503."));
    const terceira = await sonda.aposFalha(new Error("O site respondeu 503."));
    assert.strictEqual(terceira.espera, 60000);
    assert.strictEqual(terceira.motivo, "fora");
    assert.match(terceira.texto, /fora do ar/i);
    // Em espera, antes do ciclo só testa a porta; fechada, continua esperando (mais).
    assert.strictEqual(await sonda.podeConsultar(), false);
    const proxima = sonda.espera();
    assert.strictEqual(proxima, 120000);
    // Porta abriu: libera um ciclo normal.
    porta = true;
    assert.strictEqual(await sonda.podeConsultar(), true);
    // Um sucesso zera tudo.
    sonda.sucesso();
    assert.strictEqual(sonda.emEspera(), false);
    assert.deepStrictEqual(await sonda.aposFalha(new Error("O site respondeu 503.")), { espera: null, motivo: null });
    assert.ok(testes.length >= 2);
});

test("Cenário: Mostrar o diagnóstico", async () => {
    const sonda = criarSonda({ internet: async () => true, portaAberta: async () => false });
    let r;
    for (let i = 0; i < 3; i++) r = await sonda.aposFalha(new Error("O site respondeu 403."));
    assert.strictEqual(r.motivo, "bloqueio");
    assert.match(r.texto, /bloque/i);
    assert.match(r.texto, /30 min/);
    const sem = criarSonda({ internet: async () => false, portaAberta: async () => false });
    for (let i = 0; i < 3; i++) r = await sem.aposFalha(erroDeRede("ETIMEDOUT"));
    assert.match(r.texto, /internet/i);
});

test("Cenário: Falha longa com internet funcionando vira provável bloqueio de IP", async () => {
    let agora = 0;
    const sonda = criarSonda({ internet: async () => true, portaAberta: async () => false, agora: () => agora });
    let r;
    for (let i = 0; i < 3; i++) r = await sonda.aposFalha(erroDeRede("UND_ERR_CONNECT_TIMEOUT"));
    assert.strictEqual(r.motivo, "fora");
    assert.match(r.texto, /fora do ar ou bloqueio/i);
    agora = 61 * 60000;
    r = await sonda.aposFalha(erroDeRede("UND_ERR_CONNECT_TIMEOUT"));
    assert.strictEqual(r.motivo, "bloqueio");
    assert.match(r.texto, /provável bloqueio/i);
    assert.ok(r.espera >= 30 * 60000);
    // Voltando a funcionar, o relógio da falha recomeça.
    sonda.sucesso();
    agora += 10 * 60000;
    for (let i = 0; i < 3; i++) r = await sonda.aposFalha(erroDeRede("UND_ERR_CONNECT_TIMEOUT"));
    assert.strictEqual(r.motivo, "fora");
});
