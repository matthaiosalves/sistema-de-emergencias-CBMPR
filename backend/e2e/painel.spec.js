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
    painel = criarPainel({
        intervaloMs: 90000,
        atualizarAgora: () => pedidos++,
        localizar: async (o) => ({ lat: -24.95, lon: -53.45, preciso: o.registro !== "R2" }),
    });
    // Os testes não acessam o servidor de mapas.
    await page.route("https://tile.openstreetmap.org/**", (rota) => rota.fulfill({ status: 204 }));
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

    await expect(page.locator("#detalhes")).toContainText("TOLEDO");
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

const modal = (page) => page.locator("#detalhes");

test("Cenário: Ver os detalhes pela listagem", async ({ page }) => {
    publicar([{ ...iniciais[0], veiculos: "Automóvel - FIAT, Cor: Prata" }, iniciais[1]]);
    await page.locator("#linhas tr", { hasText: "R1" }).click();

    for (const texto of ["Incêndio - Edificação", "RUA DAS <b>FLORES</b>", "CASCAVEL", "1 (Leve)", "FIAT", "1º BBM", "R1"]) {
        await expect(modal(page)).toContainText(texto);
    }
    await expect(modal(page).getByRole("link", { name: "Ver no Google Maps" })).toHaveAttribute("href", /google\.com\/maps.*CASCAVEL/);
    await modal(page).getByRole("button", { name: "Fechar" }).click();
    await expect(modal(page)).toBeHidden();

    // Também pelo teclado.
    await page.locator("#linhas tr", { hasText: "R2" }).press("Enter");
    await expect(modal(page)).toContainText("R2");
    await page.keyboard.press("Escape");
    await expect(modal(page)).toBeHidden();
});

test("Cenário: Abrir o modal quando chega um alerta", async ({ page }) => {
    publicar([...iniciais, nova("R3", "TOLEDO"), nova("R4", "LONDRINA")]);

    await expect(modal(page)).toBeVisible();
    await expect(modal(page)).toContainText("1 de 2");
    await expect(modal(page)).toContainText("R3");
    await modal(page).getByRole("button", { name: "Próxima" }).click();
    await expect(modal(page)).toContainText("R4");
});

test("Cenário: Não interromper a leitura", async ({ page }) => {
    await page.locator("#linhas tr", { hasText: "R1" }).click();
    publicar([...iniciais, nova("R3", "TOLEDO")]);

    await expect(modal(page)).toContainText("1 de 2");
    await expect(modal(page)).toContainText("R1");
});

test("Cenário: Desligar a abertura automática", async ({ page }) => {
    await page.getByLabel("Abrir detalhes no alerta").uncheck();
    publicar([...iniciais, nova("R3", "TOLEDO")]);

    await expect(page.locator(".toast")).toContainText("TOLEDO");
    await expect(modal(page)).toBeHidden();
    await page.locator(".toast").click();
    await expect(modal(page)).toContainText("R3");
});

test("Cenário: Navegar por abas em telas menores", async ({ page }, info) => {
    test.skip(info.project.name === "desktop", "só celular e tablet");
    await expect(page.locator("#painel-lista")).toBeVisible();
    await expect(page.locator("#painel-graficos")).toBeHidden();
    for (const [aba, painelVisivel] of [["Gráficos", "#painel-graficos"], ["Histórico", "#painel-historico"]]) {
        await page.getByRole("tab", { name: aba }).click();
        await expect(page.locator(painelVisivel)).toBeVisible();
        await expect(page.locator("#painel-lista")).toBeHidden();
    }
});

