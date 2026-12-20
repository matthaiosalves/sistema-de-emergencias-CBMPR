// Cenários de tela de features/painel.feature
const { test, expect } = require("@playwright/test");
const { criarPainel } = require("../src/painel");

const nova = (registro, municipio, natureza = "Incêndio - Edificação") => ({
    registro, municipio, natureza, obm: "1º BBM", endereco: "RUA DAS <b>FLORES</b>, nº 10",
    dataHora: "20/12/2026 00:46", veiculos: "", vitimas: "A B, Masculino, 30 anos Ferimentos Leves",
});
const iniciais = [nova("R1", "CASCAVEL"), nova("R2", "MARINGA", "Acidente de Transito - Colisão")];

let painel;
let endereco;
let pedidos;

// Simula um ciclo do monitor com as ocorrências informadas.
function publicar(lista) {
    painel.iniciarCiclo();
    painel.etapa("extrair", { status: "ok", total: lista.length, ms: 5, ocorrencias: lista });
    painel.etapa("transformar", { status: "ok", total: 1, ms: 1 });
    painel.etapa("carregar", { status: "ok", total: 1, ms: 1 });
    painel.terminarCiclo();
    painel.agendado(Date.now() + 90000);
}

test.beforeEach(async ({ page }) => {
    pedidos = 0;
    painel = criarPainel({ intervaloMs: 90000, atualizarAgora: () => pedidos++ });
    await new Promise((resolve) => painel.servidor.listen(0, "127.0.0.1", resolve));
    endereco = `http://127.0.0.1:${painel.servidor.address().port}`;
    publicar(iniciais);

    // Registra som e notificação sem depender do sistema operacional.
    await page.addInitScript(() => {
        window.sons = 0;
        window.notificacoes = [];
        const iniciar = OscillatorNode.prototype.start;
        OscillatorNode.prototype.start = function (...args) {
            window.sons++;
            return iniciar.apply(this, args);
        };
        window.Notification = class {
            static permission = "granted";
            static requestPermission = async () => "granted";
            constructor(titulo, opcoes) {
                window.notificacoes.push(`${titulo} | ${opcoes.body}`);
            }
        };
    });
    await page.goto(endereco);
    await expect(page.locator("#linhas tr")).toHaveCount(2);
});

test.afterEach(async () => {
    painel.servidor.closeAllConnections();
    painel.servidor.close();
});

async function ativarAlertas(page) {
    await page.getByRole("button", { name: /Ativar alertas/ }).click();
    await expect(page.getByRole("button", { name: /Alertas ativos/ })).toBeVisible();
    await page.evaluate(() => (window.sons = 0));
}

test("Cenário: Acompanhar as etapas do ETL", async ({ page }) => {
    await expect(page.locator(".etapa.ok")).toHaveCount(3);
    await expect(page.locator("#execucoes tr").first()).toContainText("OK");
    await expect(page.locator("#proxima")).toContainText("próxima consulta");
});

test("Cenário: Identificar a etapa que falhou", async ({ page }) => {
    painel.iniciarCiclo();
    painel.etapa("carregar", { status: "rodando" });
    painel.terminarCiclo(new Error("O Discord respondeu 500."));

    await expect(page.locator("#etapa-carregar")).toHaveClass(/erro/);
    await expect(page.locator("#aviso")).toContainText("O Discord respondeu 500.");
});

test("Cenário: Proteger os dados das vítimas", async ({ page }) => {
    await expect(page.locator("#linhas")).toContainText("1 (Leve)");
    await expect(page.locator("body")).not.toContainText("30 anos");
    // O texto do site aparece como texto, sem virar HTML.
    await expect(page.locator("#linhas")).toContainText("<b>FLORES</b>");
});

test("Cenário: Atualizar sob demanda", async ({ page }) => {
    await page.getByRole("button", { name: "Atualizar agora" }).click();
    await expect.poll(() => pedidos).toBe(1);
    await page.getByRole("button", { name: "Atualizar agora" }).click();
    await expect(page.locator(".toast")).toContainText("Aguarde");
});

test("Cenário: Ser alertado de uma ocorrência nova", async ({ page }) => {
    await ativarAlertas(page);
    publicar([...iniciais, nova("R3", "TOLEDO")]);

    await expect(page.locator(".toast")).toContainText("TOLEDO");
    await expect(page.locator("tr.nova")).toContainText("R3");
    expect(await page.evaluate(() => window.sons)).toBeGreaterThan(0);
    expect(await page.evaluate(() => window.notificacoes)).toEqual([
        expect.stringContaining("Incêndio - Edificação | TOLEDO"),
    ]);
});

test("Cenário: Não alertar na primeira carga", async ({ page }) => {
    await ativarAlertas(page);
    await page.reload();
    await expect(page.locator("#linhas tr")).toHaveCount(2);

    await expect(page.locator(".toast")).toHaveCount(0);
    expect(await page.evaluate(() => window.notificacoes)).toEqual([]);
});

test("Cenário: Alertar apenas o que passa no filtro", async ({ page }) => {
    await ativarAlertas(page);
    await page.getByLabel("Município", { exact: true }).selectOption("CASCAVEL");
    publicar([...iniciais, nova("R3", "LONDRINA")]);

    await expect(page.locator("#municipio")).toContainText("LONDRINA");
    await expect(page.locator(".toast")).toHaveCount(0);
    expect(await page.evaluate(() => window.notificacoes)).toEqual([]);
});

test("Cenário: Usar o painel no celular", async ({ page }, info) => {
    publicar([...iniciais, nova("R3", "SAO MIGUEL DO IGUAÇU", "APH - Queda de pessoa de mesmo nível")]);
    await expect(page.locator("#linhas tr")).toHaveCount(3);

    const sobra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(sobra).toBeLessThanOrEqual(0);
    await page.screenshot({ path: info.outputPath("painel.png"), fullPage: true });
});
