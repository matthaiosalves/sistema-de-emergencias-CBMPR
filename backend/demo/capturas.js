// Tira as capturas de tela do README, com os dados fictícios da demonstração (nada vem do site dos Bombeiros).
// Uso: node demo/capturas.js [pasta de saída]   (precisa do Chrome instalado e de internet para os mapas)
const { chromium } = require("playwright");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { montar } = require("./montar");

const SAIDA = path.resolve(process.argv[2] || path.join(__dirname, "..", "..", "docs", "imagens"));
const TEMP = fs.mkdtempSync(path.join(os.tmpdir(), "capturas-painel-"));
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
    const { painel, endereco } = await montar(TEMP);
    const navegador = await chromium.launch({ channel: "chrome" });
    const contexto = await navegador.newContext({ viewport: { width: 1366, height: 800 }, locale: "pt-BR", bypassCSP: true });
    const page = await contexto.newPage();
    await page.goto(endereco);
    await page.locator("#carregando").waitFor({ state: "hidden", timeout: 20000 });
    await pausa(1500);
    const aba = (nome) => page.getByRole("tab", { name: nome, exact: true }).click();
    const foto = async (nome, altura = 800) => {
        await page.setViewportSize({ width: 1366, height: altura });
        await pausa(1800);
        await page.screenshot({ path: path.join(SAIDA, `${nome}.png`) });
        console.log("ok", nome);
    };

    await foto("painel");

    await aba("Ocorrências");
    await page.getByRole("button", { name: "Mapa", exact: true }).click();
    await pausa(1500);
    await foto("mapa");

    await aba("Análise");
    await pausa(2500);
    await foto("analise");

    await aba("Previsão");
    await pausa(1500);
    await page.locator("#p-dias button").nth(1).click();
    await foto("previsao", 1000);

    // Acertos e erros: um dia que já passou, explicado.
    await page.locator("#painel-previsao").getByRole("button", { name: "Acertos e erros" }).click();
    await page.locator("#p-conferencia tr[data-dia]").first().click();
    await page.locator("#p-cartao-passado").scrollIntoViewIfNeeded();
    await foto("previsao-acertos", 1000);

    await page.locator("#painel-previsao").getByRole("button", { name: "Modelos" }).click();
    await page.locator("#p-cartao-cidades").scrollIntoViewIfNeeded();
    await foto("previsao-cidades", 900);
    await page.locator("#p-cartao-horizontes").scrollIntoViewIfNeeded();
    await foto("previsao-horizontes");

    await aba("Ambulâncias");
    await pausa(2500);
    await foto("ambulancias");
    // O quadro de onde falta cobertura fica abaixo do mapa: rola até ele.
    await page.locator("#c-cartao-falta").scrollIntoViewIfNeeded();
    await foto("ambulancias-falta");

    await navegador.close();
    painel.servidor.closeAllConnections();
    painel.servidor.close();
    fs.rmSync(TEMP, { recursive: true, force: true });
})().catch((erro) => { console.error(erro); process.exit(1); });