test("Cenário: Identidade visual dos bombeiros", async ({ page }) => {
    const emblema = page.locator("header .marca img");
    await expect(emblema).toBeVisible();
    expect(await emblema.evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
    await expect(page.locator("header")).toHaveCSS("background-image", /rgb\(179, 18, 27\)/);
    await expect(page.locator("header")).toContainText("não oficial");
});

test("Cenário: Lista longa em telas menores", async ({ page }, info) => {
    test.skip(info.project.name === "desktop", "só celular e tablet");
    await page.getByLabel("Abrir detalhes no alerta").uncheck();
    publicar(Array.from({ length: 80 }, (_, i) => nova("X" + i, "CASCAVEL")));
    await expect(page.locator("#linhas tr")).toHaveCount(80);

    const telas = await page.evaluate(() => document.documentElement.scrollHeight / window.innerHeight);
    expect(telas).toBeLessThan(2.2);
});

test("Cenário: Escolher entre tema claro e escuro", async ({ page }) => {
    const fundo = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    await page.emulateMedia({ colorScheme: "dark" });
    await page.reload();
    await expect.poll(fundo).toBe("rgb(11, 18, 32)");

    await page.getByRole("button", { name: "Usar tema claro" }).click();
    await expect.poll(fundo).toBe("rgb(238, 241, 246)");
    await page.reload();
    await expect.poll(fundo).toBe("rgb(238, 241, 246)");

    await page.getByRole("button", { name: "Usar tema escuro" }).click();
    await expect.poll(fundo).toBe("rgb(11, 18, 32)");
});

test("Cenário: Ilustração de viatura no cabeçalho", async ({ page }, info) => {
    const viatura = page.locator("header .viatura");
    if (info.project.name !== "desktop") return expect(viatura).toBeHidden();
    await expect(viatura).toBeVisible();
    expect(await viatura.evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
});

test("Cenário: Gráficos interativos", async ({ page }, info) => {
    if (info.project.name !== "desktop") await page.getByRole("tab", { name: "Gráficos" }).click();
    for (const id of ["#g-hora", "#g-tipo", "#g-municipio"]) await expect(page.locator(`${id} canvas`)).toBeVisible();

    const opcao = (id) => page.evaluate((seletor) => {
        const { series, yAxis } = echarts.getInstanceByDom(document.querySelector(seletor)).getOption();
        return { nomes: series.map((s) => s.name), dados: series[0].data, eixo: yAxis?.[0]?.data };
    }, id);
    expect((await opcao("#g-hora")).nomes).toEqual(["Incêndio", "Acidente de trânsito"]);
    expect((await opcao("#g-tipo")).dados.map((d) => d.value)).toEqual([1, 1]);
    expect((await opcao("#g-municipio")).eixo).toEqual(["CASCAVEL", "MARINGA"]);

    // Clica na barra de MARINGA.
    await page.locator("#g-municipio").scrollIntoViewIfNeeded();
    await page.waitForTimeout(600);
    const [x, y] = await page.evaluate(() => {
        const grafico = echarts.getInstanceByDom(document.querySelector("#g-municipio"));
        return grafico.convertToPixel({ seriesIndex: 0 }, [0.5, "MARINGA"]);
    });
    await page.locator("#g-municipio canvas").click({ position: { x, y } });
    await expect(page.getByLabel("Município", { exact: true })).toHaveValue("MARINGA");
    await expect(page.locator("#linhas tr")).toHaveCount(1);
});

test("Cenário: Painel com menu lateral e visões", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "só computador");
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.getByLabel("Abrir detalhes no alerta").uncheck();
    publicar(Array.from({ length: 80 }, (_, i) => nova("X" + i, "CASCAVEL")));
    await expect(page.locator("#linhas tr")).toHaveCount(80);

    const sobra = () => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
    const paineis = ["#painel-lista", "#painel-graficos", "#painel-destaques", ".indicadores"];
    for (const id of paineis) await expect(page.locator(id)).toBeInViewport({ ratio: 0.99 });
    expect(await sobra()).toBeLessThanOrEqual(0);
    const menu = await page.locator(".lateral").boundingBox();
    const lista = await page.locator("#painel-lista").boundingBox();
    expect(lista.x).toBeGreaterThanOrEqual(menu.x + menu.width);

    for (const [aba, visivel, oculto] of [["Ocorrências", "#painel-lista", "#painel-graficos"], ["Gráficos", "#painel-graficos", "#painel-lista"], ["Histórico", "#painel-historico", "#painel-lista"]]) {
        await page.getByRole("tab", { name: aba }).click();
        await expect(page.locator(visivel)).toBeVisible();
        await expect(page.locator(oculto)).toBeHidden();
        expect(await sobra()).toBeLessThanOrEqual(0);
    }
    await page.getByRole("tab", { name: "Visão geral" }).click();
    await expect(page.locator("#painel-lista")).toBeVisible();
    await expect(page.locator("#painel-graficos")).toBeVisible();
});

test("Cenário: Destaques do período", async ({ page }) => {
    publicar([...iniciais, nova("R3", "CASCAVEL")]);
    const destaques = page.locator("#painel-destaques");
    await expect(destaques).toContainText("CASCAVEL");
    await expect(destaques).toContainText("0h");
    await expect(destaques).toContainText("Incêndio");
});

test("Cenário: Ver o mapa por cidade", async ({ page }) => {
    await page.getByRole("tab", { name: "Mapa" }).click();
    const circulos = page.locator("#mapa path.leaflet-interactive");
    await expect(circulos).toHaveCount(2);
    await expect(page.locator("#mapa")).toContainText("OpenStreetMap");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

    await circulos.first().click();
    await expect(page.getByLabel("Município", { exact: true })).not.toHaveValue("");
    await expect(circulos).toHaveCount(1);
});

test("Cenário: Ver o local no modal com rota", async ({ page }) => {
    await page.locator("#linhas tr", { hasText: "R1" }).click();
    const janela = page.locator("#detalhes");
    await expect(janela.locator(".leaflet-container")).toBeVisible();
    await expect(janela.locator("path.leaflet-interactive")).toHaveCount(1);
    await expect(janela.locator("#d-precisao")).toContainText("Endereço localizado");
    await expect(janela.getByRole("link", { name: "Ver no Google Maps" })).toHaveAttribute("href", /google\.com\/maps.*CASCAVEL/);
    await expect(janela.getByRole("link", { name: "Rota no Waze" })).toHaveAttribute("href", /waze\.com\/ul\?q=.*CASCAVEL.*navigate=yes/);
});

test("Cenário: Endereço não encontrado", async ({ page }) => {
    await page.locator("#linhas tr", { hasText: "R2" }).click();
    await expect(page.locator("#d-precisao")).toContainText("aproximado");
});

test("Cenário: Filtrar por qualquer município do Paraná", async ({ page }) => {
    const opcoes = page.locator("#municipio option");
    await expect(opcoes).toHaveCount(400); // "Todos" + 399 municípios
    await expect(page.locator("#municipio")).toContainText("CASCAVEL (1)");
    await expect(page.locator("#municipio")).toContainText("UMUARAMA (0)");

    await page.getByLabel("Município", { exact: true }).selectOption("UMUARAMA");
    await expect(page.locator("#linhas tr")).toHaveCount(0);
    await page.getByLabel("Município", { exact: true }).selectOption("MARINGA");
    await expect(page.locator("#linhas tr")).toHaveCount(1);
});

test("Cenário: Recolher o menu lateral", async ({ page }, info) => {
    const botao = page.locator("#recolher");
    if (info.project.name !== "desktop") return expect(botao).toBeHidden();

    const largura = async (seletor) => (await page.locator(seletor).boundingBox()).width;
    const antes = await largura("main");
    // Aberto, o botão ocupa o menu de ponta a ponta e diz o que faz.
    expect(await largura("#recolher")).toBeGreaterThan(180);
    await expect(botao).toContainText("Recolher menu");
    await page.getByRole("button", { name: "Recolher menu" }).click();
    await expect.poll(() => largura(".lateral")).toBeLessThan(80);
    expect(await largura("main")).toBeGreaterThan(antes + 100);
    // Só com ícones, as visões continuam acessíveis pelo nome.
    await page.getByRole("tab", { name: "Mapa" }).click();
    await expect(page.locator("#painel-mapa")).toBeVisible();

    await page.reload();
    await expect.poll(() => largura(".lateral")).toBeLessThan(80);
    await page.getByRole("button", { name: "Expandir menu" }).click();
    await expect.poll(() => largura(".lateral")).toBeGreaterThan(180);
});
